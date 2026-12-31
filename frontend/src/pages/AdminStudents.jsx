import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import confirmDialog from '../lib/confirmDialog'
import { Check as ICheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import API from '../api/axios'
import './Admin.css'

const EMPTY_FORM = {
  name: '',
  registerNumber: '',
  department: '',
  roomNumber: '',
  age: '',
  email: '',
  password: ''
}

function AdminStudents() {
  const token = localStorage.getItem('token')

  const [students, setStudents] = useState([])
  const [departments, setDepartments] = useState([])
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0 })

  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingHasLogin, setEditingHasLogin] = useState(true)
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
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

  const fetchStudents = async (overrides = {}, silent = false) => {
    try {
      setLoading(true)
      setError('')

      const qSearch = overrides.search ?? search
      const qDept = overrides.department ?? departmentFilter
      const qStatus = overrides.status ?? statusFilter

      const params = {}
      if (qSearch.trim()) params.search = qSearch.trim()
      if (qDept && qDept !== 'ALL') params.department = qDept
      if (qStatus && qStatus !== 'ALL') params.status = qStatus

      const response = await API.get('/admin/students', {
        headers: { Authorization: `Bearer ${token}` },
        params
      })

      setStudents(Array.isArray(response.data?.students) ? response.data.students : [])
      setDepartments(Array.isArray(response.data?.departments) ? response.data.departments : [])
      if (response.data?.summary) {
        setSummary(response.data.summary)
      }
    } catch (err) {
      console.error('Admin Fetch Students Error:', err)
      const msg = err.response?.data?.message || 'Unable to load students'
      setError(msg)
      if (!silent) showNotification('error', msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchStudents({}, true)
    }, 200)
    return () => clearTimeout(timer)
  }, [search, departmentFilter, statusFilter])

  const resetForm = () => {
    setFormData(EMPTY_FORM)
    setFormError('')
    setShowPassword(false)
    setIsEditMode(false)
    setEditingId(null)
    setEditingHasLogin(true)
  }

  const openAddForm = () => {
    resetForm()
    setShowForm(true)
  }

  const handleEdit = async (student) => {
    try {
      setFormError('')
      const response = await API.get(`/admin/students/${student.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const details = response.data?.student
      if (!details) throw new Error('Student details not found')

      setFormData({
        name: details.name || '',
        registerNumber: details.register_number || '',
        department: details.department || '',
        roomNumber: details.room_number ?? '',
        age: details.age ?? '',
        email: details.email || '',
        password: ''
      })
      setEditingId(details.id)
      setEditingHasLogin(Boolean(details.user_id))
      setIsEditMode(true)
      setShowPassword(false)
      setShowForm(true)
    } catch (err) {
      console.error('Admin Edit Student Fetch Error:', err)
      showNotification(
        'error',
        err.response?.data?.message || err.message || 'Unable to load student details'
      )
    }
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!formData.name.trim() || !formData.registerNumber.trim() || !formData.department.trim()) {
      setFormError('Name, register number, and department are required.')
      return
    }

    if (!isEditMode) {
      if (!formData.email.trim()) {
        setFormError('Email address is required.')
        return
      }
      if (formData.password.length < 8) {
        setFormError('Password must contain at least 8 characters.')
        return
      }
    } else if (editingHasLogin && !formData.email.trim()) {
      setFormError('Email address is required for students with a login account.')
      return
    }

    try {
      setSaving(true)
      let msg = ''

      if (isEditMode) {
        const payload = {
          name: formData.name,
          registerNumber: formData.registerNumber,
          department: formData.department,
          roomNumber: formData.roomNumber,
          age: formData.age,
          email: formData.email
        }
        const response = await API.put(`/admin/students/${editingId}`, payload, {
          headers: { Authorization: `Bearer ${token}` }
        })
        msg = response.data?.message || 'Student updated successfully'
      } else {
        const response = await API.post('/admin/students', formData, {
          headers: { Authorization: `Bearer ${token}` }
        })
        msg = response.data?.message || 'Student created successfully'
      }

      showNotification('success', msg)
      setShowForm(false)
      resetForm()
      await fetchStudents({}, true)
    } catch (err) {
      console.error('Admin Save Student Error:', err)
      const msg = err.response?.data?.message || 'Unable to save student details'
      setFormError(msg)
      showNotification('error', msg)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (student) => {
    const willActivate = !student.is_active
    const actionLabel = willActivate ? 'reactivate' : 'deactivate'
    const confirmed = await confirmDialog(
      `Are you sure you want to ${actionLabel} ${student.name} (${student.register_number})?`, willActivate ? 'Reactivate student' : 'Deactivate student')
    if (!confirmed) return

    try {
      setUpdatingId(student.id)
      const endpoint = willActivate
        ? `/admin/students/${student.id}/reactivate`
        : `/admin/students/${student.id}/deactivate`

      const response = await API.patch(
        endpoint,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )

      showNotification(
        'success',
        response.data?.message || `Student ${actionLabel}d successfully`
      )
      await fetchStudents({}, true)
    } catch (err) {
      console.error('Admin Toggle Student Status Error:', err)
      showNotification(
        'error',
        err.response?.data?.message || `Unable to ${actionLabel} student`
      )
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="admin-page">
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* PAGE HEADING */}
      <div className="admin-page-heading">
        <div>
          <h2>Hostel Students</h2>
          <p>Manage active and inactive students, login accounts, and rooms.</p>
        </div>

        <div className="admin-page-actions">
          <button
            type="button"
            className="admin-btn-primary"
            onClick={openAddForm}
          >
            + Add Student
          </button>

          <button
            type="button"
            className="admin-btn-orange"
            onClick={() => fetchStudents()}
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
              <h3>{isEditMode ? 'Edit Student Details' : 'Add New Student'}</h3>
              <p>
                {isEditMode
                  ? editingHasLogin
                    ? 'Update student profile and login email.'
                    : 'Update student profile details (no login account linked yet).'
                  : 'Create student record and linked login account.'}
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
                <label>Student Name *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Enter student name"
                  required
                />
              </div>

              <div className="admin-field">
                <label>Register Number *</label>
                <input
                  type="text"
                  name="registerNumber"
                  value={formData.registerNumber}
                  onChange={handleChange}
                  placeholder="Enter register number"
                  required
                />
              </div>

              <div className="admin-field">
                <label>Department *</label>
                <input
                  type="text"
                  name="department"
                  value={formData.department}
                  onChange={handleChange}
                  placeholder="e.g. CSE, ECE, IT"
                  required
                />
              </div>

              <div className="admin-field">
                <label>Room Number</label>
                <input
                  type="number"
                  name="roomNumber"
                  value={formData.roomNumber}
                  onChange={handleChange}
                  placeholder="Enter room number"
                  min="1"
                />
              </div>

              <div className="admin-field">
                <label>Age</label>
                <input
                  type="number"
                  name="age"
                  value={formData.age}
                  onChange={handleChange}
                  placeholder="Enter age"
                  min="1"
                  max="100"
                />
              </div>

              <div className="admin-field">
                <label>
                  Email Address {!isEditMode || editingHasLogin ? '*' : '(No login linked)'}
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder={
                    isEditMode && !editingHasLogin
                      ? 'No linked login account'
                      : 'Enter student email'
                  }
                  disabled={isEditMode && !editingHasLogin}
                  required={!isEditMode || editingHasLogin}
                />
              </div>

              {!isEditMode && (
                <div className="admin-field">
                  <label>Initial Password *</label>
                  <div className="admin-password-wrapper">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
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
                  : 'Create Student'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUMMARY CARDS */}
      <div className="admin-summary-grid">
        <div className="admin-summary-card navy">
          <span>Total Students</span>
          <h2>{summary.total ?? 0}</h2>
        </div>

        <div className="admin-summary-card green">
          <span>Active Students</span>
          <h2>{summary.active ?? 0}</h2>
        </div>

        <div className="admin-summary-card red">
          <span>Inactive Students</span>
          <h2>{summary.inactive ?? 0}</h2>
        </div>
      </div>

      {/* STUDENTS TABLE */}
      <div className="admin-table-card">
        <div className="admin-toolbar">
          <h3>Student Records ({students.length})</h3>

          <div className="admin-filters">
            <input
              type="text"
              placeholder="Search name or register number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter by department"
            >
              <option value="ALL">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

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
          <Skeleton label="Loading student records..." />
        ) : students.length === 0 ? (
          <div className="admin-empty">No students match your current filters.</div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>S.No</th>
                  <th>Student Name</th>
                  <th>Register No</th>
                  <th>Department</th>
                  <th>Room</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student, index) => (
                  <tr key={student.id}>
                    <td>{index + 1}</td>
                    <td className="admin-cell-strong">{student.name || '-'}</td>
                    <td>{student.register_number || '-'}</td>
                    <td>{student.department || '-'}</td>
                    <td>{student.room_number || 'Not Assigned'}</td>
                    <td>
                      {student.email ? (
                        student.email
                      ) : (
                        <span className="admin-badge muted">No Login</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`admin-badge ${
                          student.is_active ? 'success' : 'danger'
                        }`}
                      >
                        {student.is_active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="admin-action-edit"
                          onClick={() => handleEdit(student)}
                          disabled={saving || updatingId !== null}
                        >
                          Edit
                        </button>

                        {student.is_active ? (
                          <button
                            type="button"
                            className="admin-action-danger"
                            onClick={() => handleToggleStatus(student)}
                            disabled={updatingId === student.id}
                          >
                            {updatingId === student.id ? 'Updating...' : 'Deactivate'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="admin-action-success"
                            onClick={() => handleToggleStatus(student)}
                            disabled={updatingId === student.id}
                          >
                            {updatingId === student.id ? 'Updating...' : 'Reactivate'}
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

export default AdminStudents
