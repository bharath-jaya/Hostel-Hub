import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import confirmDialog from '../lib/confirmDialog'
import { Check as ICheck } from 'lucide-react'

import { useEffect, useRef, useState } from 'react'
import API from '../api/axios'
import './WardenStudents.css'

function WardenStudents() {
  const token = localStorage.getItem('token')

  const [students, setStudents] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showAddForm, setShowAddForm] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [editingStudentId, setEditingStudentId] = useState(null)

  const [saving, setSaving] = useState(false)
  const [vacatingId, setVacatingId] = useState(null)

  const [formError, setFormError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  // CUSTOM NOTIFICATION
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

  const [formData, setFormData] = useState({
    name: '',
    registerNumber: '',
    department: '',
    roomNumber: '',
    age: '',
    email: '',
    password: ''
  })

  // FETCH STUDENTS
  // silent=true means refresh failure will not overwrite action notification.
  const fetchStudents = async (silent = false) => {
    try {
      setLoading(true)
      setError('')

      const response = await API.get('/students', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      const studentData = response.data?.students

      setStudents(
        Array.isArray(studentData) ? studentData : []
      )
    } catch (err) {
      console.error('Fetch Students Error:', err)

      const errorMessage =
        err.response?.data?.message ||
        'Unable to load students'

      setError(errorMessage)
      setStudents([])

      if (!silent) {
        showNotification('error', errorMessage)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchStudents()
  }, [])

  // HANDLE FORM INPUTS
  const handleInputChange = (e) => {
    const { name, value } = e.target

    setFormData((prev) => ({
      ...prev,
      [name]: value
    }))
  }

  // RESET FORM
  const resetForm = () => {
    setFormData({
      name: '',
      registerNumber: '',
      department: '',
      roomNumber: '',
      age: '',
      email: '',
      password: ''
    })

    setFormError('')
    setShowPassword(false)
    setIsEditMode(false)
    setEditingStudentId(null)
  }

  // OPEN ADD STUDENT FORM
  const openAddForm = () => {
    resetForm()
    setShowAddForm(true)
  }

  // OPEN EDIT STUDENT FORM
  const handleEditStudent = async (student) => {
    try {
      setError('')
      setFormError('')

      const response = await API.get(
        `/students/${student.id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      const studentDetails = response.data?.student

      if (!studentDetails) {
        throw new Error('Student details not found')
      }

      setFormData({
        name: studentDetails.name || '',
        registerNumber: studentDetails.register_number || '',
        department: studentDetails.department || '',
        roomNumber: studentDetails.room_number ?? '',
        age: studentDetails.age ?? '',
        email: studentDetails.email || '',
        password: ''
      })

      setEditingStudentId(student.id)
      setIsEditMode(true)
      setShowPassword(false)
      setShowAddForm(true)

    } catch (err) {
      console.error('Edit Student Fetch Error:', err)

      const errorMessage =
        err.response?.data?.message ||
        err.message ||
        'Unable to load student details for editing'

      setError(errorMessage)
      showNotification('error', errorMessage)
    }
  }

  // ADD OR UPDATE STUDENT
  const handleAddStudent = async (e) => {
    e.preventDefault()

    try {
      setSaving(true)
      setFormError('')

      let successMessage = ''

      if (isEditMode) {
        const { password, ...updateData } = formData

        const response = await API.put(
          `/students/${editingStudentId}`,
          updateData,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        )

        successMessage =
          response.data?.message ||
          'Student details updated successfully'

      } else {
        const response = await API.post(
          '/students',
          formData,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        )

        successMessage =
          response.data?.message ||
          'Student added successfully'
      }

      // SHOW SUCCESS IMMEDIATELY AFTER API SUCCESS
      showNotification('success', successMessage)

      resetForm()
      setShowAddForm(false)

      // Refresh failure will not replace the success notification
      await fetchStudents(true)

    } catch (err) {
      console.error('Save Student Error:', err)

      const errorMessage =
        err.response?.data?.message ||
        'Unable to save student details'

      setFormError(errorMessage)
      showNotification('error', errorMessage)

    } finally {
      setSaving(false)
    }
  }

  // VACATE STUDENT
  const handleVacateStudent = async (student) => {
    const confirmed = await confirmDialog(
      `Are you sure you want to vacate ${student.name} (${student.register_number}) from the hostel?`, 'Vacate student')

    if (!confirmed) return

    try {
      setVacatingId(student.id)
      setError('')

      const response = await API.patch(
        `/students/${student.id}/vacate`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      const successMessage =
        response.data?.message ||
        'Student vacated successfully'

      // SHOW SUCCESS IMMEDIATELY AFTER API SUCCESS
      showNotification('success', successMessage)

      // Refresh failure will not replace the success notification
      await fetchStudents(true)

    } catch (err) {
      console.error('Vacate Student Error:', err)

      const errorMessage =
        err.response?.data?.message ||
        'Unable to vacate student'

      setError(errorMessage)
      showNotification('error', errorMessage)

    } finally {
      setVacatingId(null)
    }
  }

  // SEARCH FILTER
  const searchText = search.trim().toLowerCase()

  const filteredStudents = students.filter((student) => {
    const name = String(student.name || '').toLowerCase()

    const registerNumber = String(
      student.register_number || ''
    ).toLowerCase()

    const department = String(
      student.department || ''
    ).toLowerCase()

    const roomNumber = String(
      student.room_number || ''
    ).toLowerCase()

    return (
      name.includes(searchText) ||
      registerNumber.includes(searchText) ||
      department.includes(searchText) ||
      roomNumber.includes(searchText)
    )
  })

  return (
    <section className="warden-students-content">

      {/* CUSTOM NOTIFICATION */}
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* PAGE HEADING */}
      <div className="warden-students-heading">
        <div>
          <h2>Hostel Students</h2>
          <p>Student information and room allocation.</p>
        </div>

        <div className="warden-students-actions">
          <button
            className="warden-students-add"
            onClick={openAddForm}
          >
            + Add Student
          </button>

          <button
            className="warden-students-refresh"
            onClick={() => fetchStudents()}
            disabled={loading}
          >
            {loading ? 'Loading...' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {/* ADD / EDIT STUDENT FORM */}
      {showAddForm && (
        <div className="warden-students-form-card">

          <div className="warden-students-form-heading">
            <div>
              <h3>
                {isEditMode ? 'Edit Student Details' : 'Add New Student'}
              </h3>

              <p>
                {isEditMode
                  ? 'Update student information.'
                  : 'Enter student details and create login account.'}
              </p>
            </div>

            <button
              type="button"
              className="warden-students-close"
              onClick={() => {
                setShowAddForm(false)
                resetForm()
              }}
              disabled={saving}
            >
              ×
            </button>
          </div>

          {formError && (
            <div className="warden-students-error">
              {formError}
            </div>
          )}

          <form onSubmit={handleAddStudent}>
            <div className="warden-students-form-grid">

              <div className="warden-students-field">
                <label>Student Name *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="Enter student name"
                  required
                />
              </div>

              <div className="warden-students-field">
                <label>Register Number *</label>
                <input
                  type="text"
                  name="registerNumber"
                  value={formData.registerNumber}
                  onChange={handleInputChange}
                  placeholder="Enter register number"
                  required
                />
              </div>

              <div className="warden-students-field">
                <label>Department *</label>
                <input
                  type="text"
                  name="department"
                  value={formData.department}
                  onChange={handleInputChange}
                  placeholder="Enter department"
                  required
                />
              </div>

              <div className="warden-students-field">
                <label>Room Number</label>
                <input
                  type="number"
                  name="roomNumber"
                  value={formData.roomNumber}
                  onChange={handleInputChange}
                  placeholder="Enter room number"
                  min="1"
                />
              </div>

              <div className="warden-students-field">
                <label>Age</label>
                <input
                  type="number"
                  name="age"
                  value={formData.age}
                  onChange={handleInputChange}
                  placeholder="Enter age"
                  min="1"
                  max="100"
                />
              </div>

              <div className="warden-students-field">
                <label>Email Address *</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="Enter student email"
                  required
                />
              </div>

              {/* PASSWORD - ADD MODE ONLY */}
              {!isEditMode && (
                <div className="warden-students-field warden-students-password-field">
                  <label>Initial Password *</label>

                  <div className="warden-password-wrapper">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      value={formData.password}
                      onChange={handleInputChange}
                      placeholder="Minimum 8 characters"
                      minLength="8"
                      required
                    />

                    <button
                      type="button"
                      className="warden-password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
              )}

            </div>

            <div className="warden-students-form-actions">

              <button
                type="button"
                className="warden-students-cancel"
                onClick={() => {
                  setShowAddForm(false)
                  resetForm()
                }}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="warden-students-submit"
                disabled={saving}
              >
                {saving
                  ? (isEditMode ? 'Saving...' : 'Creating...')
                  : (isEditMode ? 'Save Changes' : 'Create Student')}
              </button>

            </div>
          </form>
        </div>
      )}

      {/* SUMMARY */}
      <div className="warden-students-summary">
        <div>
          <span>Total Students</span>
          <h2>{students.length}</h2>
        </div>

        <div>
          <span>Search Results</span>
          <h2>{filteredStudents.length}</h2>
        </div>
      </div>

      {/* STUDENT TABLE */}
      <div className="warden-students-table-card">

        <div className="warden-students-toolbar">
          <h3>Student Records</h3>

          <input
            type="text"
            placeholder="Search name, register number, department, room..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* ERROR */}
        {error && (
          <div className="warden-students-error">
            {error}
          </div>
        )}

        {/* TABLE DATA */}
        {loading ? (

          <Skeleton label="Loading student records..." />

        ) : error ? (

          <div className="warden-students-empty">
            Unable to display student records.
          </div>

        ) : filteredStudents.length === 0 ? (

          <div className="warden-students-empty">
            No students found.
          </div>

        ) : (

          <div className="warden-students-table-wrapper">
            <table className="warden-students-table">

              <thead>
                <tr>
                  <th>S.No</th>
                  <th>Student Name</th>
                  <th>Register Number</th>
                  <th>Department</th>
                  <th>Room Number</th>
                  <th>Age</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredStudents.map((student, index) => (
                  <tr key={student.id || index}>
                    <td>{index + 1}</td>

                    <td className="warden-student-name">
                      {student.name || '-'}
                    </td>

                    <td>
                      {student.register_number || '-'}
                    </td>

                    <td>
                      {student.department || '-'}
                    </td>

                    <td>
                      {student.room_number || 'Not Assigned'}
                    </td>

                    <td>
                      {student.age ?? 'N/A'}
                    </td>

                    <td>
                      <div className="warden-student-row-actions">

                        <button
                          type="button"
                          className="warden-student-edit"
                          onClick={() => handleEditStudent(student)}
                          disabled={saving || vacatingId !== null}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="warden-student-vacate"
                          onClick={() => handleVacateStudent(student)}
                          disabled={vacatingId === student.id}
                        >
                          {vacatingId === student.id
                            ? 'Vacating...'
                            : 'Vacate'}
                        </button>

                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>

            </table>
          </div>

        )}

      </div>

    </section>
  )
}

export default WardenStudents
