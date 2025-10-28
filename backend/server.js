// server.js - Improved Backend with Full Features
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { WebSocketServer } = require('ws');
const http = require('http');
const axios = require('axios');
const multer = require('multer');
const FormData = require('form-data');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

// ==================== MIDDLEWARE ====================
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(morgan('dev')); // Better logging

// ==================== DATABASE CONNECTION ====================
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'hrms_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  max: 100,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Test database connection with detailed error
pool.query('SELECT NOW()', (err, res) => {
  if (err) {
    console.error('❌ Database connection error:');
    console.error('   Host:', process.env.DB_HOST || 'localhost');
    console.error('   Port:', process.env.DB_PORT || 5432);
    console.error('   Database:', process.env.DB_NAME || 'hrms_db');
    console.error('   User:', process.env.DB_USER || 'postgres');
    console.error('   Error:', err.message);
  } else {
    console.log('✅ Database connected successfully');
  }
});

// ==================== MULTER ====================
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  }
});

// ==================== AUTH MIDDLEWARE ====================
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key', (err, user) => {
    if (err) {
      console.error('Token verification error:', err.message);
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: 'Access denied. Insufficient permissions.' 
      });
    }
    next();
  };
};

// ==================== WEBSOCKET ====================
wss.on('connection', (ws, req) => {
  console.log('New WebSocket connection');
  ws.on('message', (message) => {
    console.log('Received:', message);
  });
  ws.on('close', () => {
    console.log('WebSocket connection closed');
  });
});

const broadcastToUser = (userId, data) => {
  wss.clients.forEach((client) => {
    if (client.userId === userId && client.readyState === 1) {
      client.send(JSON.stringify(data));
    }
  });
};

// ==================== HEALTH CHECK ====================
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date(),
    database: pool.totalCount > 0 ? 'connected' : 'disconnected'
  });
});

// ==================== TEST ENDPOINT ====================
app.get('/api/test', async (req, res) => {
  try {
    const result = await pool.query('SELECT COUNT(*) FROM users');
    res.json({ 
      message: 'API is working',
      userCount: result.rows[0].count,
      database: 'connected'
    });
  } catch (error) {
    res.status(500).json({ 
      error: 'Database connection failed',
      details: error.message
    });
  }
});

// ==================== AUTHENTICATION ====================

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, role, employeeData } = req.body;

    if (!email || !password || !role) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Hash password properly
    const passwordHash = await bcrypt.hash(password, 10);
    console.log('Generated hash for registration:', passwordHash);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const userResult = await client.query(
        `INSERT INTO users (email, password_hash, role) 
         VALUES ($1, $2, $3) RETURNING user_id, email, role`,
        [email, passwordHash, role]
      );

      const user = userResult.rows[0];

      if (employeeData && role === 'employee') {
        await client.query(
          `INSERT INTO employees (user_id, first_name, last_name, phone, 
           department_id, position, hire_date, salary)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [user.user_id, employeeData.firstName, employeeData.lastName, 
           employeeData.phone, employeeData.departmentId, employeeData.position,
           employeeData.hireDate, employeeData.salary]
        );
      }

      await client.query('COMMIT');

      res.status(201).json({
        message: 'User registered successfully',
        user: { userId: user.user_id, email: user.email, role: user.role }
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Registration error:', error);
    if (error.code === '23505') {
      res.status(409).json({ error: 'Email already exists' });
    } else {
      res.status(500).json({ error: 'Registration failed', details: error.message });
    }
  }
});

// Login - IMPROVED with detailed logging
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log('Login attempt for:', email);

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const result = await pool.query(
      `SELECT u.user_id, u.email, u.password_hash, u.role, u.is_active,
              e.employee_id, e.first_name, e.last_name
       FROM users u
       LEFT JOIN employees e ON u.user_id = e.user_id
       WHERE u.email = $1`,
      [email]
    );

    if (result.rows.length === 0) {
      console.log('User not found:', email);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = result.rows[0];
    console.log('User found:', user.email, 'Role:', user.role);

    if (!user.is_active) {
      console.log('User account inactive:', email);
      return res.status(403).json({ error: 'Account is inactive' });
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    console.log('Password valid:', isValidPassword);

    if (!isValidPassword) {
      console.log('Invalid password for:', email);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate token
    const token = jwt.sign(
      { 
        userId: user.user_id, 
        email: user.email, 
        role: user.role,
        employeeId: user.employee_id 
      },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '24h' }
    );

    // Log activity
    await pool.query(
      `INSERT INTO activity_logs (user_id, action, ip_address) 
       VALUES ($1, $2, $3)`,
      [user.user_id, 'login', req.ip]
    );

    console.log('Login successful for:', email);

    res.json({
      token,
      user: {
        userId: user.user_id,
        email: user.email,
        role: user.role,
        employeeId: user.employee_id,
        firstName: user.first_name,
        lastName: user.last_name
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed', details: error.message });
  }
});

// Generate password hash utility endpoint (for testing only - remove in production)
app.post('/api/auth/hash-password', async (req, res) => {
  try {
    const { password } = req.body;
    const hash = await bcrypt.hash(password, 10);
    res.json({ password, hash });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== EMPLOYEE ROUTES ====================

app.get('/api/employees', authenticateToken, authorizeRoles('admin', 'senior_manager'), 
  async (req, res) => {
    try {
      const { page = 1, limit = 50 } = req.query;
      const offset = (page - 1) * limit;

      const result = await pool.query(
        `SELECT e.*, d.department_name, 
                m.first_name || ' ' || m.last_name as manager_name,
                u.email
         FROM employees e
         LEFT JOIN departments d ON e.department_id = d.department_id
         LEFT JOIN employees m ON e.manager_id = m.employee_id
         LEFT JOIN users u ON e.user_id = u.user_id
         ORDER BY e.employee_id
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      );

      const countResult = await pool.query('SELECT COUNT(*) FROM employees');

      res.json({
        employees: result.rows,
        totalCount: parseInt(countResult.rows[0].count),
        currentPage: parseInt(page),
        totalPages: Math.ceil(countResult.rows[0].count / limit)
      });
    } catch (error) {
      console.error('Get employees error:', error);
      res.status(500).json({ error: 'Failed to fetch employees' });
    }
  }
);

