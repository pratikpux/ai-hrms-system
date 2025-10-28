// routes/additional-routes.js - Additional API endpoints
const express = require('express');
const axios = require('axios');
const multer = require('multer');
const FormData = require('form-data');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF, DOCX, and TXT allowed.'));
    }
  }
});

// ==================== ATTENDANCE ROUTES ====================

// Mark attendance (check-in/check-out)
app.post('/api/attendance/mark', authenticateToken, async (req, res) => {
  try {
    const { employeeId, type } = req.body; // type: 'check_in' or 'check_out'
    
    // Verify employee access
    if (req.user.role === 'employee' && req.user.employeeId !== employeeId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const today = new Date().toISOString().split('T')[0];

    if (type === 'check_in') {
      // Check if already checked in today
      const existing = await pool.query(
        'SELECT * FROM attendance WHERE employee_id = $1 AND date = $2',
        [employeeId, today]
      );

      if (existing.rows.length > 0) {
        return res.status(400).json({ error: 'Already checked in today' });
      }

      const result = await pool.query(
        `INSERT INTO attendance (employee_id, date, check_in_time, status)
         VALUES ($1, $2, CURRENT_TIMESTAMP, 'present')
         RETURNING *`,
        [employeeId, today]
      );

      // Log activity
      await pool.query(
        'INSERT INTO activity_logs (user_id, action, entity_type, entity_id) VALUES ($1, $2, $3, $4)',
        [req.user.userId, 'check_in', 'attendance', result.rows[0].attendance_id]
      );

      res.json({ message: 'Checked in successfully', attendance: result.rows[0] });
    } else if (type === 'check_out') {
      const result = await pool.query(
        `UPDATE attendance 
         SET check_out_time = CURRENT_TIMESTAMP
         WHERE employee_id = $1 AND date = $2
         RETURNING *`,
        [employeeId, today]
      );

      if (result.rows.length === 0) {
        return res.status(400).json({ error: 'No check-in record found for today' });
      }

      res.json({ message: 'Checked out successfully', attendance: result.rows[0] });
    }
  } catch (error) {
    console.error('Attendance error:', error);
    res.status(500).json({ error: 'Failed to mark attendance' });
  }
});

// Get attendance records
app.get('/api/attendance/:employeeId', authenticateToken, async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { startDate, endDate, page = 1, limit = 30 } = req.query;

    // Authorization check
    if (req.user.role === 'employee' && req.user.employeeId !== parseInt(employeeId)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    let query = 'SELECT * FROM attendance WHERE employee_id = $1';
    const params = [employeeId];
    let paramCount = 2;

    if (startDate) {
      query += ` AND date >= $${paramCount++}`;
      params.push(startDate);
    }
    if (endDate) {
      query += ` AND date <= $${paramCount++}`;
      params.push(endDate);
    }

    query += ` ORDER BY date DESC LIMIT $${paramCount++} OFFSET $${paramCount}`;
    const offset = (page - 1) * limit;
    params.push(limit, offset);

    const result = await pool.query(query, params);

    // Calculate stats
    const statsQuery = await pool.query(
      `SELECT 
        COUNT(*) FILTER (WHERE status = 'present') as present_days,
        COUNT(*) FILTER (WHERE status = 'absent') as absent_days,
        COUNT(*) FILTER (WHERE status = 'leave') as leave_days
       FROM attendance 
       WHERE employee_id = $1 
       AND date >= DATE_TRUNC('month', CURRENT_DATE)`,
      [employeeId]
    );

    res.json({
      records: result.rows,
      stats: statsQuery.rows[0]
    });
  } catch (error) {
    console.error('Get attendance error:', error);
    res.status(500).json({ error: 'Failed to fetch attendance' });
  }
});

// ==================== LEAVE MANAGEMENT ROUTES ====================

