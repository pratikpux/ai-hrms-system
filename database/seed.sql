-- Seed Data for Testing
-- NOTE: Password for all users is "password123"
-- Hash generated with: bcrypt.hash('password123', 10)

-- Insert users
INSERT INTO users (email, password_hash, role) VALUES
('admin@hrms.com', '$2a$10$rZ3P.KzHvEYJKvx3Pq3iXOXKKjxQYvB6XW8KoUJQTFN3K8zDqJHmG', 'admin'),
('manager@hrms.com', '$2a$10$rZ3P.KzHvEYJKvx3Pq3iXOXKKjxQYvB6XW8KoUJQTFN3K8zDqJHmG', 'senior_manager'),
('hr@hrms.com', '$2a$10$rZ3P.KzHvEYJKvx3Pq3iXOXKKjxQYvB6XW8KoUJQTFN3K8zDqJHmG', 'hr_recruiter'),
('john.doe@hrms.com', '$2a$10$rZ3P.KzHvEYJKvx3Pq3iXOXKKjxQYvB6XW8KoUJQTFN3K8zDqJHmG', 'employee');

-- Insert departments
INSERT INTO departments (department_name, budget) VALUES
('Engineering', 5000000),
('Sales', 3000000),
('Marketing', 2000000),
('Human Resources', 1500000),
('Finance', 2500000);

-- Insert employees
INSERT INTO employees (user_id, first_name, last_name, phone, date_of_birth, department_id, position, hire_date, salary) VALUES
(1, 'Admin', 'User', '555-0001', '1985-01-15', 4, 'System Administrator', '2020-01-01', 120000),
(2, 'Sarah', 'Manager', '555-0002', '1980-03-20', 1, 'Engineering Manager', '2019-06-15', 150000),
(3, 'Emily', 'Recruiter', '555-0003', '1990-07-10', 4, 'Senior Recruiter', '2021-03-01', 80000),
(4, 'John', 'Doe', '555-0004', '1992-11-25', 1, 'Senior Developer', '2022-01-15', 95000);

-- Insert job postings
INSERT INTO job_postings (title, department_id, description, requirements, experience_required, salary_range, job_type, location, status, posted_by) VALUES
('Senior Full Stack Developer', 1, 'We are looking for an experienced full-stack developer to join our engineering team. You will work on building scalable web applications using modern technologies.', 
 'React, Node.js, PostgreSQL, AWS, 5+ years experience, Strong problem-solving skills', 5, '$90,000 - $130,000', 'full_time', 'Remote', 'open', 2),
('Product Manager', 1, 'Lead product strategy and development for our core platform. Work closely with engineering and design teams.',
 'Product management experience, Technical background, Agile methodologies, 3+ years', 3, '$100,000 - $140,000', 'full_time', 'San Francisco, CA', 'open', 2),
('Marketing Specialist', 3, 'Drive marketing campaigns and brand awareness. Manage social media and content creation.',
 'Digital marketing, SEO/SEM, Content creation, 2+ years experience', 2, '$60,000 - $80,000', 'full_time', 'New York, NY', 'open', 1);

-- Insert attendance records
INSERT INTO attendance (employee_id, date, check_in_time, check_out_time, status) VALUES
(4, CURRENT_DATE, CURRENT_TIMESTAMP - INTERVAL '8 hours', CURRENT_TIMESTAMP - INTERVAL '1 hour', 'present'),
(4, CURRENT_DATE - INTERVAL '1 day', (CURRENT_TIMESTAMP - INTERVAL '1 day') + TIME '09:00:00', (CURRENT_TIMESTAMP - INTERVAL '1 day') + TIME '17:30:00', 'present'),
(4, CURRENT_DATE - INTERVAL '2 days', (CURRENT_TIMESTAMP - INTERVAL '2 days') + TIME '09:15:00', (CURRENT_TIMESTAMP - INTERVAL '2 days') + TIME '18:00:00', 'present');

-- Insert leave request
INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, reason, status) VALUES
(4, 'annual', CURRENT_DATE + INTERVAL '10 days', CURRENT_DATE + INTERVAL '15 days', 'Family vacation', 'pending');

-- Insert company settings
INSERT INTO company_settings (setting_key, setting_value, data_type) VALUES
('company_name', 'TechCorp Inc.', 'string'),
('working_hours_per_day', '8', 'number'),
('leave_annual_days', '20', 'number');

-- Success message
SELECT '✅ Seed data inserted successfully!' as message;