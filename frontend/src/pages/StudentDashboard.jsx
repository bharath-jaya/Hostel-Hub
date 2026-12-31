import SidebarToggle from '../components/SidebarToggle'
import EmptyState from '../components/EmptyState'
import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import { CalendarCheck as ICalendarCheck, Check as ICheck, ClipboardList as IClipboardList, DoorOpen as IDoorOpen, FileText as IFileText, GraduationCap as IGraduationCap, LayoutDashboard as ILayoutDashboard, Menu as IMenu, TriangleAlert as ITriangleAlert, User as IUser, X as IX } from 'lucide-react'

import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import API from '../api/axios'
import LogoutButton from '../components/LogoutButton'
import './StudentDashboard.css'

function StudentDashboard() {
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeSection, setActiveSection] = useState('Dashboard')
  const [menuOpen, setMenuOpen] = useState(false)
  const [notification, setNotification] = useState(null)

  const [attendanceLoading, setAttendanceLoading] = useState(false)
  const [attendanceHistoryLoading, setAttendanceHistoryLoading] = useState(false)
  const [attendanceHistory, setAttendanceHistory] = useState([])

  const [outpasses, setOutpasses] = useState([])
  const [outpassLoading, setOutpassLoading] = useState(false)
  const [outpassSubmitting, setOutpassSubmitting] = useState(false)

  const [leaves, setLeaves] = useState([])
  const [leaveLoading, setLeaveLoading] = useState(false)
  const [leaveSubmitting, setLeaveSubmitting] = useState(false)

  const [gateHistory, setGateHistory] = useState([])
  const [gateLoading, setGateLoading] = useState(false)

  const [outpassForm, setOutpassForm] = useState({
    reason: '',
    destination: '',
    departure_time: '',
    expected_return_time: ''
  })

  const [leaveForm, setLeaveForm] = useState({
    leave_type: 'HOME',
    reason: '',
    from_date: '',
    to_date: ''
  })

  // CUSTOM NOTIFICATION
  const showNotification = (type, message) => {
    setNotification({ type, message })
  }

  // AUTO CLOSE NOTIFICATION
  useEffect(() => {
    if (!notification) return

    const timer = setTimeout(() => {
      setNotification(null)
    }, 4000)

    return () => clearTimeout(timer)
  }, [notification])

  const getConfig = () => ({
    headers: {
      Authorization: `Bearer ${localStorage.getItem('token')}`
    }
  })

  // DASHBOARD
  const fetchDashboard = async () => {
    try {
      const response = await API.get('/student/dashboard', getConfig())
      setDashboard(response.data.dashboard)
      setError('')
    } catch (err) {
      console.error('Student Dashboard Error:', err)
      setError(err.response?.data?.message || 'Unable to load dashboard')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDashboard()
  }, [])

  // ATTENDANCE HISTORY
  const fetchAttendanceHistory = async () => {
    try {
      setAttendanceHistoryLoading(true)
      const response = await API.get('/attendance/history', getConfig())
      setAttendanceHistory(response.data.history || [])
    } catch (err) {
      showNotification(
        'error',
        err.response?.data?.message || 'Unable to fetch attendance history'
      )
    } finally {
      setAttendanceHistoryLoading(false)
    }
  }

  // OUTPASS HISTORY
  const fetchOutpasses = async () => {
    try {
      setOutpassLoading(true)
      const response = await API.get('/outpass/my-history', getConfig())
      setOutpasses(response.data.history || [])
    } catch (err) {
      showNotification(
        'error',
        err.response?.data?.message || 'Unable to fetch outpass history'
      )
    } finally {
      setOutpassLoading(false)
    }
  }

  // LEAVE HISTORY
  const fetchLeaves = async () => {
    try {
      setLeaveLoading(true)
      const response = await API.get('/leave/history', getConfig())
      setLeaves(
        response.data.leave_history ||
        response.data.history ||
        []
      )
    } catch (err) {
      showNotification(
        'error',
        err.response?.data?.message || 'Unable to fetch leave history'
      )
    } finally {
      setLeaveLoading(false)
    }
  }

  // GATE HISTORY
  const fetchGateHistory = async () => {
    try {
      setGateLoading(true)
      const response = await API.get('/gate/my-history', getConfig())
      setGateHistory(response.data.history || [])
    } catch (err) {
      showNotification(
        'error',
        err.response?.data?.message || 'Unable to fetch gate history'
      )
    } finally {
      setGateLoading(false)
    }
  }

  // SIDEBAR NAVIGATION
  const handleNavigation = (section) => {
    setActiveSection(section)
    setMenuOpen(false)

    if (section === 'Attendance') fetchAttendanceHistory()
    if (section === 'Outpasses') fetchOutpasses()
    if (section === 'Leave Requests') fetchLeaves()
    if (section === 'Gate History') fetchGateHistory()
  }

  // GPS ATTENDANCE
  const handleMarkAttendance = async () => {
    try {
      setAttendanceLoading(true)

      if (!navigator.geolocation) {
        showNotification(
          'error',
          'Geolocation is not supported by this browser.'
        )
        return
      }

      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0
        })
      })

      const response = await API.post(
        '/attendance/mark',
        {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp
        },
        getConfig()
      )

      showNotification(
        'success',
        response.data.message || 'Attendance marked successfully.'
      )

      await fetchDashboard()
    } catch (err) {
      console.error('Attendance Error:', err)

      if (err.response) {
        showNotification(
          'error',
          err.response.data?.message || 'Attendance failed'
        )
      } else if (err.code === 1) {
        showNotification(
          'warning',
          'Please allow location permission in your browser.'
        )
      } else if (err.code === 2) {
        showNotification(
          'error',
          'Unable to detect your location. Please try again.'
        )
      } else if (err.code === 3) {
        showNotification(
          'warning',
          'Location request timed out. Please try again.'
        )
      } else {
        showNotification(
          'error',
          'Unable to mark attendance. Please try again.'
        )
      }
    } finally {
      setAttendanceLoading(false)
    }
  }

  // OUTPASS REQUEST
  const handleOutpassSubmit = async (e) => {
    e.preventDefault()

    if (
      new Date(outpassForm.expected_return_time) <=
      new Date(outpassForm.departure_time)
    ) {
      showNotification(
        'warning',
        'Return time must be after departure time.'
      )
      return
    }

    try {
      setOutpassSubmitting(true)

      const response = await API.post(
        '/outpass/request',
        outpassForm,
        getConfig()
      )

      showNotification(
        'success',
        response.data.message || 'Outpass request submitted successfully.'
      )

      setOutpassForm({
        reason: '',
        destination: '',
        departure_time: '',
        expected_return_time: ''
      })

      await fetchOutpasses()
    } catch (err) {
      showNotification(
        'error',
        err.response?.data?.message || 'Unable to submit outpass'
      )
    } finally {
      setOutpassSubmitting(false)
    }
  }

  // LEAVE REQUEST
  const handleLeaveSubmit = async (e) => {
    e.preventDefault()

    if (new Date(leaveForm.to_date) < new Date(leaveForm.from_date)) {
      showNotification(
        'warning',
        'To date must be after or equal to From date.'
      )
      return
    }

    try {
      setLeaveSubmitting(true)

      const response = await API.post(
        '/leave/request',
        leaveForm,
        getConfig()
      )

      showNotification(
        'success',
        response.data.message || 'Leave request submitted successfully.'
      )

      setLeaveForm({
        leave_type: 'HOME',
        reason: '',
        from_date: '',
        to_date: ''
      })

      await fetchLeaves()
    } catch (err) {
      showNotification(
        'error',
        err.response?.data?.message || 'Unable to submit leave request'
      )
    } finally {
      setLeaveSubmitting(false)
    }
  }

  if (loading) {
    return <Skeleton label="Loading Dashboard..." />
  }

  if (error) {
    return <div className="student-error">{error}</div>
  }

  if (!dashboard) {
    return <EmptyState message="Couldn’t load the dashboard. Check your connection and try again." onRetry={() => window.location.reload()} />
  }

  const {
    profile,
    today_attendance,
    recent_outpasses = [],
    recent_gate_movements = []
  } = dashboard

  const menuItems = [
    { name: 'Dashboard', icon: <ILayoutDashboard size={20} aria-hidden="true" /> },
    { name: 'My Profile', icon: <IUser size={20} aria-hidden="true" /> },
    { name: 'Attendance', icon: <ICalendarCheck size={20} aria-hidden="true" /> },
    { name: 'Outpasses', icon: <IClipboardList size={20} aria-hidden="true" /> },
    { name: 'Leave Requests', icon: <IFileText size={20} aria-hidden="true" /> },
    { name: 'Gate History', icon: <IDoorOpen size={20} aria-hidden="true" /> }
  ]

  const formatDate = (value) =>
    value ? new Date(value).toLocaleString() : '-'

  const formatDateOnly = (value) =>
    value ? new Date(value).toLocaleDateString() : '-'

  const renderStatus = (status) => (
    <span className={`outpass-status ${status?.toLowerCase() || ''}`}>
      {status || '-'}
    </span>
  )

  // DASHBOARD SECTION
  const renderDashboard = () => (
    <>
      <section className="student-welcome-banner">
        <div>
          <p>ADITHYA INSTITUTE OF TECHNOLOGY</p>
          <h2>Welcome to Your Hostel Portal</h2>
          <span>
            Manage your attendance and hostel activities in one place.
          </span>
        </div>
        <div className="student-welcome-icon"><IGraduationCap size={20} aria-hidden="true" /></div>
      </section>

      <section className="student-attendance-section">
        <div className="student-section-heading">
          <div>
            <h2>Today's Attendance</h2>
            <p>Your daily hostel attendance status</p>
          </div>
        </div>

        <div className="student-attendance-card">
          <div>
            <span className="student-attendance-label">
              ATTENDANCE STATUS
            </span>

            <h2 className={
              today_attendance?.status === 'PRESENT'
                ? 'attendance-present'
                : 'attendance-not-marked'
            }>
              {today_attendance?.status || 'Not Marked'}
            </h2>

            <p>
              {today_attendance?.marked_at
                ? `Marked at ${formatDate(today_attendance.marked_at)}`
                : 'Your attendance has not been recorded yet.'}
            </p>
          </div>

          {!today_attendance && (
            <button
              className="student-attendance-button"
              onClick={handleMarkAttendance}
              disabled={attendanceLoading}
            >
              {attendanceLoading
                ? 'Marking Attendance...'
                : 'Mark Attendance'}
            </button>
          )}

          {today_attendance?.status === 'PRESENT' && (
            <span className="attendance-success-badge">
              <ICheck size={20} aria-hidden="true" /> Attendance Completed
            </span>
          )}
        </div>
      </section>

      <section className="student-profile-section">
        <div className="student-section-heading">
          <div>
            <h2>My Profile</h2>
            <p>Your registered hostel details</p>
          </div>
        </div>

        <div className="student-profile-grid">
          <div className="student-profile-detail">
            <span>Student Name</span>
            <strong>{profile.name}</strong>
          </div>
          <div className="student-profile-detail">
            <span>Register Number</span>
            <strong>{profile.register_number}</strong>
          </div>
          <div className="student-profile-detail">
            <span>Department</span>
            <strong>{profile.department}</strong>
          </div>
          <div className="student-profile-detail">
            <span>Room Number</span>
            <strong>{profile.room_number}</strong>
          </div>
        </div>
      </section>

      <section className="student-records-grid">
        <div className="student-record-card">
          <div className="student-section-heading">
            <div>
              <h2>Recent Outpasses</h2>
              <p>Your recent outpass requests</p>
            </div>
          </div>

          {recent_outpasses.length === 0 ? (
            <EmptyState message="No outpass records found." />
          ) : recent_outpasses.map((item) => (
            <div className="student-record" key={item.id}>
              <div>
                <h4>{item.destination}</h4>
                <p>{item.reason}</p>
              </div>
              {renderStatus(item.status)}
            </div>
          ))}
        </div>

        <div className="student-record-card">
          <div className="student-section-heading">
            <div>
              <h2>Gate Movements</h2>
              <p>Your recent IN / OUT activity</p>
            </div>
          </div>

          {recent_gate_movements.length === 0 ? (
            <EmptyState message="No gate movements found." />
          ) : recent_gate_movements.map((item, index) => (
            <div className="student-record" key={item.id || index}>
              <div>
                <h4>
                  {item.movement_type === 'IN'
                    ? 'Entered Hostel'
                    : 'Exited Hostel'}
                </h4>
                <p>{formatDate(item.movement_time)}</p>
              </div>
              <span className={`movement-status ${item.movement_type?.toLowerCase()}`}>
                {item.movement_type}
              </span>
            </div>
          ))}
        </div>
      </section>
    </>
  )

  // PROFILE SECTION
  const renderProfile = () => (
    <section className="student-profile-section">
      <div className="student-section-heading">
        <div>
          <h2>My Profile</h2>
          <p>Your registered student information</p>
        </div>
      </div>

      <div className="student-profile-grid">
        <div className="student-profile-detail">
          <span>Student Name</span>
          <strong>{profile.name}</strong>
        </div>
        <div className="student-profile-detail">
          <span>Register Number</span>
          <strong>{profile.register_number}</strong>
        </div>
        <div className="student-profile-detail">
          <span>Department</span>
          <strong>{profile.department}</strong>
        </div>
        <div className="student-profile-detail">
          <span>Room Number</span>
          <strong>{profile.room_number}</strong>
        </div>
      </div>
    </section>
  )

  // ATTENDANCE SECTION
  const renderAttendance = () => (
    <>
      <section className="student-attendance-section">
        <div className="student-section-heading">
          <div>
            <h2>Today's Attendance</h2>
            <p>Your daily hostel attendance status</p>
          </div>
        </div>

        <div className="student-attendance-card">
          <div>
            <span className="student-attendance-label">ATTENDANCE STATUS</span>
            <h2 className={
              today_attendance?.status === 'PRESENT'
                ? 'attendance-present'
                : 'attendance-not-marked'
            }>
              {today_attendance?.status || 'Not Marked'}
            </h2>
            <p>
              {today_attendance?.marked_at
                ? `Marked at ${formatDate(today_attendance.marked_at)}`
                : 'Your attendance has not been recorded yet.'}
            </p>
          </div>

          {!today_attendance && (
            <button
              className="student-attendance-button"
              onClick={handleMarkAttendance}
              disabled={attendanceLoading}
            >
              {attendanceLoading ? 'Marking...' : 'Mark Attendance'}
            </button>
          )}
        </div>
      </section>

      <section className="student-record-card">
        <div className="student-section-heading">
          <div>
            <h2>Attendance History</h2>
            <p>Your previous hostel attendance records</p>
          </div>
          <button
            className="student-attendance-button"
            onClick={fetchAttendanceHistory}
            disabled={attendanceHistoryLoading}
          >
            {attendanceHistoryLoading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {attendanceHistoryLoading ? (
          <Skeleton label="Loading attendance..." />
        ) : attendanceHistory.length === 0 ? (
          <EmptyState message="No attendance records found." />
        ) : attendanceHistory.map((item, index) => (
          <div className="student-record" key={item.id || index}>
            <div>
              <h4>{formatDateOnly(item.attendance_date)}</h4>
              <p>Marked at: {formatDate(item.marked_at)}</p>
            </div>
            {renderStatus(item.status)}
          </div>
        ))}
      </section>
    </>
  )

  // OUTPASS SECTION
  const renderOutpasses = () => (
    <>
      <section className="student-record-card">
        <div className="student-section-heading">
          <div>
            <h2>Request New Outpass</h2>
            <p>Submit your hostel outpass request</p>
          </div>
        </div>

        <form onSubmit={handleOutpassSubmit}>
          <div className="student-profile-grid">
            <div className="student-profile-detail">
              <label>Reason</label>
              <input
                type="text"
                value={outpassForm.reason}
                onChange={(e) => setOutpassForm({
                  ...outpassForm,
                  reason: e.target.value
                })}
                placeholder="Enter reason"
                required
                style={fieldStyle}
              />
            </div>

            <div className="student-profile-detail">
              <label>Destination</label>
              <input
                type="text"
                value={outpassForm.destination}
                onChange={(e) => setOutpassForm({
                  ...outpassForm,
                  destination: e.target.value
                })}
                placeholder="Enter destination"
                required
                style={fieldStyle}
              />
            </div>

            <div className="student-profile-detail">
              <label>Departure Time</label>
              <input
                type="datetime-local"
                value={outpassForm.departure_time}
                onChange={(e) => setOutpassForm({
                  ...outpassForm,
                  departure_time: e.target.value
                })}
                required
                style={fieldStyle}
              />
            </div>

            <div className="student-profile-detail">
              <label>Expected Return Time</label>
              <input
                type="datetime-local"
                value={outpassForm.expected_return_time}
                onChange={(e) => setOutpassForm({
                  ...outpassForm,
                  expected_return_time: e.target.value
                })}
                required
                style={fieldStyle}
              />
            </div>
          </div>

          <button
            type="submit"
            className="student-attendance-button"
            disabled={outpassSubmitting}
            style={{ marginTop: 20 }}
          >
            {outpassSubmitting ? 'Submitting...' : 'Submit Outpass'}
          </button>
        </form>
      </section>

      <section className="student-record-card">
        <div className="student-section-heading">
          <div>
            <h2>My Outpass History</h2>
            <p>Track your request status and approved QR passes</p>
          </div>
          <button
            className="student-attendance-button"
            onClick={fetchOutpasses}
            disabled={outpassLoading}
          >
            {outpassLoading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {outpassLoading ? (
          <Skeleton label="Loading outpasses..." />
        ) : outpasses.length === 0 ? (
          <EmptyState message="No outpass records found." />
        ) : outpasses.map((item) => (
          <div
            className="student-record"
            key={item.id}
            style={{
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: '20px'
            }}
          >
            <div style={{ flex: '1', minWidth: '220px' }}>
              <h4>{item.destination}</h4>
              <p>Reason: {item.reason}</p>
              <p>Departure: {formatDate(item.departure_time)}</p>
              <p>Return: {formatDate(item.expected_return_time)}</p>
              {renderStatus(item.status)}

              {item.status === 'APPROVED' && !item.qr_token && (
                <p style={{ color: '#c0392b', marginTop: '10px' }}>
                  QR token is not available for this pass.
                </p>
              )}
            </div>

            {item.status === 'APPROVED' && item.qr_token && (
              <div style={qrCardStyle}>
                <h4 style={qrHeadingStyle}>Outpass QR Code</h4>

                <QRCodeSVG
                  value={JSON.stringify({
                    type: 'OUTPASS',
                    token: item.qr_token
                  })}
                  size={240}
                  level="H"
                  includeMargin
                />

                <p style={qrDescriptionStyle}>
                  Show this QR code to security
                </p>
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  )

  // LEAVE SECTION
  const renderLeaves = () => (
    <>
      <section className="student-record-card">
        <div className="student-section-heading">
          <div>
            <h2>New Leave Request</h2>
            <p>Apply for hostel leave</p>
          </div>
        </div>

        <form onSubmit={handleLeaveSubmit}>
          <div className="student-profile-grid">
            <div className="student-profile-detail">
              <label>Leave Type</label>
              <select
                value={leaveForm.leave_type}
                onChange={(e) => setLeaveForm({
                  ...leaveForm,
                  leave_type: e.target.value
                })}
                style={fieldStyle}
              >
                <option value="HOME">Home</option>
                <option value="MEDICAL">Medical</option>
                <option value="HOLIDAY">Holiday</option>
              </select>
            </div>

            <div className="student-profile-detail">
              <label>Reason</label>
              <input
                type="text"
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({
                  ...leaveForm,
                  reason: e.target.value
                })}
                placeholder="Enter leave reason"
                required
                style={fieldStyle}
              />
            </div>

            <div className="student-profile-detail">
              <label>From Date</label>
              <input
                type="date"
                value={leaveForm.from_date}
                onChange={(e) => setLeaveForm({
                  ...leaveForm,
                  from_date: e.target.value
                })}
                required
                style={fieldStyle}
              />
            </div>

            <div className="student-profile-detail">
              <label>To Date</label>
              <input
                type="date"
                value={leaveForm.to_date}
                onChange={(e) => setLeaveForm({
                  ...leaveForm,
                  to_date: e.target.value
                })}
                required
                style={fieldStyle}
              />
            </div>
          </div>

          <button
            type="submit"
            className="student-attendance-button"
            disabled={leaveSubmitting}
            style={{ marginTop: 20 }}
          >
            {leaveSubmitting ? 'Submitting...' : 'Submit Leave Request'}
          </button>
        </form>
      </section>

      <section className="student-record-card">
        <div className="student-section-heading">
          <div>
            <h2>My Leave History</h2>
            <p>Previous leave requests and approved QR passes</p>
          </div>
          <button
            className="student-attendance-button"
            onClick={fetchLeaves}
            disabled={leaveLoading}
          >
            {leaveLoading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {leaveLoading ? (
          <Skeleton label="Loading leave records..." />
        ) : leaves.length === 0 ? (
          <EmptyState message="No leave records found." />
        ) : leaves.map((item) => (
          <div
            className="student-record"
            key={item.id}
            style={{
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: '20px'
            }}
          >
            <div style={{ flex: '1', minWidth: '220px' }}>
              <h4>{item.leave_type}</h4>
              <p>Reason: {item.reason}</p>
              <p>From: {formatDateOnly(item.from_date)}</p>
              <p>To: {formatDateOnly(item.to_date)}</p>

              {renderStatus(item.status)}

              {item.status === 'APPROVED' && !item.qr_token && (
                <p style={{ color: '#c0392b', marginTop: '10px' }}>
                  QR token is not available for this leave.
                </p>
              )}
            </div>

            {item.status === 'APPROVED' && item.qr_token && (
              <div style={qrCardStyle}>
                <h4 style={qrHeadingStyle}>Leave QR Code</h4>

                <QRCodeSVG
                  value={JSON.stringify({
                    type: 'LEAVE',
                    token: item.qr_token
                  })}
                  size={240}
                  level="H"
                  includeMargin
                />

                <p style={qrDescriptionStyle}>
                  Show this QR code to security
                </p>
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  )

  // GATE HISTORY SECTION
  const renderGateHistory = () => (
    <section className="student-record-card">
      <div className="student-section-heading">
        <div>
          <h2>Gate Movement History</h2>
          <p>Your hostel entry and exit records</p>
        </div>
        <button
          className="student-attendance-button"
          onClick={fetchGateHistory}
          disabled={gateLoading}
        >
          {gateLoading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {gateLoading ? (
        <Skeleton label="Loading gate history..." />
      ) : gateHistory.length === 0 ? (
        <EmptyState message="No gate movements found." />
      ) : gateHistory.map((item) => (
        <div className="student-record" key={item.id}>
          <div>
            <h4>
              {item.movement_type === 'IN'
                ? 'Entered Hostel'
                : 'Exited Hostel'}
            </h4>
            <p>{formatDate(item.movement_time)}</p>
            <p>Outpass ID: {item.outpass_id || '-'}</p>
          </div>

          <span className={`movement-status ${item.movement_type?.toLowerCase()}`}>
            {item.movement_type}
          </span>
        </div>
      ))}
    </section>
  )

  // MAIN RETURN
  return (
    <div className="student-layout">

      {/* CUSTOM NOTIFICATION */}
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* MOBILE MENU BUTTON */}
      <button
        type="button"
        className="student-mobile-menu-button"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label="Toggle navigation menu"
        aria-expanded={menuOpen}
      >
        {menuOpen ? <IX size={20} aria-hidden="true" /> : <IMenu size={20} aria-hidden="true" />}
      </button>

      {/* MOBILE OVERLAY */}
      {menuOpen && (
        <div
          className="student-sidebar-overlay"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <nav className="hh-bottom-nav" aria-label="Quick navigation">
        <button type="button" aria-current={activeSection === 'Dashboard' ? 'page' : undefined} onClick={() => handleNavigation('Dashboard')}><ILayoutDashboard size={22} aria-hidden="true" />Home</button>
        <button type="button" aria-current={activeSection === 'Attendance' ? 'page' : undefined} onClick={() => handleNavigation('Attendance')}><ICalendarCheck size={22} aria-hidden="true" />Attendance</button>
        <button type="button" aria-current={activeSection === 'Outpasses' ? 'page' : undefined} onClick={() => handleNavigation('Outpasses')}><IClipboardList size={22} aria-hidden="true" />Outpass</button>
        <button type="button" aria-current={activeSection === 'Leave Requests' ? 'page' : undefined} onClick={() => handleNavigation('Leave Requests')}><IFileText size={22} aria-hidden="true" />Leave</button>
        <button type="button" aria-current={activeSection === 'Gate History' ? 'page' : undefined} onClick={() => handleNavigation('Gate History')}><IDoorOpen size={22} aria-hidden="true" />Gate</button>
      </nav>

      {/* SIDEBAR */}
      <aside className={`student-sidebar ${menuOpen ? 'mobile-open' : ''}`}>
        <SidebarToggle />
        <div className="student-brand">
          <div className="student-brand-icon">H</div>
          <div>
            <h2>Hostel<span>Hub</span></h2>
            <p>STUDENT PORTAL</p>
          </div>
        </div>

        <div className="student-menu">
          <p className="student-menu-heading">MAIN MENU</p>

          {menuItems.map((item) => (
            <button
              type="button"
              key={item.name}
              className={`student-menu-item ${
                activeSection === item.name ? 'active' : ''
              }`}
              onClick={() => handleNavigation(item.name)}
              style={{
                cursor: 'pointer',
                border: 'none',
                width: '100%',
                textAlign: 'left',
                background: activeSection === item.name
                  ? '#F28C28'
                  : 'transparent'
              }}
            >
              <span>{item.icon}</span>
              {item.name}
            </button>
          ))}
        </div>

        {/* STUDENT PROFILE + LOGOUT */}
        <div className="student-sidebar-footer">
          <div className="student-sidebar-user">
            <div className="student-user-avatar">
              {profile.name?.charAt(0)?.toUpperCase() || 'S'}
            </div>

            <div className="student-sidebar-user-details">
              <h4>{profile.name}</h4>
              <p>Student</p>
            </div>
          </div>

          <div className="student-sidebar-logout">
            <LogoutButton />
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="student-main">
        <header className="student-top-header">
          <div>
            <h1>{activeSection}</h1>
            <p>
              Welcome back, {profile.name}! Manage your hostel activities.
            </p>
          </div>

          <div className="student-header-profile">
            <div className="student-profile-avatar">
              {profile.name?.charAt(0)?.toUpperCase() || 'S'}
            </div>
            <div>
              <h4>{profile.name}</h4>
              <p>STUDENT</p>
            </div>
          </div>
        </header>

        {activeSection === 'Dashboard' && renderDashboard()}
        {activeSection === 'My Profile' && renderProfile()}
        {activeSection === 'Attendance' && renderAttendance()}
        {activeSection === 'Outpasses' && renderOutpasses()}
        {activeSection === 'Leave Requests' && renderLeaves()}
        {activeSection === 'Gate History' && renderGateHistory()}

        <footer className="student-dashboard-footer">
          Smart Hostel Management System · Adithya Institute of Technology
        </footer>
      </main>
    </div>
  )
}

// NOTIFICATION COLORS
const toastStyle = {
  success: {
    background: '#ECFDF3',
    border: '1px solid #A6F4C5',
    borderLeft: '5px solid #16A34A',
    color: '#166534'
  },

  error: {
    background: '#FEF2F2',
    border: '1px solid #FECACA',
    borderLeft: '5px solid #DC2626',
    color: '#991B1B'
  },

  warning: {
    background: '#FFFBEB',
    border: '1px solid #FDE68A',
    borderLeft: '5px solid #D97706',
    color: '#92400E'
  }
}

// NOTIFICATION CLOSE BUTTON
const toastCloseStyle = {
  border: 'none',
  background: 'transparent',
  color: 'inherit',
  fontSize: '22px',
  lineHeight: 1,
  cursor: 'pointer',
  padding: '2px 4px'
}

// FORM FIELD STYLE
const fieldStyle = {
  display: 'block',
  width: '100%',
  marginTop: '10px',
  padding: '11px',
  border: '1px solid #E5EAF0',
  borderRadius: '8px',
  fontSize: '13px',
  color: '#344256',
  background: '#FFFFFF',
  fontFamily: 'Segoe UI, Arial, sans-serif'
}

// QR CARD STYLE
const qrCardStyle = {
  background: '#FFFFFF',
  padding: '16px',
  border: '1px solid #E5EAF0',
  borderRadius: '12px',
  textAlign: 'center',
  minWidth: '190px'
}

const qrHeadingStyle = {
  marginBottom: '12px',
  color: '#142B4A'
}

const qrDescriptionStyle = {
  fontSize: '12px',
  color: '#64748B',
  marginTop: '10px'
}

export default StudentDashboard