// Submit leave request
app.post('/api/leave/request', authenticateToken, async (req, res) => {
  try {
    const { employeeId, leaveType, startDate, endDate, reason } = req.body;

    // Verify employee
    if (req.user.role === 'employee' && req.user.employeeId !== employeeId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const result = await pool.query(
      `INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [employeeId, leaveType, startDate, endDate, reason]
    );

    // Create notification for manager
    const managerResult = await pool.query(
      'SELECT manager_id FROM employees WHERE employee_id = $1',
      [employeeId]
    );

    if (managerResult.rows[0]?.manager_id) {
      const managerUserId = await pool.query(
        'SELECT user_id FROM employees WHERE employee_id = $1',
        [managerResult.rows[0].manager_id]
      );

      await pool.query(
        `INSERT INTO notifications (user_id, title, message, type, link)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          managerUserId.rows[0].user_id,
          'New Leave Request',
          `Leave request from employee #${employeeId}`,
          'info',
          `/leave-requests/${result.rows[0].leave_id}`
        ]
      );
    }

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Leave request error:', error);
    res.status(500).json({ error: 'Failed to submit leave request' });
  }
});

// Approve/Reject leave
app.put('/api/leave/:leaveId/status', authenticateToken, 
  authorizeRoles('admin', 'senior_manager'), async (req, res) => {
    try {
      const { leaveId } = req.params;
      const { status } = req.body; // 'approved' or 'rejected'

      const result = await pool.query(
        `UPDATE leave_requests 
         SET status = $1, approved_by = $2, approved_at = CURRENT_TIMESTAMP
         WHERE leave_id = $3
         RETURNING *`,
        [status, req.user.employeeId, leaveId]
      );

      // Notify employee
      const employeeUserId = await pool.query(
        'SELECT user_id FROM employees WHERE employee_id = $1',
        [result.rows[0].employee_id]
      );

      await pool.query(
        `INSERT INTO notifications (user_id, title, message, type)
         VALUES ($1, $2, $3, $4)`,
        [
          employeeUserId.rows[0].user_id,
          'Leave Request Update',
          `Your leave request has been ${status}`,
          status === 'approved' ? 'success' : 'warning'
        ]
      );

      res.json(result.rows[0]);
    } catch (error) {
      console.error('Leave approval error:', error);
      res.status(500).json({ error: 'Failed to update leave status' });
    }
  }
);

// ==================== PAYROLL ROUTES ====================

// Generate payroll for month
app.post('/api/payroll/generate', authenticateToken, 
  authorizeRoles('admin'), async (req, res) => {
    try {
      const { month, year } = req.body;

      // Get all active employees
      const employees = await pool.query(
        `SELECT e.employee_id, e.salary, e.first_name, e.last_name
         FROM employees e
         JOIN users u ON e.user_id = u.user_id
         WHERE u.is_active = true`
      );

      const payrollRecords = [];

      for (const emp of employees.rows) {
        // Calculate attendance-based deductions
        const attendanceData = await pool.query(
          `SELECT COUNT(*) as absent_days
           FROM attendance
           WHERE employee_id = $1 
           AND EXTRACT(MONTH FROM date) = $2 
           AND EXTRACT(YEAR FROM date) = $3
           AND status = 'absent'`,
          [emp.employee_id, month, year]
        );

        const absentDays = parseInt(attendanceData.rows[0].absent_days);
        const dailySalary = emp.salary / 30;
        const deductions = dailySalary * absentDays;
        const netSalary = emp.salary - deductions;

        // Insert payroll record
        const payroll = await pool.query(
          `INSERT INTO payroll (employee_id, month, year, base_salary, deductions, net_salary)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (employee_id, month, year) DO UPDATE
           SET base_salary = $4, deductions = $5, net_salary = $6
           RETURNING *`,
          [emp.employee_id, month, year, emp.salary, deductions, netSalary]
        );

        payrollRecords.push(payroll.rows[0]);
      }

      res.json({
        message: 'Payroll generated successfully',
        records: payrollRecords,
        totalAmount: payrollRecords.reduce((sum, r) => sum + parseFloat(r.net_salary), 0)
      });
    } catch (error) {
      console.error('Payroll generation error:', error);
      res.status(500).json({ error: 'Failed to generate payroll' });
    }
  }
);