app.get('/api/employees/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role === 'employee' && req.user.employeeId !== parseInt(id)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const result = await pool.query(
      `SELECT e.*, d.department_name, u.email,
              m.first_name || ' ' || m.last_name as manager_name
       FROM employees e
       LEFT JOIN departments d ON e.department_id = d.department_id
       LEFT JOIN users u ON e.user_id = u.user_id
       LEFT JOIN employees m ON e.manager_id = m.employee_id
       WHERE e.employee_id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get employee error:', error);
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

// ==================== DASHBOARD ROUTES ====================

app.get('/api/dashboard/employee/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role === 'employee' && req.user.employeeId !== parseInt(id)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get employee stats
    const statsResult = await pool.query(
      `SELECT 
        e.employee_id,
        e.first_name,
        e.last_name,
        e.salary,
        COUNT(DISTINCT CASE WHEN a.date >= DATE_TRUNC('month', CURRENT_DATE) 
              AND a.status = 'present' THEN a.attendance_id END) as days_present_this_month,
        COUNT(DISTINCT CASE WHEN lr.status = 'pending' THEN lr.leave_id END) as pending_leaves,
        AVG(pr.overall_rating) as avg_performance_rating
       FROM employees e
       LEFT JOIN attendance a ON e.employee_id = a.employee_id
       LEFT JOIN leave_requests lr ON e.employee_id = lr.employee_id
       LEFT JOIN performance_reviews pr ON e.employee_id = pr.employee_id
       WHERE e.employee_id = $1
       GROUP BY e.employee_id, e.first_name, e.last_name, e.salary`,
      [id]
    );

    const activities = await pool.query(
      `SELECT * FROM activity_logs 
       WHERE user_id = (SELECT user_id FROM employees WHERE employee_id = $1)
       ORDER BY created_at DESC LIMIT 10`,
      [id]
    );

    const leaves = await pool.query(
      `SELECT * FROM leave_requests 
       WHERE employee_id = $1 AND start_date >= CURRENT_DATE
       ORDER BY start_date LIMIT 5`,
      [id]
    );

    res.json({
      stats: statsResult.rows[0] || {},
      recentActivities: activities.rows,
      upcomingLeaves: leaves.rows
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard data' });
  }
});

app.get('/api/dashboard/company', authenticateToken, 
  authorizeRoles('admin', 'senior_manager'), async (req, res) => {
    try {
      // Company stats
      const stats = await pool.query(`
        SELECT
          (SELECT COUNT(*) FROM employees) as total_employees,
          (SELECT COUNT(DISTINCT employee_id) FROM attendance 
           WHERE date = CURRENT_DATE AND status = 'present') as present_today,
          (SELECT COUNT(*) FROM leave_requests WHERE status = 'pending') as pending_leave_requests,
          (SELECT COUNT(*) FROM job_applications 
           WHERE status IN ('submitted', 'screening')) as pending_applications,
          (SELECT COUNT(*) FROM job_postings WHERE status = 'open') as open_positions,
          (SELECT COALESCE(SUM(net_salary), 0) FROM payroll 
           WHERE month = EXTRACT(MONTH FROM CURRENT_DATE) 
           AND year = EXTRACT(YEAR FROM CURRENT_DATE)) as monthly_payroll_amount,
          (SELECT AVG(overall_rating) FROM performance_reviews 
           WHERE created_at >= CURRENT_DATE - INTERVAL '1 year') as company_avg_rating
      `);

      const departmentStats = await pool.query(
        `SELECT d.department_name, d.department_id,
                COUNT(e.employee_id) as employee_count,
                AVG(e.salary) as avg_salary
         FROM departments d
         LEFT JOIN employees e ON d.department_id = e.department_id
         GROUP BY d.department_id, d.department_name
         ORDER BY d.department_name`
      );

      const recentHires = await pool.query(
        `SELECT e.*, d.department_name
         FROM employees e
         LEFT JOIN departments d ON e.department_id = d.department_id
         ORDER BY e.hire_date DESC LIMIT 5`
      );

      res.json({
        companyStats: stats.rows[0] || {},
        departmentStats: departmentStats.rows,
        recentHires: recentHires.rows
      });
    } catch (error) {
      console.error('Company dashboard error:', error);
      res.status(500).json({ error: 'Failed to fetch company dashboard' });
    }
  }
);

// ==================== ATTENDANCE ROUTES ====================

app.post('/api/attendance/mark', authenticateToken, async (req, res) => {
  try {
    const { employeeId, type } = req.body;
    
    if (req.user.role === 'employee' && req.user.employeeId !== employeeId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const today = new Date().toISOString().split('T')[0];

    if (type === 'check_in') {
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

      await pool.query(
        'INSERT INTO activity_logs (user_id, action, entity_type, entity_id) VALUES ($1, $2, $3, $4)',
        [req.user.userId, 'check_in', 'attendance', result.rows[0].attendance_id]
      );

      res.json({ message: 'Checked in successfully', attendance: result.rows[0] });
    } else if (type === 'check_out') {
      const result = await pool.query(
        `UPDATE attendance 
         SET check_out_time = CURRENT_TIMESTAMP
         WHERE employee_id = $1 AND date = $2 AND check_out_time IS NULL
         RETURNING *`,
        [employeeId, today]
      );

      if (result.rows.length === 0) {
        return res.status(400).json({ error: 'No check-in record found or already checked out' });
      }

      res.json({ message: 'Checked out successfully', attendance: result.rows[0] });
    }
  } catch (error) {
    console.error('Attendance error:', error);
    res.status(500).json({ error: 'Failed to mark attendance' });
  }
});

// ==================== LEAVE ROUTES ====================

app.post('/api/leave/request', authenticateToken, async (req, res) => {
  try {
    const { employeeId, leaveType, startDate, endDate, reason } = req.body;

    if (req.user.role === 'employee' && req.user.employeeId !== employeeId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const result = await pool.query(
      `INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [employeeId, leaveType, startDate, endDate, reason]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Leave request error:', error);
    res.status(500).json({ error: 'Failed to submit leave request' });
  }
});

