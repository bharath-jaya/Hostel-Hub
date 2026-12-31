
import { useState } from 'react'
import {
  Routes,
  Route,
  Navigate,
  useNavigate
} from 'react-router-dom'

import API from './api/axios'

import StudentDashboard from './pages/StudentDashboard'
import WardenDashboard from './pages/WardenDashboard'
import SecurityDashboard from './pages/SecurityDashboard'
import GateManagement from './pages/GateManagement'
import StudentRecords from './pages/StudentRecords'
import MovementHistory from './pages/MovementHistory'
import WardenOutpass from './pages/WardenOutpass'
import WardenStudents from './pages/WardenStudents'
import WardenAttendance from './pages/WardenAttendance'
import WardenLeaves from './pages/WardenLeaves'
import WardenPasswords from './pages/WardenPasswords'
import ChangePassword from './pages/ChangePassword'
import WardenLayout from './layouts/WardenLayout'
import AdminLayout from './layouts/AdminLayout'
import AdminDashboard from './pages/AdminDashboard'
import AdminStudents from './pages/AdminStudents'
import AdminWardens from './pages/AdminWardens'
import AdminSecurity from './pages/AdminSecurity'
import AdminReports from './pages/AdminReports'

import { Building2, MapPin, ClipboardCheck, QrCode, Mail, Lock, Eye, EyeOff, CircleAlert, LoaderCircle } from 'lucide-react'
import Landing from './pages/Landing'
import DemoAccess from './components/DemoAccess'
import DemoBadge from './components/DemoBadge'
import './App.css'


// LOGIN PAGE
function LoginPage() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleLogin = async (e, demoAccount) => {
    e?.preventDefault()

    setLoading(true)
    setError('')

    try {
      const response = await API.post('/auth/login', demoAccount || {
        email,
        password
      })

      const { token, user } = response.data

      localStorage.setItem('token', token)
      localStorage.setItem('user', JSON.stringify(user))

      if (user.mustChangePassword === true) {
        navigate('/change-password', { replace: true })
      } else if (user.role === 'STUDENT') {
        navigate('/student-dashboard')
      } else if (user.role === 'WARDEN') {
        navigate('/warden-dashboard')
      } else if (user.role === 'SECURITY') {
        navigate('/security-dashboard')
      } else if (user.role === 'ADMIN') {
        navigate('/admin-dashboard')
      } else {
        setError('Invalid user role')
      }

    } catch (error) {
      setError(
        error.response?.data?.message ||
        'Login failed. Please check your credentials.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <section className="login-brand-panel">
        <div className="login-brand">
            <div className="login-brand-icon"><Building2 size={24} /></div>
            <div>Hostel<span>Hub</span></div>
          </div>
        <div className="login-brand-content hh-rise">
          <h1>Hostel life, managed in one place.</h1>
          <p>Attendance, outpasses, leave and gate movements through one secure portal.</p>
          <ul className="login-feature-list">
            <li><MapPin size={20} />GPS night attendance</li>
            <li><ClipboardCheck size={20} />Digital outpass and leave requests</li>
            <li><QrCode size={20} />QR gate tracking</li>
          </ul>
        </div>
        <div className="college-brand">
          <img src="/ait-logo.jpg" alt="Adithya Institute of Technology logo" />
          <div><strong>Adithya Institute of Technology</strong><br />Smart Hostel Management System</div>
        </div>
      </section>

      <main className="login-form-panel">
        <div className="login-card hh-rise">
          <div className="login-brand">
            <div className="login-brand-icon"><Building2 size={24} /></div>
            <div>Hostel<span>Hub</span></div>
          </div>
          <h1>Sign in to your account</h1>
          <p>Use your registered email and password.</p>

          <form onSubmit={handleLogin}>
            <div className="login-input-group">
              <label htmlFor="email">Email address</label>
              <div className="login-input-wrapper">
                <Mail size={18} />
                <input id="email" type="email" placeholder="you@example.com" value={email}
                  onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
              </div>
            </div>

            <div className="login-input-group">
              <label htmlFor="password">Password</label>
              <div className="login-input-wrapper">
                <Lock size={18} />
                <input id="password" type={showPassword ? 'text' : 'password'} placeholder="Enter your password"
                  value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
                <button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && <div className="login-error" role="alert"><CircleAlert size={18} />{error}</div>}

            <button type="submit" className="login-submit-button" disabled={loading}>
              {loading && <LoaderCircle size={18} className="spin" />}
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <DemoAccess busy={loading} onLogin={(account) => handleLogin(null, account)} />
        </div>
      </main>
    </div>
  )
}