// Get employee payslip
app.get('/api/payroll/:employeeId/:month/:year', authenticateToken, async (req, res) => {
  try {
    const { employeeId, month, year } = req.params;

    if (req.user.role === 'employee' && req.user.employeeId !== parseInt(employeeId)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const result = await pool.query(
      `SELECT p.*, e.first_name, e.last_name, e.position, d.department_name
       FROM payroll p
       JOIN employees e ON p.employee_id = e.employee_id
       LEFT JOIN departments d ON e.department_id = d.department_id
       WHERE p.employee_id = $1 AND p.month = $2 AND p.year = $3`,
      [employeeId, month, year]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Payslip not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get payslip error:', error);
    res.status(500).json({ error: 'Failed to fetch payslip' });
  }
});

// ==================== PERFORMANCE REVIEW ROUTES ====================

// Create performance review
app.post('/api/performance/review', authenticateToken, 
  authorizeRoles('admin', 'senior_manager'), async (req, res) => {
    try {
      const {
        employeeId, reviewPeriodStart, reviewPeriodEnd,
        overallRating, technicalSkills, communication,
        teamwork, leadership, comments, goalsNextPeriod
      } = req.body;

      const result = await pool.query(
        `INSERT INTO performance_reviews 
         (employee_id, reviewer_id, review_period_start, review_period_end,
          overall_rating, technical_skills, communication, teamwork, leadership,
          comments, goals_next_period, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'completed')
         RETURNING *`,
        [employeeId, req.user.employeeId, reviewPeriodStart, reviewPeriodEnd,
         overallRating, technicalSkills, communication, teamwork, leadership,
         comments, goalsNextPeriod]
      );

      res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error('Performance review error:', error);
      res.status(500).json({ error: 'Failed to create performance review' });
    }
  }
);

// ==================== RECRUITMENT & AI ROUTES ====================

// Create job posting
app.post('/api/jobs', authenticateToken, 
  authorizeRoles('admin', 'hr_recruiter'), async (req, res) => {
    try {
      const {
        title, departmentId, description, requirements,
        experienceRequired, salaryRange, jobType, location
      } = req.body;

      const result = await pool.query(
        `INSERT INTO job_postings 
         (title, department_id, description, requirements, experience_required,
          salary_range, job_type, location, status, posted_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'open', $9)
         RETURNING *`,
        [title, departmentId, description, requirements, experienceRequired,
         salaryRange, jobType, location, req.user.employeeId]
      );

      res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error('Job posting error:', error);
      res.status(500).json({ error: 'Failed to create job posting' });
    }
  }
);

// Submit job application with AI screening
app.post('/api/jobs/:jobId/apply', upload.single('resume'), async (req, res) => {
  try {
    const { jobId } = req.params;
    const { candidateName, candidateEmail, candidatePhone, coverLetter } = req.body;
    const resumeFile = req.file;

    if (!resumeFile) {
      return res.status(400).json({ error: 'Resume file is required' });
    }

    // Get job details
    const jobResult = await pool.query(
      'SELECT * FROM job_postings WHERE job_id = $1',
      [jobId]
    );

    if (jobResult.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobResult.rows[0];

    // Parse resume using AI service
    const formData = new FormData();
    formData.append('file', resumeFile.buffer, resumeFile.originalname);

    const parseResponse = await axios.post(
      `${AI_SERVICE_URL}/api/ai/parse-resume`,
      formData,
      { headers: formData.getHeaders() }
    );

    const resumeText = parseResponse.data.resume_text;

    // Analyze resume using AI
    const analysisResponse = await axios.post(
      `${AI_SERVICE_URL}/api/ai/analyze-resume`,
      {
        resume_text: resumeText,
        job_description: job.description,
        job_requirements: job.requirements.split(',').map(r => r.trim())
      }
    );

    const aiAnalysis = analysisResponse.data;

    // Store application
    const applicationResult = await pool.query(
      `INSERT INTO job_applications 
       (job_id, candidate_name, candidate_email, candidate_phone, resume_url,
        cover_letter, status, ai_score, ai_analysis)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [jobId, candidateName, candidateEmail, candidatePhone,
       `resumes/${Date.now()}_${resumeFile.originalname}`, coverLetter,
       aiAnalysis.score >= 70 ? 'shortlisted' : 'screening',
       aiAnalysis.score, JSON.stringify(aiAnalysis)]
    );

    res.status(201).json({
      application: applicationResult.rows[0],
      aiAnalysis: aiAnalysis
    });
  } catch (error) {
    console.error('Job application error:', error);
    res.status(500).json({ error: 'Failed to submit application' });
  }
});

// Start AI interview session
app.post('/api/interview/start', authenticateToken, 
  authorizeRoles('hr_recruiter'), async (req, res) => {
    try {
      const { applicationId } = req.body;

      // Get application details
      const appResult = await pool.query(
        `SELECT ja.*, jp.title as job_title
         FROM job_applications ja
         JOIN job_postings jp ON ja.job_id = jp.job_id
         WHERE ja.application_id = $1`,
        [applicationId]
      );

      if (appResult.rows.length === 0) {
        return res.status(404).json({ error: 'Application not found' });
      }

      const application = appResult.rows[0];

      // Initialize interview with AI
      const interviewResponse = await axios.post(
        `${AI_SERVICE_URL}/api/ai/interview`,
        {
          candidate_name: application.candidate_name,
          job_title: application.job_title,
          conversation_history: [],
          candidate_response: ""
        }
      );

      // Create interview session
      const sessionResult = await pool.query(
        `INSERT INTO interview_sessions (application_id, session_type, transcript)
         VALUES ($1, 'text', '')
         RETURNING *`,
        [applicationId]
      );

      res.json({
        sessionId: sessionResult.rows[0].session_id,
        firstQuestion: interviewResponse.data.ai_question
      });
    } catch (error) {
      console.error('Interview start error:', error);
      res.status(500).json({ error: 'Failed to start interview' });
    }
  }
);

// Continue AI interview
app.post('/api/interview/:sessionId/respond', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { candidateResponse, conversationHistory } = req.body;

    // Get session details
    const sessionResult = await pool.query(
      `SELECT ise.*, ja.candidate_name, jp.title as job_title
       FROM interview_sessions ise
       JOIN job_applications ja ON ise.application_id = ja.application_id
       JOIN job_postings jp ON ja.job_id = jp.job_id
       WHERE ise.session_id = $1`,
      [sessionId]
    );

    const session = sessionResult.rows[0];

    // Get AI response
    const interviewResponse = await axios.post(
      `${AI_SERVICE_URL}/api/ai/interview`,
      {
        candidate_name: session.candidate_name,
        job_title: session.job_title,
        conversation_history: conversationHistory,
        candidate_response: candidateResponse
      }
    );

    // Update transcript
    const updatedTranscript = session.transcript + 
      `\nCandidate: ${candidateResponse}\nAI: ${interviewResponse.data.ai_question}`;

    await pool.query(
      'UPDATE interview_sessions SET transcript = $1 WHERE session_id = $2',
      [updatedTranscript, sessionId]
    );

    // If interview complete, store final analysis
    if (interviewResponse.data.is_complete) {
      await pool.query(
        `UPDATE interview_sessions 
         SET analysis = $1, score = $2, recommendation = $3
         WHERE session_id = $4`,
        [
          JSON.stringify(interviewResponse.data.analysis),
          interviewResponse.data.final_score,
          interviewResponse.data.analysis.recommendation,
          sessionId
        ]
      );
    }

    res.json(interviewResponse.data);
  } catch (error) {
    console.error('Interview response error:', error);
    res.status(500).json({ error: 'Failed to process interview response' });
  }
});

// ==================== NOTIFICATIONS ROUTES ====================

// Get user notifications
app.get('/api/notifications', authenticateToken, async (req, res) => {
  try {
    const { limit = 20, unreadOnly = false } = req.query;

    let query = 'SELECT * FROM notifications WHERE user_id = $1';
    const params = [req.user.userId];

    if (unreadOnly === 'true') {
      query += ' AND is_read = false';
    }

    query += ' ORDER BY created_at DESC LIMIT $2';
    params.push(limit);

    const result = await pool.query(query, params);
    
    // Get unread count
    const unreadCount = await pool.query(
      'SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND is_read = false',
      [req.user.userId]
    );

    res.json({
      notifications: result.rows,
      unreadCount: parseInt(unreadCount.rows[0].count)
    });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// Mark notification as read
app.put('/api/notifications/:id/read', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `UPDATE notifications 
       SET is_read = true 
       WHERE notification_id = $1 AND user_id = $2
       RETURNING *`,
      [id, req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Failed to update notification' });
  }
});

// ==================== DEPARTMENTS ROUTES ====================

// Get all departments
app.get('/api/departments', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT d.*, 
              e.first_name || ' ' || e.last_name as head_name,
              COUNT(emp.employee_id) as employee_count
       FROM departments d
       LEFT JOIN employees e ON d.department_head_id = e.employee_id
       LEFT JOIN employees emp ON d.department_id = emp.department_id
       GROUP BY d.department_id, e.first_name, e.last_name
       ORDER BY d.department_name`
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get departments error:', error);
    res.status(500).json({ error: 'Failed to fetch departments' });
  }
});

// Create department
app.post('/api/departments', authenticateToken, 
  authorizeRoles('admin'), async (req, res) => {
    try {
      const { departmentName, departmentHeadId, budget } = req.body;

      const result = await pool.query(
        `INSERT INTO departments (department_name, department_head_id, budget)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [departmentName, departmentHeadId, budget]
      );

      res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error('Create department error:', error);
      res.status(500).json({ error: 'Failed to create department' });
    }
  }
);

// ==================== ANALYTICS & REPORTS ====================

// Get attendance analytics
app.get('/api/analytics/attendance', authenticateToken, 
  authorizeRoles('admin', 'senior_manager'), async (req, res) => {
    try {
      const { startDate, endDate, departmentId } = req.query;

      let query = `
        SELECT 
          DATE(a.date) as date,
          COUNT(DISTINCT CASE WHEN a.status = 'present' THEN a.employee_id END) as present,
          COUNT(DISTINCT CASE WHEN a.status = 'absent' THEN a.employee_id END) as absent,
          COUNT(DISTINCT CASE WHEN a.status = 'leave' THEN a.employee_id END) as on_leave,
          COUNT(DISTINCT CASE WHEN a.status = 'remote' THEN a.employee_id END) as remote
        FROM attendance a
        JOIN employees e ON a.employee_id = e.employee_id
        WHERE 1=1
      `;

      const params = [];
      let paramCount = 1;

      if (startDate) {
        query += ` AND a.date >= ${paramCount++}`;
        params.push(startDate);
      }
      if (endDate) {
        query += ` AND a.date <= ${paramCount++}`;
        params.push(endDate);
      }
      if (departmentId) {
        query += ` AND e.department_id = ${paramCount++}`;
        params.push(departmentId);
      }

      query += ' GROUP BY DATE(a.date) ORDER BY date DESC';

      const result = await pool.query(query, params);

      res.json(result.rows);
    } catch (error) {
      console.error('Attendance analytics error:', error);
      res.status(500).json({ error: 'Failed to fetch analytics' });
    }
  }
);

// Get recruitment pipeline analytics
app.get('/api/analytics/recruitment', authenticateToken, 
  authorizeRoles('admin', 'hr_recruiter'), async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT 
          jp.title as job_title,
          jp.job_id,
          COUNT(ja.application_id) as total_applications,
          COUNT(CASE WHEN ja.status = 'submitted' THEN 1 END) as submitted,
          COUNT(CASE WHEN ja.status = 'screening' THEN 1 END) as screening,
          COUNT(CASE WHEN ja.status = 'shortlisted' THEN 1 END) as shortlisted,
          COUNT(CASE WHEN ja.status = 'interview' THEN 1 END) as interview,
          COUNT(CASE WHEN ja.status = 'hired' THEN 1 END) as hired,
          COUNT(CASE WHEN ja.status = 'rejected' THEN 1 END) as rejected,
          AVG(ja.ai_score) as avg_ai_score
        FROM job_postings jp
        LEFT JOIN job_applications ja ON jp.job_id = ja.job_id
        WHERE jp.status = 'open'
        GROUP BY jp.job_id, jp.title
        ORDER BY total_applications DESC
      `);

      res.json(result.rows);
    } catch (error) {
      console.error('Recruitment analytics error:', error);
      res.status(500).json({ error: 'Failed to fetch recruitment analytics' });
    }
  }
);

// Get performance analytics
app.get('/api/analytics/performance', authenticateToken, 
  authorizeRoles('admin', 'senior_manager'), async (req, res) => {
    try {
      const { departmentId } = req.query;

      let query = `
        SELECT 
          d.department_name,
          AVG(pr.overall_rating) as avg_rating,
          AVG(pr.technical_skills) as avg_technical,
          AVG(pr.communication) as avg_communication,
          AVG(pr.teamwork) as avg_teamwork,
          AVG(pr.leadership) as avg_leadership,
          COUNT(pr.review_id) as total_reviews
        FROM performance_reviews pr
        JOIN employees e ON pr.employee_id = e.employee_id
        JOIN departments d ON e.department_id = d.department_id
        WHERE pr.created_at >= CURRENT_DATE - INTERVAL '1 year'
      `;

      const params = [];
      if (departmentId) {
        query += ' AND d.department_id = $1';
        params.push(departmentId);
      }

      query += ' GROUP BY d.department_id, d.department_name ORDER BY avg_rating DESC';

      const result = await pool.query(query, params);

      res.json(result.rows);
    } catch (error) {
      console.error('Performance analytics error:', error);
      res.status(500).json({ error: 'Failed to fetch performance analytics' });
    }
  }
);

// Get payroll summary
app.get('/api/analytics/payroll', authenticateToken, 
  authorizeRoles('admin'), async (req, res) => {
    try {
      const { year } = req.query;

      const result = await pool.query(`
        SELECT 
          p.month,
          COUNT(p.payroll_id) as employee_count,
          SUM(p.base_salary) as total_base_salary,
          SUM(p.bonuses) as total_bonuses,
          SUM(p.deductions) as total_deductions,
          SUM(p.net_salary) as total_net_salary
        FROM payroll p
        WHERE p.year = $1
        GROUP BY p.month
        ORDER BY p.month
      `, [year || new Date().getFullYear()]);

      res.json(result.rows);
    } catch (error) {
      console.error('Payroll analytics error:', error);
      res.status(500).json({ error: 'Failed to fetch payroll analytics' });
    }
  }
);

// Export data to CSV
app.get('/api/export/:type', authenticateToken, 
  authorizeRoles('admin', 'senior_manager'), async (req, res) => {
    try {
      const { type } = req.params;
      let query = '';
      let filename = '';

      switch (type) {
        case 'employees':
          query = `SELECT * FROM employees`;
          filename = 'employees.csv';
          break;
        case 'attendance':
          query = `SELECT * FROM attendance WHERE date >= CURRENT_DATE - INTERVAL '30 days'`;
          filename = 'attendance_last_30_days.csv';
          break;
        case 'payroll':
          query = `SELECT * FROM payroll WHERE year = EXTRACT(YEAR FROM CURRENT_DATE)`;
          filename = 'payroll_current_year.csv';
          break;
        default:
          return res.status(400).json({ error: 'Invalid export type' });
      }

      const result = await pool.query(query);

      // Convert to CSV
      const csv = [
        Object.keys(result.rows[0] || {}).join(','),
        ...result.rows.map(row => Object.values(row).join(','))
      ].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (error) {
      console.error('Export error:', error);
      res.status(500).json({ error: 'Failed to export data' });
    }
  }
);

module.exports = { authenticateToken, authorizeRoles };