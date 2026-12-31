import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import { Ban as IBan, Building2 as IBuilding2, Check as ICheck, ClipboardList as IClipboardList, FileText as IFileText, Footprints as IFootprints, ShieldCheck as IShieldCheck, UserCog as IUserCog, Users as IUsers } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import API from '../api/axios'
import './Admin.css'

function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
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

  const fetchDashboard = async (manual = false) => {
    try {
      setLoading(true)
      setError('')
      const token = localStorage.getItem('token')

      const response = await API.get('/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` }
      })

      setDashboard(response.data?.dashboard || null)

      if (manual) {
        showNotification('success', 'Dashboard refreshed successfully')
      }
    } catch (err) {
      console.error('Admin Dashboard Error:', err)
      const msg =
        err.response?.data?.message || 'Unable to load admin dashboard'
      setError(msg)
      showNotification('error', msg)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDashboard()
    return () => {
      if (notificationTimer.current) {
        clearTimeout(notificationTimer.current)
      }
    }
  }, [])

  const formatDateTime = (value) => {
    if (!value) return 'N/A'
    return new Date(value).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    })
  }

  if (loading && !dashboard) {
    return <Skeleton label="Loading Admin Dashboard..." />
  }

  return (
    <div className="admin-page">
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* WELCOME BANNER */}
      <section className="admin-welcome-banner">
        <div>
          <p>ADITHYA INSTITUTE OF TECHNOLOGY</p>
          <h2>HostelHub Administration</h2>
          <span>
            Monitor students, wardens, security staff, attendance, and gate activity in real time.
          </span>
        </div>
        <div className="admin-welcome-icon"><IBuilding2 size={20} aria-hidden="true" /></div>
      </section>

      {error && (
        <div className="admin-error-box">{error}</div>
      )}

      {dashboard && (
        <>
          {/* PEOPLE OVERVIEW */}
          <section>
            <div className="admin-section-heading">
              <div>
                <h2>Hostel Accounts Overview</h2>
                <p>Live student and staff counts from PostgreSQL</p>
              </div>
              <button
                type="button"
                className="admin-btn-orange"
                onClick={() => fetchDashboard(true)}
                disabled={loading}
              >
                {loading ? 'Refreshing...' : '↻ Refresh'}
              </button>
            </div>

            <div className="admin-stats-grid">
              <div className="admin-stat-card">
                <div className="admin-stat-icon green"><IUsers size={20} aria-hidden="true" /></div>
                <div>
                  <p>Active Students</p>
                  <h2>{dashboard.total_active_students ?? 0}</h2>
                  <small>Total: {dashboard.total_students ?? 0}</small>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-icon red"><IBan size={20} aria-hidden="true" /></div>
                <div>
                  <p>Inactive Students</p>
                  <h2>{dashboard.total_inactive_students ?? 0}</h2>
                  <small>Deactivated / Vacated</small>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-icon navy"><IUserCog size={20} aria-hidden="true" /></div>
                <div>
                  <p>Total Wardens</p>
                  <h2>{dashboard.total_wardens ?? 0}</h2>
                  <small>
                    {dashboard.active_wardens ?? 0} Active · {dashboard.inactive_wardens ?? 0} Inactive
                  </small>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-icon blue"><IShieldCheck size={20} aria-hidden="true" /></div>
                <div>
                  <p>Total Security Staff</p>
                  <h2>{dashboard.total_security ?? 0}</h2>
                  <small>
                    {dashboard.active_security ?? 0} Active · {dashboard.inactive_security ?? 0} Inactive
                  </small>
                </div>
              </div>
            </div>
          </section>

          {/* DAILY OPERATIONS */}
          <section>
            <div className="admin-section-heading">
              <div>
                <h2>Today's Operations</h2>
                <p>Attendance, pending approvals, and hostel gate status</p>
              </div>
            </div>

            <div className="admin-stats-grid">
              <div className="admin-stat-card">
                <div className="admin-stat-icon green"><ICheck size={20} aria-hidden="true" /></div>
                <div>
                  <p>Today's Attendance</p>
                  <h2>{dashboard.today_present ?? 0}</h2>
                  <small>
                    Present · {dashboard.today_absent ?? 0} Absent
                  </small>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-icon orange"><IClipboardList size={20} aria-hidden="true" /></div>
                <div>
                  <p>Pending Outpasses</p>
                  <h2>{dashboard.pending_outpasses ?? 0}</h2>
                  <small>Awaiting warden review</small>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-icon orange"><IFileText size={20} aria-hidden="true" /></div>
                <div>
                  <p>Pending Leaves</p>
                  <h2>{dashboard.pending_leaves ?? 0}</h2>
                  <small>Awaiting warden review</small>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-icon teal"><IFootprints size={20} aria-hidden="true" /></div>
                <div>
                  <p>Students Outside</p>
                  <h2>{dashboard.students_outside ?? 0}</h2>
                  <small>Latest gate log: OUT</small>
                </div>
              </div>
            </div>
          </section>

          {/* RECENT GATE MOVEMENTS */}
          <section className="admin-table-card">
            <div className="admin-toolbar">
              <h3>Recent Gate Movements</h3>
            </div>

            {!dashboard.recent_movements || dashboard.recent_movements.length === 0 ? (
              <div className="admin-empty">No recent gate movements found.</div>
            ) : (
              <div className="admin-table-wrapper">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Register No</th>
                      <th>Room</th>
                      <th>Movement</th>
                      <th>Pass Type</th>
                      <th>Recorded By</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.recent_movements.map((item) => (
                      <tr key={item.id}>
                        <td className="admin-cell-strong">{item.name || '-'}</td>
                        <td>{item.register_number || '-'}</td>
                        <td>{item.room_number || 'N/A'}</td>
                        <td>
                          <span
                            className={`admin-badge ${
                              item.movement_type === 'IN' ? 'success' : 'danger'
                            }`}
                          >
                            {item.movement_type}
                          </span>
                        </td>
                        <td>
                          <span className="admin-badge navy">
                            {item.pass_type || 'MANUAL'}
                          </span>
                        </td>
                        <td>{item.recorded_by_name || '-'}</td>
                        <td>{formatDateTime(item.movement_time)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default AdminDashboard