// CHANGE PASSWORD ROUTE GUARD
function ChangePasswordRoute({ children }) {
  const token = localStorage.getItem('token')
  const user = JSON.parse(localStorage.getItem('user') || 'null')

  if (!token || !user) {
    return <Navigate to="/login" replace />
  }

  return children
}


// BLOCK DASHBOARDS IF TEMPORARY PASSWORD CHANGE IS REQUIRED
function PasswordChangeGuard({ children }) {
  const user = JSON.parse(localStorage.getItem('user') || 'null')

  if (user?.mustChangePassword === true) {
    return <Navigate to="/change-password" replace />
  }

  return children
}


// ADMIN ROUTE GUARD
function AdminRoute({ children }) {
  const token = localStorage.getItem('token')
  const user = JSON.parse(localStorage.getItem('user') || 'null')

  if (!token || !user || user.role !== 'ADMIN') {
    return <Navigate to="/login" replace />
  }

  if (user.mustChangePassword === true) {
    return <Navigate to="/change-password" replace />
  }

  return children
}


// MAIN APP

function App() {
  return (
    <>
    <DemoBadge />
    <Routes>

      {/* LOGIN */}
      <Route
        path="/"
        element={window.Capacitor?.isNativePlatform?.() ? <Navigate to="/login" replace /> : <Landing />}
      />
      <Route path="/login" element={<LoginPage />} />

      {/* MANDATORY PASSWORD CHANGE */}
      <Route
        path="/change-password"
        element={
          <ChangePasswordRoute>
            <ChangePassword />
          </ChangePasswordRoute>
        }
      />

      {/* ADMIN - PROTECTED COMMON LAYOUT */}
      <Route
        element={
          <AdminRoute>
            <AdminLayout />
          </AdminRoute>
        }
      >
        <Route path="/admin-dashboard" element={<AdminDashboard />} />
        <Route path="/admin-students" element={<AdminStudents />} />
        <Route path="/admin-wardens" element={<AdminWardens />} />
        <Route path="/admin-security" element={<AdminSecurity />} />
        <Route path="/admin-reports" element={<AdminReports />} />
      </Route>

      {/* STUDENT */}
      <Route
        path="/student-dashboard"
        element={
          <PasswordChangeGuard>
            <StudentDashboard />
          </PasswordChangeGuard>
        }
      />

      {/* WARDEN - COMMON LAYOUT */}
      <Route
        element={
          <PasswordChangeGuard>
            <WardenLayout />
          </PasswordChangeGuard>
        }
      >

        <Route
          path="/warden-dashboard"
          element={<WardenDashboard />}
        />

        <Route
          path="/warden-students"
          element={<WardenStudents />}
        />

        <Route
          path="/warden-attendance"
          element={<WardenAttendance />}
        />

        <Route
          path="/warden-outpasses"
          element={<WardenOutpass />}
        />

        <Route
          path="/warden-leaves"
          element={<WardenLeaves />}
        />

        <Route
          path="/warden-movements"
          element={<MovementHistory />}
        />

        <Route
          path="/warden-passwords"
          element={<WardenPasswords />}
        />

      </Route>

      {/* SECURITY - EXISTING LAYOUT */}
      <Route
        path="/security-dashboard"
        element={
          <PasswordChangeGuard>
            <SecurityDashboard />
          </PasswordChangeGuard>
        }
      />

      <Route
        path="/gate-management"
        element={
          <PasswordChangeGuard>
            <GateManagement />
          </PasswordChangeGuard>
        }
      />

      <Route
        path="/student-records"
        element={
          <PasswordChangeGuard>
            <StudentRecords />
          </PasswordChangeGuard>
        }
      />

      {/* SECURITY MOVEMENT HISTORY */}
      <Route
        path="/movement-history"
        element={
          <PasswordChangeGuard>
            <MovementHistory />
          </PasswordChangeGuard>
        }
      />

      {/* INVALID ROUTES */}
      <Route
        path="*"
        element={<Navigate to="/login" replace />}
      />

    </Routes>
    </>
  )
}




export default App
