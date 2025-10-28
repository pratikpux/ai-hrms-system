-- PostgreSQL Database Schema for AI-Powered HRMS
-- Drop existing tables if they exist (for fresh start)
DROP TABLE IF EXISTS activity_logs CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS interview_sessions CASCADE;
DROP TABLE IF EXISTS job_applications CASCADE;
DROP TABLE IF EXISTS job_postings CASCADE;
DROP TABLE IF EXISTS performance_reviews CASCADE;
DROP TABLE IF EXISTS payroll CASCADE;
DROP TABLE IF EXISTS leave_requests CASCADE;
DROP TABLE IF EXISTS attendance CASCADE;
DROP TABLE IF EXISTS employees CASCADE;
DROP TABLE IF EXISTS departments CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS company_settings CASCADE;

-- Drop views if they exist
DROP VIEW IF EXISTS employee_dashboard_stats CASCADE;
DROP VIEW IF EXISTS company_dashboard_stats CASCADE;

-- Users and Authentication
CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('admin', 'senior_manager', 'hr_recruiter', 'employee')),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Departments
CREATE TABLE departments (
    department_id SERIAL PRIMARY KEY,
    department_name VARCHAR(100) NOT NULL,
    department_head_id INTEGER,
    budget DECIMAL(15, 2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Employee Information
CREATE TABLE employees (
    employee_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20),
    date_of_birth DATE,
    gender VARCHAR(20),
    address TEXT,
    department_id INTEGER REFERENCES departments(department_id),
    position VARCHAR(100),
    hire_date DATE,
    salary DECIMAL(12, 2),
    manager_id INTEGER,
    profile_picture_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add foreign key for department head
ALTER TABLE departments 
ADD CONSTRAINT fk_department_head 
FOREIGN KEY (department_head_id) REFERENCES employees(employee_id);

-- Add foreign key for employee manager
ALTER TABLE employees 
ADD CONSTRAINT fk_employee_manager 
FOREIGN KEY (manager_id) REFERENCES employees(employee_id);

-- Attendance Management
CREATE TABLE attendance (
    attendance_id SERIAL PRIMARY KEY,
    employee_id INTEGER REFERENCES employees(employee_id) ON DELETE CASCADE,
    date DATE NOT NULL,
    check_in_time TIMESTAMP,
    check_out_time TIMESTAMP,
    status VARCHAR(20) CHECK (status IN ('present', 'absent', 'half_day', 'leave', 'remote')),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(employee_id, date)
);

-- Leave Management
CREATE TABLE leave_requests (
    leave_id SERIAL PRIMARY KEY,
    employee_id INTEGER REFERENCES employees(employee_id) ON DELETE CASCADE,
    leave_type VARCHAR(50) CHECK (leave_type IN ('sick', 'casual', 'annual', 'unpaid', 'maternity', 'paternity')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason TEXT,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    approved_by INTEGER REFERENCES employees(employee_id),
    approved_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Payroll Management
CREATE TABLE payroll (
    payroll_id SERIAL PRIMARY KEY,
    employee_id INTEGER REFERENCES employees(employee_id) ON DELETE CASCADE,
    month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
    year INTEGER NOT NULL,
    base_salary DECIMAL(12, 2) NOT NULL,
    bonuses DECIMAL(12, 2) DEFAULT 0,
    deductions DECIMAL(12, 2) DEFAULT 0,
    net_salary DECIMAL(12, 2) NOT NULL,
    payment_date DATE,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'paid')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(employee_id, month, year)
);

-- Performance Reviews
CREATE TABLE performance_reviews (
    review_id SERIAL PRIMARY KEY,
    employee_id INTEGER REFERENCES employees(employee_id) ON DELETE CASCADE,
    reviewer_id INTEGER REFERENCES employees(employee_id),
    review_period_start DATE,
    review_period_end DATE,
    overall_rating DECIMAL(3, 2) CHECK (overall_rating BETWEEN 0 AND 5),
    technical_skills DECIMAL(3, 2),
    communication DECIMAL(3, 2),
    teamwork DECIMAL(3, 2),
    leadership DECIMAL(3, 2),
    comments TEXT,
    goals_next_period TEXT,
    status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'completed')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Job Postings
CREATE TABLE job_postings (
    job_id SERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    department_id INTEGER REFERENCES departments(department_id),
    description TEXT NOT NULL,
    requirements TEXT NOT NULL,
    experience_required INTEGER,
    salary_range VARCHAR(100),
    job_type VARCHAR(50) CHECK (job_type IN ('full_time', 'part_time', 'contract', 'internship')),
    location VARCHAR(200),
    status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('draft', 'open', 'closed', 'filled')),
    posted_by INTEGER REFERENCES employees(employee_id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Job Applications
CREATE TABLE job_applications (
    application_id SERIAL PRIMARY KEY,
    job_id INTEGER REFERENCES job_postings(job_id) ON DELETE CASCADE,
    candidate_name VARCHAR(200) NOT NULL,
    candidate_email VARCHAR(255) NOT NULL,
    candidate_phone VARCHAR(20),
    resume_url TEXT NOT NULL,
    cover_letter TEXT,
    status VARCHAR(50) DEFAULT 'submitted' CHECK (status IN ('submitted', 'screening', 'shortlisted', 'interview', 'rejected', 'hired')),
    ai_score DECIMAL(5, 2),
    ai_analysis JSONB,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- AI Interview Sessions
CREATE TABLE interview_sessions (
    session_id SERIAL PRIMARY KEY,
    application_id INTEGER REFERENCES job_applications(application_id) ON DELETE CASCADE,
    session_type VARCHAR(50) CHECK (session_type IN ('voice', 'text', 'video')),
    transcript TEXT,
    analysis JSONB,
    score DECIMAL(5, 2),
    strengths TEXT[],
    weaknesses TEXT[],
    recommendation VARCHAR(50) CHECK (recommendation IN ('strong_hire', 'hire', 'maybe', 'no_hire')),
    conducted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Notifications
CREATE TABLE notifications (
    notification_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) CHECK (type IN ('info', 'warning', 'success', 'error')),
    is_read BOOLEAN DEFAULT false,
    link TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Activity Logs
CREATE TABLE activity_logs (
    log_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(user_id),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    metadata JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Company Settings
CREATE TABLE company_settings (
    setting_id SERIAL PRIMARY KEY,
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value TEXT,
    data_type VARCHAR(50),
    updated_by INTEGER REFERENCES users(user_id),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create Indexes for Performance
CREATE INDEX idx_employees_user_id ON employees(user_id);
CREATE INDEX idx_employees_department ON employees(department_id);
CREATE INDEX idx_attendance_employee_date ON attendance(employee_id, date);
CREATE INDEX idx_applications_job_status ON job_applications(job_id, status);
CREATE INDEX idx_notifications_user_unread ON notifications(user_id, is_read);
CREATE INDEX idx_activity_logs_user_date ON activity_logs(user_id, created_at);
CREATE INDEX idx_payroll_employee_period ON payroll(employee_id, year, month);

-- Create Views for Dashboard Analytics
CREATE VIEW employee_dashboard_stats AS
SELECT 
    e.employee_id,
    e.first_name,
    e.last_name,
    COUNT(DISTINCT a.attendance_id) as days_present_this_month,
    COUNT(DISTINCT lr.leave_id) as pending_leaves,
    AVG(pr.overall_rating) as avg_performance_rating,
    p.net_salary as current_month_salary
FROM employees e
LEFT JOIN attendance a ON e.employee_id = a.employee_id 
    AND a.date >= DATE_TRUNC('month', CURRENT_DATE)
    AND a.status = 'present'
LEFT JOIN leave_requests lr ON e.employee_id = lr.employee_id 
    AND lr.status = 'pending'
LEFT JOIN performance_reviews pr ON e.employee_id = pr.employee_id
LEFT JOIN payroll p ON e.employee_id = p.employee_id 
    AND p.month = EXTRACT(MONTH FROM CURRENT_DATE)
    AND p.year = EXTRACT(YEAR FROM CURRENT_DATE)
GROUP BY e.employee_id, e.first_name, e.last_name, p.net_salary;

CREATE VIEW company_dashboard_stats AS
SELECT
    COUNT(DISTINCT e.employee_id) as total_employees,
    COUNT(DISTINCT CASE WHEN a.date = CURRENT_DATE AND a.status = 'present' THEN e.employee_id END) as present_today,
    COUNT(DISTINCT CASE WHEN lr.status = 'pending' THEN lr.leave_id END) as pending_leave_requests,
    COUNT(DISTINCT CASE WHEN ja.status IN ('submitted', 'screening') THEN ja.application_id END) as pending_applications,
    COUNT(DISTINCT CASE WHEN jp.status = 'open' THEN jp.job_id END) as open_positions,
    SUM(p.net_salary) as monthly_payroll_amount,
    AVG(pr.overall_rating) as company_avg_rating
FROM employees e
LEFT JOIN attendance a ON e.employee_id = a.employee_id
LEFT JOIN leave_requests lr ON e.employee_id = lr.employee_id
LEFT JOIN job_applications ja ON true
LEFT JOIN job_postings jp ON true
LEFT JOIN payroll p ON e.employee_id = p.employee_id 
    AND p.month = EXTRACT(MONTH FROM CURRENT_DATE)
    AND p.year = EXTRACT(YEAR FROM CURRENT_DATE)
LEFT JOIN performance_reviews pr ON e.employee_id = pr.employee_id
    AND pr.created_at >= CURRENT_DATE - INTERVAL '1 year';

-- Success message
DO $$
BEGIN
    RAISE NOTICE '✅ Database schema created successfully!';
END $$;