app.get('/api/leave/requests', authenticateToken, async (req, res) => {
  try {
    let query = `
      SELECT lr.*, e.first_name, e.last_name 
      FROM leave_requests lr 
      JOIN employees e ON lr.employee_id = e.employee_id 
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 1;

    if (req.user.role === 'employee') {
      query += ` AND lr.employee_id = $${paramCount++}`;
      params.push(req.user.employeeId);
    }

    query += ' ORDER BY lr.created_at DESC';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get leave requests error:', error);
    res.status(500).json({ error: 'Failed to fetch leave requests' });
  }
});

// ==================== PAYROLL ROUTES ====================

app.post('/api/payroll/generate', authenticateToken, 
  authorizeRoles('admin'), async (req, res) => {
    try {
      const { month, year } = req.body;

      const employees = await pool.query(
        `SELECT e.employee_id, e.salary
         FROM employees e
         JOIN users u ON e.user_id = u.user_id
         WHERE u.is_active = true`
      );

      const payrollRecords = [];

      for (const emp of employees.rows) {
        const netSalary = emp.salary;

        const payroll = await pool.query(
          `INSERT INTO payroll (employee_id, month, year, base_salary, bonuses, deductions, net_salary, status)
           VALUES ($1, $2, $3, $4, 0, 0, $5, 'processed')
           ON CONFLICT (employee_id, month, year) DO UPDATE
           SET base_salary = $4, net_salary = $5, status = 'processed'
           RETURNING *`,
          [emp.employee_id, month, year, emp.salary, netSalary]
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

// ==================== JOB ROUTES ====================

app.get('/api/jobs', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT jp.*, d.department_name,
              COUNT(ja.application_id) as application_count
       FROM job_postings jp
       LEFT JOIN departments d ON jp.department_id = d.department_id
       LEFT JOIN job_applications ja ON jp.job_id = ja.job_id
       WHERE jp.status = 'open'
       GROUP BY jp.job_id, d.department_name
       ORDER BY jp.created_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get jobs error:', error);
    res.status(500).json({ error: 'Failed to fetch jobs' });
  }
});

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

// ==================== DEPARTMENTS ====================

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

// ==================== NOTIFICATIONS ====================

app.get('/api/notifications', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM notifications 
       WHERE user_id = $1 
       ORDER BY created_at DESC LIMIT 20`,
      [req.user.userId]
    );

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

// ==================== ERROR HANDLING ====================
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// ==================== START SERVER ====================
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
  console.log(`✅ WebSocket server running on ws://localhost:${PORT}`);
  console.log(`✅ Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`✅ AI Service URL: ${AI_SERVICE_URL}`);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
    pool.end(() => {
      console.log('Database pool closed');
      process.exit(0);
    });
  });
});

module.exports = { app, pool, broadcastToUser };