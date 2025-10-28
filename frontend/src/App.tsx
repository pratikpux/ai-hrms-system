import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  Bell, Users, Calendar, DollarSign, TrendingUp, Briefcase, 
  Search, Menu, X, LogOut, Home, FileText, BarChart, Settings,
  Plus, Check, Mic, MicOff
} from 'lucide-react';

// API Configuration
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem('authToken');
      sessionStorage.removeItem('userData');
      window.location.reload();
    }
    return Promise.reject(error);
  }
);

// Types
interface User {
  userId: number;
  email: string;
  role: string;
  employeeId?: number;
  firstName?: string;
  lastName?: string;
}

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [loading, setLoading] = useState(true);

  // Login/Auth state
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    // Check if user is already logged in
    const token = sessionStorage.getItem('authToken');
    const userData = sessionStorage.getItem('userData');
    
    if (token && userData) {
      setCurrentUser(JSON.parse(userData));
      setIsLoggedIn(true);
    }
    setLoading(false);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    
    try {
      const response = await api.post('/auth/login', {
        email: loginEmail,
        password: loginPassword
      });

      const { token, user } = response.data;
      sessionStorage.setItem('authToken', token);
      sessionStorage.setItem('userData', JSON.stringify(user));
      
      setCurrentUser(user);
      setIsLoggedIn(true);
      setLoginEmail('');
      setLoginPassword('');
    } catch (error: any) {
      setLoginError(error.response?.data?.error || 'Login failed');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('authToken');
    sessionStorage.removeItem('userData');
    setCurrentUser(null);
    setIsLoggedIn(false);
    setActiveTab('dashboard');
  };

  const getNavigationItems = () => {
    if (!currentUser) return [];
    
    const baseItems = [
      { id: 'dashboard', label: 'Dashboard', icon: Home },
      { id: 'attendance', label: 'Attendance', icon: Calendar },
      { id: 'leave', label: 'Leave Management', icon: FileText },
      { id: 'payroll', label: 'Payroll', icon: DollarSign },
    ];

    if (['admin', 'senior_manager'].includes(currentUser.role)) {
      baseItems.push(
        { id: 'employees', label: 'Employees', icon: Users },
        { id: 'analytics', label: 'Analytics', icon: BarChart }
      );
    }

    if (['admin', 'hr_recruiter'].includes(currentUser.role)) {
      baseItems.push({ id: 'recruitment', label: 'Recruitment', icon: Briefcase });
    }

    if (currentUser.role === 'admin') {
      baseItems.push({ id: 'settings', label: 'Settings', icon: Settings });
    }

    return baseItems;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return <LoginScreen 
      email={loginEmail}
      setEmail={setLoginEmail}
      password={loginPassword}
      setPassword={setLoginPassword}
      onLogin={handleLogin}
      error={loginError}
    />;
  }

  const navigationItems = getNavigationItems();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top Navigation */}
      <nav className="bg-white border-b border-gray-200 fixed w-full z-30 top-0">
        <div className="px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-2 rounded-md text-gray-600 hover:bg-gray-100 lg:hidden"
              >
                {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
              <div className="flex items-center ml-4 lg:ml-0">
                <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                  <span className="text-white font-bold text-lg">HR</span>
                </div>
                <span className="ml-2 text-xl font-semibold text-gray-900">AI-HRMS</span>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              <div className="hidden md:flex items-center bg-gray-100 rounded-lg px-3 py-2">
                <Search size={18} className="text-gray-400" />
                <input
                  type="text"
                  placeholder="Search..."
                  className="ml-2 bg-transparent border-none focus:outline-none text-sm w-64"
                />
              </div>

              <button className="p-2 rounded-lg hover:bg-gray-100 relative">
                <Bell size={20} className="text-gray-600" />
                <span className="absolute top-1 right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                  3
                </span>
              </button>

              <div className="flex items-center space-x-3 pl-4 border-l border-gray-200">
                <div className="w-9 h-9 bg-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
                  {currentUser?.firstName?.[0] || 'U'}
                </div>
                <div className="hidden md:block">
                  <p className="text-sm font-medium text-gray-900">
                    {currentUser?.firstName} {currentUser?.lastName}
                  </p>
                  <p className="text-xs text-gray-500 capitalize">
                    {currentUser?.role.replace('_', ' ')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </nav>

      <div className="flex pt-16">
        {/* Sidebar */}
        <aside
          className={`${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          } fixed lg:static lg:translate-x-0 z-20 w-64 bg-white border-r border-gray-200 h-[calc(100vh-4rem)] transition-transform duration-300 ease-in-out`}
        >
          <nav className="p-4 space-y-1">
            {navigationItems.map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors ${
                    activeTab === item.id
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <Icon size={20} />
                  <span className="font-medium text-sm">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="absolute bottom-4 left-4 right-4">
            <button 
              onClick={handleLogout}
              className="w-full flex items-center space-x-3 px-4 py-3 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut size={20} />
              <span className="font-medium text-sm">Logout</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-6 lg:p-8 overflow-y-auto h-[calc(100vh-4rem)]">
          {activeTab === 'dashboard' && <DashboardContent user={currentUser!} />}
          {activeTab === 'attendance' && <AttendanceContent user={currentUser!} />}
          {activeTab === 'leave' && <LeaveContent user={currentUser!} />}
          {activeTab === 'payroll' && <PayrollContent user={currentUser!} />}
          {activeTab === 'employees' && <EmployeesContent />}
          {activeTab === 'analytics' && <AnalyticsContent />}
          {activeTab === 'recruitment' && <RecruitmentContent />}
          {activeTab === 'settings' && <SettingsContent />}
        </main>
      </div>
    </div>
  );
};

// Login Screen Component
const LoginScreen: React.FC<{
  email: string;
  setEmail: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  onLogin: (e: React.FormEvent) => void;
  error: string;
}> = ({ email, setEmail, password, setPassword, onLogin, error }) => (
  <div className="min-h-screen bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center p-4">
    <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-md">
      <div className="text-center mb-8">
        <div className="w-16 h-16 bg-blue-600 rounded-lg flex items-center justify-center mx-auto mb-4">
          <span className="text-white font-bold text-2xl">HR</span>
        </div>
        <h1 className="text-2xl font-bold text-gray-900">AI-Powered HRMS</h1>
        <p className="text-gray-600 mt-2">Login to your account</p>
      </div>

      <form onSubmit={onLogin} className="space-y-4">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Email Address
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="you@example.com"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="••••••••"
            required
          />
        </div>

        <button
          type="submit"
          className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition-colors font-medium"
        >
          Login
        </button>
      </form>

      <div className="mt-6 text-center text-sm text-gray-600">
        <p>Demo Accounts:</p>
        <p className="mt-2 font-mono text-xs">
          admin@hrms.com / password123<br/>
          hr@hrms.com / password123<br/>
          john.doe@hrms.com / password123
        </p>
      </div>
    </div>
  </div>
);

// Dashboard Content
const DashboardContent: React.FC<{ user: User }> = ({ user }) => {
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        let response;
        if (user.role === 'employee') {
          response = await api.get(`/dashboard/employee/${user.employeeId}`);
        } else {
          response = await api.get('/dashboard/company');
        }
        setDashboardData(response.data);
      } catch (error) {
        console.error('Dashboard error:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboard();
  }, [user]);

  if (loading) {
    return <div className="text-center py-12">Loading dashboard...</div>;
  }

  if (user.role === 'employee') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Welcome back, {user.firstName}!</h1>
          <p className="text-gray-600 mt-1">Here's your activity summary</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard
            title="Days Present"
            value={dashboardData?.stats?.days_present_this_month || 0}
            subtitle="This month"
            icon={Calendar}
            color="blue"
          />
          <StatCard
            title="Pending Leaves"
            value={dashboardData?.stats?.pending_leaves || 0}
            subtitle="Awaiting approval"
            icon={FileText}
            color="yellow"
          />
          <StatCard
            title="Performance"
            value={dashboardData?.stats?.avg_performance_rating ? 
              `${parseFloat(dashboardData.stats.avg_performance_rating).toFixed(1)}/5.0` : 
              'N/A'}
            subtitle="Average rating"
            icon={TrendingUp}
            color="green"
          />
          <StatCard
            title="Current Salary"
            value={dashboardData?.stats?.current_month_salary ? 
              `$${(parseFloat(dashboardData.stats.current_month_salary) / 1000).toFixed(0)}K` : 
              'N/A'}
            subtitle="Monthly"
            icon={DollarSign}
            color="purple"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Activities</h3>
            <div className="space-y-4">
              {dashboardData?.recentActivities?.length > 0 ? (
                dashboardData.recentActivities.map((activity: any) => (
                  <div key={activity.log_id} className="flex items-start space-x-3">
                    <div className="w-2 h-2 bg-blue-600 rounded-full mt-2"></div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">{activity.action}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(activity.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-gray-500 text-sm">No recent activities</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Upcoming Leaves</h3>
            <div className="space-y-4">
              {dashboardData?.upcomingLeaves?.length > 0 ? (
                dashboardData.upcomingLeaves.map((leave: any) => (
                  <div key={leave.leave_id} className="border-l-4 border-blue-500 pl-4">
                    <p className="text-sm font-medium text-gray-900 capitalize">{leave.leave_type} Leave</p>
                    <p className="text-xs text-gray-600 mt-1">
                      {new Date(leave.start_date).toLocaleDateString()} to {new Date(leave.end_date).toLocaleDateString()}
                    </p>
                    <span className={`inline-block mt-2 px-2 py-1 text-xs font-medium rounded ${
                      leave.status === 'approved' ? 'bg-green-100 text-green-800' :
                      leave.status === 'rejected' ? 'bg-red-100 text-red-800' :
                      'bg-yellow-100 text-yellow-800'
                    }`}>
                      {leave.status}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-gray-500 text-sm">No upcoming leaves</p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Admin/Manager Dashboard
  const stats = dashboardData?.companyStats || {};
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Company Overview</h1>
        <p className="text-gray-600 mt-1">Real-time insights and analytics</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Employees"
          value={stats.total_employees || 0}
          subtitle={`${stats.present_today || 0} present today`}
          icon={Users}
          color="blue"
        />
        <StatCard
          title="Open Positions"
          value={stats.open_positions || 0}
          subtitle={`${stats.pending_applications || 0} applications`}
          icon={Briefcase}
          color="green"
        />
        <StatCard
          title="Monthly Payroll"
          value={stats.monthly_payroll_amount ? 
            `$${(parseFloat(stats.monthly_payroll_amount) / 1000000).toFixed(2)}M` : 
            '$0'}
          subtitle="Current month"
          icon={DollarSign}
          color="purple"
        />
        <StatCard
          title="Avg Performance"
          value={stats.company_avg_rating ? 
            `${parseFloat(stats.company_avg_rating).toFixed(1)}/5.0` : 
            'N/A'}
          subtitle="Company-wide"
          icon={TrendingUp}
          color="yellow"
        />
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Department Overview</h3>
        <div className="space-y-4">
          {dashboardData?.departmentStats?.length > 0 ? (
            dashboardData.departmentStats.map((dept: any, index: number) => (
              <div key={index} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{dept.department_name}</p>
                  <p className="text-sm text-gray-600">{dept.employee_count} employees</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-gray-900">
                    ${dept.avg_salary ? (parseFloat(dept.avg_salary) / 1000).toFixed(0) : 0}K
                  </p>
                  <p className="text-xs text-gray-500">Avg Salary</p>
                </div>
              </div>
            ))
          ) : (
            <p className="text-gray-500 text-sm">No department data available</p>
          )}
        </div>
      </div>
    </div>
  );
};

// Stat Card Component
const StatCard: React.FC<{
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ElementType;
  color: 'blue' | 'green' | 'yellow' | 'purple';
}> = ({ title, value, subtitle, icon: Icon, color }) => {
  const colorClasses = {
    blue: 'bg-blue-100 text-blue-600',
    green: 'bg-green-100 text-green-600',
    yellow: 'bg-yellow-100 text-yellow-600',
    purple: 'bg-purple-100 text-purple-600'
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <p className="text-sm text-gray-600 font-medium">{title}</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">{value}</p>
          <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
        </div>
        <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${colorClasses[color]}`}>
          <Icon size={24} />
        </div>
      </div>
    </div>
  );
};

// Attendance Content Component
const AttendanceContent: React.FC<{ user: User }> = ({ user }) => {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const handleCheckIn = async () => {
    setLoading(true);
    setMessage('');
    try {
      await api.post('/attendance/mark', {
        employeeId: user.employeeId,
        type: 'check_in'
      });
      setMessage('✅ Checked in successfully!');
    } catch (error: any) {
      setMessage('❌ ' + (error.response?.data?.error || 'Check-in failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckOut = async () => {
    setLoading(true);
    setMessage('');
    try {
      await api.post('/attendance/mark', {
        employeeId: user.employeeId,
        type: 'check_out'
      });
      setMessage('✅ Checked out successfully!');
    } catch (error: any) {
      setMessage('❌ ' + (error.response?.data?.error || 'Check-out failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Attendance Management</h1>
      
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold">Today's Attendance</h3>
          <div className="flex space-x-3">
            <button 
              onClick={handleCheckIn}
              disabled={loading}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium disabled:opacity-50"
            >
              <Check size={16} className="inline mr-2" />
              Check In
            </button>
            <button 
              onClick={handleCheckOut}
              disabled={loading}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium disabled:opacity-50"
            >
              Check Out
            </button>
          </div>
        </div>
        
        {message && (
          <div className={`p-4 rounded-lg ${message.includes('✅') ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
            {message}
          </div>
        )}

        <div className="mt-6 text-center text-gray-500">
          <Calendar size={48} className="mx-auto mb-4 text-gray-400" />
          <p>Your attendance is being tracked</p>
          <p className="text-sm mt-2">Check in at start of day, check out when leaving</p>
        </div>
      </div>
    </div>
  );
};

// Leave Content Component
const LeaveContent: React.FC<{ user: User }> = ({ user }) => {
  const [leaves, setLeaves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [formData, setFormData] = useState({
    leaveType: 'annual',
    startDate: '',
    endDate: '',
    reason: ''
  });

  useEffect(() => {
    fetchLeaves();
  }, []);

  const fetchLeaves = async () => {
    try {
      const response = await api.get('/leave/requests', {
        params: user.role === 'employee' ? { employeeId: user.employeeId } : {}
      });
      setLeaves(response.data);
    } catch (error) {
      console.error('Error fetching leaves:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/leave/request', {
        employeeId: user.employeeId,
        ...formData
      });
      alert('Leave request submitted successfully!');
      setShowForm(false);
      setFormData({ leaveType: 'annual', startDate: '', endDate: '', reason: '' });
      fetchLeaves();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to submit leave request');
    }
  };

  if (loading) return <div className="text-center py-12">Loading...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Leave Management</h1>
        {user.role === 'employee' && (
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
          >
            <Plus size={16} className="inline mr-2" />
            Request Leave
          </button>
        )}
      </div>

      {showForm && (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <h3 className="text-lg font-semibold mb-4">New Leave Request</h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Leave Type</label>
                <select
                  value={formData.leaveType}
                  onChange={(e) => setFormData({...formData, leaveType: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                  required
                >
                  <option value="annual">Annual Leave</option>
                  <option value="sick">Sick Leave</option>
                  <option value="casual">Casual Leave</option>
                  <option value="unpaid">Unpaid Leave</option>
                </select>
              </div>
              <div></div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
                <input
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => setFormData({...formData, startDate: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
                <input
                  type="date"
                  value={formData.endDate}
                  onChange={(e) => setFormData({...formData, endDate: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Reason</label>
              <textarea
                value={formData.reason}
                onChange={(e) => setFormData({...formData, reason: e.target.value})}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                rows={3}
                required
              />
            </div>
            <div className="flex space-x-3">
              <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                Submit Request
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Dates</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reason</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {leaves.length > 0 ? leaves.map((leave) => (
              <tr key={leave.leave_id}>
                <td className="px-6 py-4 text-sm text-gray-900">{leave.first_name} {leave.last_name}</td>
                <td className="px-6 py-4 text-sm text-gray-900 capitalize">{leave.leave_type}</td>
                <td className="px-6 py-4 text-sm text-gray-600">
                  {new Date(leave.start_date).toLocaleDateString()} - {new Date(leave.end_date).toLocaleDateString()}
                </td>
                <td className="px-6 py-4 text-sm text-gray-600">{leave.reason}</td>
                <td className="px-6 py-4">
                  <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                    leave.status === 'approved' ? 'bg-green-100 text-green-800' :
                    leave.status === 'rejected' ? 'bg-red-100 text-red-800' :
                    'bg-yellow-100 text-yellow-800'
                  }`}>
                    {leave.status}
                  </span>
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                  No leave requests found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Payroll Content Component
const PayrollContent: React.FC<{ user: User }> = ({ user }) => {
  const [payslip, setPayslip] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    const fetchPayslip = async () => {
      try {
        const response = await api.get(`/payroll/${user.employeeId}/${currentMonth}/${currentYear}`);
        setPayslip(response.data);
      } catch (error) {
        console.error('Payslip error:', error);
      } finally {
        setLoading(false);
      }
    };

    if (user.employeeId) {
      fetchPayslip();
    } else {
      setLoading(false);
    }
  }, [user]);

  if (loading) return <div className="text-center py-12">Loading payroll...</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Payroll</h1>

      {payslip ? (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="border-b pb-4 mb-4">
            <h2 className="text-xl font-semibold">Payslip - {new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}</h2>
            <p className="text-gray-600 mt-1">{payslip.first_name} {payslip.last_name} - {payslip.position}</p>
            <p className="text-gray-600">{payslip.department_name}</p>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between py-2">
              <span className="text-gray-600">Base Salary</span>
              <span className="font-semibold">${parseFloat(payslip.base_salary).toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-gray-600">Bonuses</span>
              <span className="font-semibold text-green-600">+${parseFloat(payslip.bonuses).toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-gray-600">Deductions</span>
              <span className="font-semibold text-red-600">-${parseFloat(payslip.deductions).toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-3 border-t-2 border-gray-200">
              <span className="text-lg font-bold">Net Salary</span>
              <span className="text-lg font-bold text-blue-600">${parseFloat(payslip.net_salary).toLocaleString()}</span>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t">
            <p className="text-sm text-gray-500">
              Status: <span className={`font-medium ${
                payslip.status === 'paid' ? 'text-green-600' : 
                payslip.status === 'processed' ? 'text-blue-600' : 
                'text-yellow-600'
              }`}>{payslip.status.toUpperCase()}</span>
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <DollarSign size={48} className="mx-auto text-gray-400 mb-4" />
          <p className="text-gray-600">No payslip available for this month</p>
          <p className="text-sm text-gray-500 mt-2">Payroll is typically processed at the end of each month</p>
        </div>
      )}
    </div>
  );
};

// Employees Content Component
const EmployeesContent: React.FC = () => {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        const response = await api.get('/employees');
        setEmployees(response.data.employees || []);
      } catch (error) {
        console.error('Error fetching employees:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchEmployees();
  }, []);

  if (loading) return <div className="text-center py-12">Loading employees...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Employee Management</h1>
        <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">
          <Plus size={16} className="inline mr-2" />
          Add Employee
        </button>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Position</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Salary</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {employees.map((emp) => (
              <tr key={emp.employee_id} className="hover:bg-gray-50">
                <td className="px-6 py-4">
                  <div className="flex items-center">
                    <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
                      {emp.first_name[0]}
                    </div>
                    <div className="ml-4">
                      <div className="text-sm font-medium text-gray-900">{emp.first_name} {emp.last_name}</div>
                      <div className="text-sm text-gray-500">ID: {emp.employee_id}</div>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 text-sm text-gray-900">{emp.position}</td>
                <td className="px-6 py-4 text-sm text-gray-900">{emp.department_name}</td>
                <td className="px-6 py-4 text-sm text-gray-900">${parseFloat(emp.salary).toLocaleString()}</td>
                <td className="px-6 py-4 text-sm">
                  <button className="text-blue-600 hover:text-blue-900 mr-3">View</button>
                  <button className="text-gray-600 hover:text-gray-900">Edit</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Analytics Content Component
const AnalyticsContent: React.FC = () => (
  <div className="space-y-6">
    <h1 className="text-2xl font-bold text-gray-900">Analytics & Insights</h1>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Attendance Trends</h3>
        <div className="h-64 flex items-center justify-center text-gray-500">
          <div className="text-center">
            <BarChart size={48} className="mx-auto mb-4 text-gray-400" />
            <p>Attendance analytics visualization</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Performance Distribution</h3>
        <div className="h-64 flex items-center justify-center text-gray-500">
          <div className="text-center">
            <TrendingUp size={48} className="mx-auto mb-4 text-gray-400" />
            <p>Performance metrics</p>
          </div>
        </div>
      </div>
    </div>
  </div>
);

// Recruitment Content Component
const RecruitmentContent: React.FC = () => {
  const [jobs, setJobs] = useState<any[]>([]);
  const [showJobForm, setShowJobForm] = useState(false);
  const [showInterview, setShowInterview] = useState(false);
  const [interviewMessages, setInterviewMessages] = useState<Array<{role: string, content: string}>>([]);
  const [userMessage, setUserMessage] = useState('');
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  useEffect(() => {
    fetchJobs();
  }, []);

  const fetchJobs = async () => {
    try {
      const response = await api.get('/jobs');
      setJobs(response.data);
    } catch (error) {
      console.error('Error fetching jobs:', error);
    }
  };

  const startInterview = () => {
    setShowInterview(true);
    setInterviewMessages([
      { role: 'assistant', content: "Hello! I'm the AI interviewer for the Senior Developer position. Let's begin with a simple question: Can you tell me about your most recent project and your role in it?" }
    ]);
  };

  const handleSendMessage = async () => {
    if (!userMessage.trim()) return;

    const newMessages = [...interviewMessages, { role: 'user', content: userMessage }];
    setInterviewMessages(newMessages);
    setUserMessage('');

    // Simulate AI response (in production, this would call your AI service)
    setTimeout(() => {
      const responses = [
        "Thank you for sharing that. Based on your experience, how do you approach debugging complex issues in production environments?",
        "That's interesting. Can you describe a time when you had to work with a difficult team member? How did you handle it?",
        "Great insight. What technologies are you most excited about right now and why?",
        "Excellent. How do you stay updated with the latest developments in software engineering?",
        "Thank you for your responses. Based on our conversation, I can see you have strong technical skills and good communication abilities. We'll be in touch soon!"
      ];
      const randomResponse = responses[Math.floor(Math.random() * responses.length)];
      setInterviewMessages([...newMessages, { role: 'assistant', content: randomResponse }]);
    }, 1500);
  };

  const toggleRecording = async () => {
    if (!isRecording) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        setIsRecording(true);
        // In production, implement actual recording logic
        alert('Voice recording started! (Demo mode - not actually recording)');
        
        // Simulate stopping after 3 seconds
        setTimeout(() => {
          stream.getTracks().forEach(track => track.stop());
          setIsRecording(false);
          alert('Recording stopped. In production, this would be transcribed by AI.');
        }, 3000);
      } catch (error) {
        alert('Microphone access denied. Please allow microphone access to use voice features.');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">AI-Powered Recruitment</h1>
        <button 
          onClick={() => setShowJobForm(!showJobForm)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
        >
          <Plus size={16} className="inline mr-2" />
          Post New Job
        </button>
      </div>

      {showJobForm && (
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <h3 className="text-lg font-semibold mb-4">Create Job Posting</h3>
          <form className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Job Title</label>
                <input type="text" className="w-full px-4 py-2 border border-gray-300 rounded-lg" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Department</label>
                <select className="w-full px-4 py-2 border border-gray-300 rounded-lg">
                  <option>Engineering</option>
                  <option>Sales</option>
                  <option>Marketing</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
              <textarea className="w-full px-4 py-2 border border-gray-300 rounded-lg" rows={3} required />
            </div>
            <div className="flex space-x-3">
              <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                Post Job
              </button>
              <button type="button" onClick={() => setShowJobForm(false)} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {jobs.map((job) => (
          <div key={job.job_id} className="bg-white rounded-lg border border-gray-200 p-6 hover:shadow-lg transition-shadow">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-semibold text-gray-900">{job.title}</h3>
                <p className="text-sm text-gray-600">{job.department_name}</p>
              </div>
              <span className="px-3 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">
                {job.status}
              </span>
            </div>
            <div className="space-y-2 text-sm text-gray-600">
              <p>Applications: {job.application_count || 0}</p>
              <p>Location: {job.location}</p>
              <p>Type: {job.job_type?.replace('_', ' ')}</p>
            </div>
            <button className="w-full mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium">
              View Applications
            </button>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold text-white">AI Interview Assistant</h3>
              <p className="text-blue-100 mt-1">Real-time conversational screening with voice support</p>
            </div>
            <button
              onClick={showInterview ? () => setShowInterview(false) : startInterview}
              className="px-4 py-2 bg-white text-blue-600 rounded-lg hover:bg-blue-50 font-medium"
            >
              {showInterview ? 'Close Demo' : 'Try Demo'}
            </button>
          </div>
        </div>

        {showInterview && (
          <div className="p-6">
            <div className="mb-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
              <p className="text-sm text-blue-900 font-medium">🤖 AI Interview Demo</p>
              <p className="text-xs text-blue-700 mt-1">This demonstrates our AI-powered interview system using GPT-4</p>
            </div>

            <div className="space-y-4 mb-4 max-h-96 overflow-y-auto">
              {interviewMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-xs lg:max-w-md px-4 py-3 rounded-lg ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-900'
                    }`}
                  >
                    <p className="text-sm">{msg.content}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex space-x-3">
              <input
                type="text"
                value={userMessage}
                onChange={(e) => setUserMessage(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder="Type your response..."
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                onClick={toggleRecording}
                className={`px-4 py-2 rounded-lg font-medium ${
                  isRecording ? 'bg-red-600 hover:bg-red-700' : 'bg-green-600 hover:bg-green-700'
                } text-white`}
              >
                {isRecording ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
              <button
                onClick={handleSendMessage}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
              >
                Send
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
              <span>Questions: {interviewMessages.filter(m => m.role === 'assistant').length}/5</span>
              <span className="text-blue-600 font-medium">🎤 Voice interaction enabled</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// Settings Content Component
const SettingsContent: React.FC = () => (
  <div className="space-y-6">
    <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
    
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <h3 className="text-lg font-semibold mb-4">Company Settings</h3>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Company Name</label>
          <input type="text" defaultValue="TechCorp Inc." className="w-full px-4 py-2 border border-gray-300 rounded-lg" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Working Hours Per Day</label>
          <input type="number" defaultValue="8" className="w-full px-4 py-2 border border-gray-300 rounded-lg" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Annual Leave Days</label>
          <input type="number" defaultValue="20" className="w-full px-4 py-2 border border-gray-300 rounded-lg" />
        </div>
        <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
          Save Settings
        </button>
      </div>
    </div>
  </div>
);

export default App;