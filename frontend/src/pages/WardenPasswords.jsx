import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import confirmDialog from '../lib/confirmDialog'
import { Check as ICheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import API from '../api/axios'
import './WardenPasswords.css'

function WardenPasswords() {
  const token = localStorage.getItem('token')
  const currentUser = JSON.parse(localStorage.getItem('user') || 'null')

  const [users, setUsers] = useState([])
  const [summary, setSummary] = useState({
    total: 0,
    students: 0,
    wardens: 0,
    security: 0,
    pending_password_changes: 0
  })

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [selectedUser, setSelectedUser] = useState(null)
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [notification, setNotification] = useState(null)
  const notificationTimer = useRef(null)

  const showNotification = (type, message) => {
    if (notificationTimer.current) {
      clearTimeout(notificationTimer.current)
    }
    setNotification({ type, message })
    notificationTimer.current = setTimeout(() => {
      setNotification(null)
      notificationTimer.current = null
    }, 3500)
  }

  const closeNotification = () => {
    if (notificationTimer.current) {
      clearTimeout(notificationTimer.current)
      notificationTimer.current = null
    }
    setNotification(null)
  }

  useEffect(() => {
    return () => {
      if (notificationTimer.current) {
        clearTimeout(notificationTimer.current)
      }
    }
  }, [])

  const fetchUsers = async (silent = false) => {
    try {
      setLoading(true)
      setError('')

      const params = {}
      if (search.trim()) params.search = search.trim()
      if (roleFilter !== 'ALL') params.role = roleFilter

      const response = await API.get('/warden/passwords/users', {
        headers: { Authorization: `Bearer ${token}` },
        params
      })

      setUsers(Array.isArray(response.data?.users) ? response.data.users : [])
      if (response.data?.summary) {
        setSummary(response.data.summary)
      }
    } catch (err) {
      console.error('Fetch Password Users Error:', err)
      const msg = err.response?.data?.message || 'Unable to load user accounts'
      setError(msg)
      if (!silent) showNotification('error', msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers(true)
    }, 200)
    return () => clearTimeout(timer)
  }, [search, roleFilter])

  const openResetForm = (user) => {
    setSelectedUser(user)
    setTemporaryPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setFormError('')
  }

  const closeResetForm = () => {
    setSelectedUser(null)
    setTemporaryPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setFormError('')
  }

  const handleResetSubmit = async (e) => {
    e.preventDefault()
    setFormError('')

    if (temporaryPassword.length < 8) {
      setFormError('Temporary password must contain at least 8 characters.')
      return
    }

    if (temporaryPassword !== confirmPassword) {
      setFormError('Temporary passwords do not match.')
      return
    }

    const confirmed = await confirmDialog(
      `Set a temporary password for "${selectedUser.username}" (${selectedUser.role})? They will be required to change it on their next login.`, 'Set password')
    if (!confirmed) return

    try {
      setSaving(true)
      const response = await API.patch(
        `/warden/passwords/${selectedUser.id}/reset`,
        { temporaryPassword, confirmPassword },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      )

      showNotification(
        'success',
        response.data?.message || 'Temporary password set successfully'
      )
      closeResetForm()
      await fetchUsers(true)
    } catch (err) {
      console.error('Reset Password Error:', err)
      const msg = err.response?.data?.message || 'Unable to reset password'
      setFormError(msg)
      showNotification('error', msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="warden-pw-content">
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* HEADING */}
      <div className="warden-pw-heading">
        <div>
          <h2>Password Management</h2>
          <p>
            Reset passwords for Student, Warden, and Security accounts by assigning a temporary password.
          </p>
        </div>

        <button
          type="button"
          className="warden-pw-refresh"
          onClick={() => fetchUsers()}
          disabled={loading}
        >
          {loading ? 'Loading...' : '↻ Refresh'}
        </button>
      </div>

      {/* RESET PASSWORD FORM */}
      {selectedUser && (
        <div className="warden-pw-form-card">
          <div className="warden-pw-form-heading">
            <div>
              <h3>Reset Password — {selectedUser.student_name || selectedUser.username}</h3>
              <p>
                {selectedUser.email} · Role: <strong>{selectedUser.role}</strong>. User must set a new password on next login.
              </p>
            </div>
            <button
              type="button"
              className="warden-pw-close"
              onClick={closeResetForm}
              disabled={saving}
            >
              ×
            </button>
          </div>

          {formError && <div className="warden-pw-error">{formError}</div>}

          <form onSubmit={handleResetSubmit}>
            <div className="warden-pw-form-grid">
              <div className="warden-pw-field">
                <label htmlFor="temp-password">Temporary Password *</label>
                <div className="warden-pw-password-wrapper">
                  <input
                    id="temp-password"
                    type={showPassword ? 'text' : 'password'}
                    value={temporaryPassword}
                    onChange={(e) => setTemporaryPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    minLength="8"
                    required
                  />
                  <button
                    type="button"
                    className="warden-pw-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="warden-pw-field">
                <label htmlFor="confirm-temp-password">Confirm Temporary Password *</label>
                <input
                  id="confirm-temp-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter temporary password"
                  minLength="8"
                  required
                />
              </div>
            </div>

            <div className="warden-pw-form-actions">
              <button
                type="button"
                className="warden-pw-cancel"
                onClick={closeResetForm}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="warden-pw-submit"
                disabled={saving}
              >
                {saving ? 'Resetting...' : 'Set Temporary Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUMMARY CARDS */}
      <div className="warden-pw-summary">
        <div className="warden-pw-stat navy">
          <span>Manageable Accounts</span>
          <h2>{summary.total}</h2>
        </div>

        <div className="warden-pw-stat">
          <span>Students</span>
          <h2>{summary.students}</h2>
        </div>

        <div className="warden-pw-stat">
          <span>Staff (Warden / Security)</span>
          <h2>{Number(summary.wardens) + Number(summary.security)}</h2>
        </div>

        <div className="warden-pw-stat orange">
          <span>Temp PW Pending Change</span>
          <h2>{summary.pending_password_changes}</h2>
        </div>
      </div>

      {/* USERS TABLE */}
      <div className="warden-pw-table-card">
        <div className="warden-pw-toolbar">
          <h3>User Accounts ({users.length})</h3>

          <div className="warden-pw-filters">
            <input
              type="text"
              placeholder="Search name, register no, username, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
            >
              <option value="ALL">All Roles</option>
              <option value="STUDENT">Students</option>
              <option value="WARDEN">Wardens</option>
              <option value="SECURITY">Security</option>
            </select>
          </div>
        </div>

        {error && <div className="warden-pw-error">{error}</div>}

        {loading ? (
          <Skeleton label="Loading user accounts..." />
        ) : users.length === 0 ? (
          <div className="warden-pw-empty">No matching accounts found.</div>
        ) : (
          <div className="warden-pw-table-wrapper">
            <table className="warden-pw-table">
              <thead>
                <tr>
                  <th>S.No</th>
                  <th>User / Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Details</th>
                  <th>Password Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u, index) => {
                  const isSelf = Number(u.id) === Number(currentUser?.id)
                  return (
                    <tr key={u.id}>
                      <td>{index + 1}</td>
                      <td className="warden-pw-name">
                        {u.student_name || u.username}
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <span className="warden-pw-badge navy">{u.role}</span>
                      </td>
                      <td>
                        {u.role === 'STUDENT'
                          ? `${u.register_number || u.username}${u.room_number ? ` · Room ${u.room_number}` : ''}`
                          : u.username}
                      </td>
                      <td>
                        {u.must_change_password ? (
                          <span className="warden-pw-badge warning">
                            Change Required
                          </span>
                        ) : (
                          <span className="warden-pw-badge success">
                            Active
                          </span>
                        )}
                      </td>
                      <td>
                        {isSelf ? (
                          <span className="warden-pw-self">Current User</span>
                        ) : (
                          <button
                            type="button"
                            className="warden-pw-reset-btn"
                            onClick={() => openResetForm(u)}
                            disabled={saving}
                          >
                            Reset Password
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}

export default WardenPasswords
