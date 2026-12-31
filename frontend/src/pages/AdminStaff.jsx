import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import confirmDialog from '../lib/confirmDialog'
import { Check as ICheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import API from '../api/axios'
import './Admin.css'

const EMPTY_FORM = {
  username: '',
  email: '',
  password: ''
}

function AdminStaff({ role }) {
  const token = localStorage.getItem('token')
  const isWarden = role === 'WARDEN'
  const label = isWarden ? 'Warden' : 'Security Staff'
  const labelPlural = isWarden ? 'Wardens' : 'Security Staff'

  const [staffList, setStaffList] = useState([])
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0 })

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Add / Edit form state
  const [showForm, setShowForm] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)

  // Reset Password form state
  const [resetTarget, setResetTarget] = useState(null)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showResetPw, setShowResetPw] = useState(false)
  const [resetError, setResetError] = useState('')
  const [resetting, setResetting] = useState(false)

  const [updatingId, setUpdatingId] = useState(null)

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

  const fetchStaff = async (silent = false) => {
    try {
      setLoading(true)
      setError('')

      const params = { role }
      if (statusFilter !== 'ALL') params.status = statusFilter
      if (search.trim()) params.search = search.trim()

      const response = await API.get('/admin/staff', {
        headers: { Authorization: `Bearer ${token}` },
        params
      })

      setStaffList(Array.isArray(response.data?.staff) ? response.data.staff : [])
      const s = response.data?.summary
      if (s) {
        setSummary(
          isWarden
            ? {
                total: s.total_wardens ?? 0,
                active: s.active_wardens ?? 0,
                inactive: s.inactive_wardens ?? 0
              }
            : {
                total: s.total_security ?? 0,
                active: s.active_security ?? 0,
                inactive: s.inactive_security ?? 0
              }
        )
      }
    } catch (err) {
      console.error(`Admin Fetch ${label} Error:`, err)
      const msg = err.response?.data?.message || `Unable to load ${labelPlural.toLowerCase()}`
      setError(msg)
      if (!silent) showNotification('error', msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchStaff(true)
    }, 200)
    return () => clearTimeout(timer)
  }, [role, search, statusFilter])

  const resetForm = () => {
    setFormData(EMPTY_FORM)
    setFormError('')
    setShowPassword(false)
    setIsEditMode(false)
    setEditingId(null)
  }

  const openAddForm = () => {
    setResetTarget(null)
    resetForm()
    setShowForm(true)
  }

  const openEditForm = (staff) => {
    setResetTarget(null)
    setFormError('')
    setFormData({
      username: staff.username || '',
      email: staff.email || '',
      password: ''
    })
    setEditingId(staff.id)
    setIsEditMode(true)
    setShowPassword(false)
    setShowForm(true)
  }

  const openResetForm = (staff) => {
    setShowForm(false)
    resetForm()
    setResetTarget(staff)
    setNewPassword('')
    setConfirmPassword('')
    setShowResetPw(false)
    setResetError('')
  }

  const closeResetForm = () => {
    setResetTarget(null)
    setNewPassword('')
    setConfirmPassword('')
    setResetError('')
    setShowResetPw(false)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!formData.username.trim() || !formData.email.trim()) {
      setFormError('Username and email are required.')
      return
    }

    if (!isEditMode && formData.password.length < 8) {
      setFormError('Password must contain at least 8 characters.')
      return
    }

    try {
      setSaving(true)
      let msg = ''

      if (isEditMode) {
        const response = await API.put(
          `/admin/staff/${editingId}`,
          {
            username: formData.username.trim(),
            email: formData.email.trim(),
            role
          },
          { headers: { Authorization: `Bearer ${token}` } }
        )
        msg = response.data?.message || `${label} updated successfully`
      } else {
        const response = await API.post(
          '/admin/staff',
          {
            username: formData.username.trim(),
            email: formData.email.trim(),
            password: formData.password,
            role
          },
          { headers: { Authorization: `Bearer ${token}` } }
        )
        msg = response.data?.message || `${label} account created successfully`
      }

      showNotification('success', msg)
      setShowForm(false)
      resetForm()
      await fetchStaff(true)
    } catch (err) {
      console.error(`Admin Save ${label} Error:`, err)
      const msg = err.response?.data?.message || `Unable to save ${label.toLowerCase()} account`
      setFormError(msg)
      showNotification('error', msg)
    } finally {
      setSaving(false)
    }
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    setResetError('')

    if (newPassword.length < 8) {
      setResetError('New password must contain at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setResetError('Passwords do not match.')
      return
    }

    try {
      setResetting(true)
      const response = await API.patch(
        `/admin/staff/${resetTarget.id}/password`,
        { password: newPassword },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      showNotification(
        'success',
        response.data?.message || 'Password reset successfully'
      )
      closeResetForm()
    } catch (err) {
      console.error('Admin Reset Staff Password Error:', err)
      const msg = err.response?.data?.message || 'Unable to reset password'
      setResetError(msg)
      showNotification('error', msg)
    } finally {
      setResetting(false)
    }
  }

  const handleToggleStatus = async (staff) => {
    const willActivate = !staff.is_active
    const actionLabel = willActivate ? 'reactivate' : 'deactivate'
    const extra = willActivate
      ? 'They will be able to sign in again.'
      : 'They will no longer be able to sign in, but historical records remain preserved.'

    const confirmed = await confirmDialog(
      `Are you sure you want to ${actionLabel} "${staff.username}"? ${extra}`, willActivate ? 'Reactivate account' : 'Deactivate account')
    if (!confirmed) return

    try {
      setUpdatingId(staff.id)
      const endpoint = willActivate
        ? `/admin/staff/${staff.id}/reactivate`
        : `/admin/staff/${staff.id}/deactivate`

      const response = await API.patch(
        endpoint,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      showNotification(
        'success',
        response.data?.message || `${label} ${actionLabel}d successfully`
      )
      await fetchStaff(true)
    } catch (err) {
      console.error(`Admin Toggle ${label} Error:`, err)
      showNotification(
        'error',
        err.response?.data?.message || `Unable to ${actionLabel} account`
      )
    } finally {
      setUpdatingId(null)
    }
  }

  const formatDate = (value) => {
    if (!value) return 'N/A'
    return new Date(value).toLocaleDateString('en-IN', {
      dateStyle: 'medium'
    })
  }

  return (
    <div className="admin-page">
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* PAGE HEADING */}
      <div className="admin-page-heading">
        <div>
          <h2>{labelPlural} Accounts</h2>
          <p>
            Manage {labelPlural.toLowerCase()} accounts. Accounts are deactivated instead of deleted to preserve hostel history.
          </p>
        </div>

        <div className="admin-page-actions">
          <button
            type="button"
            className="admin-btn-primary"
            onClick={openAddForm}
          >
            + Add {label}
          </button>

          <button
            type="button"
            className="admin-btn-orange"
            onClick={() => fetchStaff()}
            disabled={loading}
          >
            {loading ? 'Loading...' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {/* ADD / EDIT FORM */}
      {showForm && (
        <div className="admin-form-card">
          <div className="admin-form-heading">
            <div>
              <h3>{isEditMode ? `Edit ${label} Account` : `Create ${label} Account`}</h3>
              <p>
                {isEditMode
                  ? 'Update username or email address.'
                  : `Create a new active ${label.toLowerCase()} login account.`}
              </p>
            </div>
            <button
              type="button"
              className="admin-form-close"
              onClick={() => {
                setShowForm(false)
                resetForm()
              }}
              disabled={saving}
            >
              ×
            </button>
          </div>

          {formError && <div className="admin-error-box">{formError}</div>}

          <form onSubmit={handleSubmit}>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label>Username *</label>
                <input
                  type="text"
                  value={formData.username}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, username: e.target.value }))
                  }
                  placeholder={`Enter ${label.toLowerCase()} username`}
                  required
                />
              </div>

              <div className="admin-field">
                <label>Email Address *</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, email: e.target.value }))
                  }
                  placeholder={`Enter ${label.toLowerCase()} email`}
                  required
                />
              </div>

              {!isEditMode && (
                <div className="admin-field">
                  <label>Initial Password *</label>
                  <div className="admin-password-wrapper">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, password: e.target.value }))
                      }
                      placeholder="Minimum 8 characters"
                      minLength="8"
                      required
                    />
                    <button
                      type="button"
                      className="admin-password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="admin-form-actions">
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => {
                  setShowForm(false)
                  resetForm()
                }}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="admin-btn-orange"
                disabled={saving}
              >
                {saving
                  ? isEditMode
                    ? 'Saving...'
                    : 'Creating...'
                  : isEditMode
                  ? 'Save Changes'
                  : `Create ${label}`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RESET PASSWORD FORM */}
      {resetTarget && (
        <div className="admin-form-card">
          <div className="admin-form-heading">
            <div>
              <h3>Reset Password — {resetTarget.username}</h3>
              <p>Set a new password (minimum 8 characters) for {resetTarget.email}.</p>
            </div>
            <button
              type="button"
              className="admin-form-close"
              onClick={closeResetForm}
              disabled={resetting}
            >
              ×
            </button>
          </div>

          {resetError && <div className="admin-error-box">{resetError}</div>}

          <form onSubmit={handleResetPassword}>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label>New Password *</label>
                <div className="admin-password-wrapper">
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    minLength="8"
                    required
                  />
                  <button
                    type="button"
                    className="admin-password-toggle"
                    onClick={() => setShowResetPw(!showResetPw)}
                  >
                    {showResetPw ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="admin-field">
                <label>Confirm Password *</label>
                <input
                  type={showResetPw ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  minLength="8"
                  required
                />
              </div>
            </div>

            <div className="admin-form-actions">
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={closeResetForm}
                disabled={resetting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="admin-btn-orange"
                disabled={resetting}
              >
                {resetting ? 'Updating...' : 'Reset Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUMMARY CARDS */}
      <div className="admin-summary-grid">
        <div className="admin-summary-card navy">
          <span>Total {labelPlural}</span>
          <h2>{summary.total}</h2>
        </div>

        <div className="admin-summary-card green">
          <span>Active Accounts</span>
          <h2>{summary.active}</h2>
        </div>

        <div className="admin-summary-card red">
          <span>Inactive Accounts</span>
          <h2>{summary.inactive}</h2>
        </div>
      </div>

      {/* STAFF TABLE */}
      <div className="admin-table-card">
        <div className="admin-toolbar">
          <h3>{labelPlural} List ({staffList.length})</h3>

          <div className="admin-filters">
            <input
              type="text"
              placeholder="Search username or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        {error && <div className="admin-error-box">{error}</div>}

        {loading ? (
          <Skeleton label={`Loading ${labelPlural.toLowerCase()}...`} />
        ) : staffList.length === 0 ? (
          <div className="admin-empty">No {labelPlural.toLowerCase()} found.</div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>S.No</th>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {staffList.map((staff, index) => (
                  <tr key={staff.id}>
                    <td>{index + 1}</td>
                    <td className="admin-cell-strong">{staff.username}</td>
                    <td>{staff.email}</td>
                    <td>
                      <span className="admin-badge navy">{staff.role}</span>
                    </td>
                    <td>
                      <span
                        className={`admin-badge ${
                          staff.is_active ? 'success' : 'danger'
                        }`}
                      >
                        {staff.is_active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td>{formatDate(staff.created_at)}</td>
                    <td>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="admin-action-edit"
                          onClick={() => openEditForm(staff)}
                          disabled={saving || resetting || updatingId !== null}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="admin-action-warn"
                          onClick={() => openResetForm(staff)}
                          disabled={saving || resetting || updatingId !== null}
                        >
                          Reset PW
                        </button>

                        {staff.is_active ? (
                          <button
                            type="button"
                            className="admin-action-danger"
                            onClick={() => handleToggleStatus(staff)}
                            disabled={updatingId === staff.id}
                          >
                            {updatingId === staff.id ? 'Updating...' : 'Deactivate'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="admin-action-success"
                            onClick={() => handleToggleStatus(staff)}
                            disabled={updatingId === staff.id}
                          >
                            {updatingId === staff.id ? 'Updating...' : 'Reactivate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default AdminStaff
