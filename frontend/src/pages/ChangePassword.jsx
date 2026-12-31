import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import API from '../api/axios'
import LogoutButton from '../components/LogoutButton'
import { Building2, Eye, EyeOff } from 'lucide-react'
import './ChangePassword.css'

function getDashboardPath(role) {
  if (role === 'STUDENT') return '/student-dashboard'
  if (role === 'WARDEN') return '/warden-dashboard'
  if (role === 'SECURITY') return '/security-dashboard'
  if (role === 'ADMIN') return '/admin-dashboard'
  return '/'
}

function ChangePassword() {
  const navigate = useNavigate()
  const user = JSON.parse(localStorage.getItem('user') || 'null')

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (newPassword.length < 8) {
      setError('New password must contain at least 8 characters.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    try {
      setSaving(true)
      const token = localStorage.getItem('token')

      const response = await API.post(
        '/auth/change-password',
        { newPassword, confirmPassword },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      const { token: freshToken, user: updatedUser } = response.data
      localStorage.setItem('token', freshToken)
      localStorage.setItem('user', JSON.stringify(updatedUser))

      setSuccess('Password changed successfully! Redirecting to your dashboard...')

      setTimeout(() => {
        navigate(getDashboardPath(updatedUser.role), { replace: true })
      }, 900)
    } catch (err) {
      console.error('Change Password Error:', err)
      setError(
        err.response?.data?.message ||
        'Unable to change password. Please try again.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="change-pw-page">
      <div className="change-pw-card hh-rise">
        <div className="change-pw-brand">
          <div className="change-pw-brand-icon"><Building2 size={22} /></div>
          <div>
            <h2>
              Hostel<span>Hub</span>
            </h2>
            <p>SMART HOSTEL MANAGEMENT</p>
          </div>
        </div>

        <div className="change-pw-heading">
          <span className="change-pw-badge">Security update required</span>
          <h1>Set a new password</h1>
          <p>
            Hello <strong>{user?.username || 'User'}</strong>. Your password was reset by the warden or admin.
            Please choose a new password (different from your temporary password) to continue.
          </p>
        </div>

        {error && <div className="change-pw-error">{error}</div>}
        {success && <div className="change-pw-success">{success}</div>}

        <form onSubmit={handleSubmit}>
          <div className="change-pw-group">
            <label htmlFor="newPassword">New Password *</label>
            <div className="change-pw-input-wrap">
              <input
                id="newPassword"
                type={showNewPassword ? 'text' : 'password'}
                placeholder="Minimum 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength="8"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                className="change-pw-toggle"
                onClick={() => setShowNewPassword(!showNewPassword)}
              >
                {showNewPassword ? <EyeOff size={18} aria-label="Hide password" /> : <Eye size={18} aria-label="Show password" />}
              </button>
            </div>
          </div>

          <div className="change-pw-group">
            <label htmlFor="confirmPassword">Confirm New Password *</label>
            <div className="change-pw-input-wrap">
              <input
                id="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength="8"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                className="change-pw-toggle"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? <EyeOff size={18} aria-label="Hide password" /> : <Eye size={18} aria-label="Show password" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="change-pw-submit"
            disabled={saving || Boolean(success)}
          >
            {saving ? 'Updating Password...' : 'Update Password & Continue'}
          </button>
        </form>

        <div className="change-pw-footer">
          <LogoutButton />
        </div>
      </div>
    </div>
  )
}

export default ChangePassword
