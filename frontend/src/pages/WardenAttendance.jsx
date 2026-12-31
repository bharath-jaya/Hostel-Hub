import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import { Check as ICheck } from 'lucide-react'

import { useEffect, useRef, useState } from 'react'
import API from '../api/axios'
import './WardenAttendance.css'

function WardenAttendance() {
  const token = localStorage.getItem('token')

  const [attendance, setAttendance] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')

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

  // FETCH ATTENDANCE
  const fetchAttendance = async (isManualRefresh = false) => {
    try {
      setLoading(true)
      setError('')

      const headers = {
        Authorization: `Bearer ${token}`
      }

      const [attendanceResponse, summaryResponse] = await Promise.all([
        API.get('/attendance/warden', { headers }),
        API.get('/attendance/summary', { headers })
      ])

      setAttendance(
        Array.isArray(attendanceResponse.data)
          ? attendanceResponse.data
          : attendanceResponse.data.attendance || []
      )

      setSummary(
        summaryResponse.data.summary || summaryResponse.data
      )

      if (isManualRefresh) {
        showNotification(
          'success',
          'Attendance records refreshed successfully'
        )
      }

    } catch (err) {
      console.error('Attendance Error:', err)

      const errorMessage =
        err.response?.data?.message ||
        'Unable to fetch attendance'

      setError(errorMessage)

      showNotification('error', errorMessage)

    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAttendance()
  }, [])

  const filteredAttendance = attendance.filter((student) => {
    const searchText = search.trim().toLowerCase()

    const matchesSearch =
      student.name?.toLowerCase().includes(searchText) ||
      student.register_number?.toLowerCase().includes(searchText)

    const matchesStatus =
      statusFilter === 'ALL' ||
      student.status?.toUpperCase() === statusFilter

    return matchesSearch && matchesStatus
  })

  return (
    <section className="attendance-content">

      {/* CUSTOM NOTIFICATION */}
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* PAGE HEADING */}
      <div className="attendance-heading">
        <div>
          <h1>Student Attendance</h1>
          <p>View and monitor hostel attendance records</p>
        </div>

        <div>
          <span className="attendance-date">
            {new Date().toLocaleDateString('en-IN')}
          </span>

          <button
            className="attendance-refresh"
            onClick={() => fetchAttendance(true)}
            disabled={loading}
          >
            {loading ? 'Loading...' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {/* ATTENDANCE SUMMARY */}
      <div className="attendance-summary">

        <div className="attendance-stat">
          <span>Total Students</span>
          <h2>{summary?.total_students ?? 0}</h2>
        </div>

        <div className="attendance-stat present">
          <span>Present</span>
          <h2>{summary?.present_count ?? 0}</h2>
        </div>

        <div className="attendance-stat absent">
          <span>Absent</span>
          <h2>{summary?.absent_count ?? 0}</h2>
        </div>

      </div>

      {/* ATTENDANCE TABLE */}
      <div className="attendance-table-card">

        <div className="attendance-toolbar">

          <input
            type="text"
            placeholder="Search name or register number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Status</option>
            <option value="PRESENT">Present</option>
            <option value="ABSENT">Absent</option>
          </select>

        </div>

        {loading ? (

          <Skeleton label="Loading attendance..." />

        ) : error ? (

          <p className="attendance-error">
            {error}
          </p>

        ) : (

          <div className="attendance-table-wrapper">
            <table className="attendance-table">

              <thead>
                <tr>
                  <th>S.No</th>
                  <th>Student Name</th>
                  <th>Register Number</th>
                  <th>Department</th>
                  <th>Room Number</th>
                  <th>Marked At</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {filteredAttendance.length > 0 ? (

                  filteredAttendance.map((student, index) => (
                    <tr key={student.id || student.student_id || index}>
                      <td>{index + 1}</td>
                      <td>{student.name}</td>
                      <td>{student.register_number}</td>
                      <td>{student.department}</td>
                      <td>{student.room_number || '-'}</td>

                      <td>
                        {student.marked_at
                          ? new Date(student.marked_at).toLocaleTimeString(
                              'en-IN',
                              {
                                hour: '2-digit',
                                minute: '2-digit'
                              }
                            )
                          : '-'}
                      </td>

                      <td>
                        <span
                          className={`attendance-status ${student.status?.toLowerCase()}`}
                        >
                          {student.status || '-'}
                        </span>
                      </td>
                    </tr>
                  ))

                ) : (

                  <tr>
                    <td colSpan="7" className="attendance-empty">
                      No attendance records found
                    </td>
                  </tr>

                )}
              </tbody>

            </table>
          </div>

        )}

      </div>

    </section>
  )
}

export default WardenAttendance
