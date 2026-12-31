import EmptyState from '../components/EmptyState'
import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import { Building2 as IBuilding2, Check as ICheck, ClipboardList as IClipboardList, FileText as IFileText, Footprints as IFootprints, Users as IUsers, X as IX } from 'lucide-react'

import { useEffect, useRef, useState } from 'react'
import API from '../api/axios'
import './WardenDashboard.css'
import AttendanceReports from '../components/AttendanceReports'

function WardenDashboard() {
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

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const token = localStorage.getItem('token')

        const response = await API.get('/warden/dashboard', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        })

        setDashboard(response.data.dashboard)

      } catch (err) {
        console.error('Dashboard Error:', err)

        const errorMessage =
          err.response?.data?.message ||
          'Unable to load dashboard'

        setError(errorMessage)
        showNotification('error', errorMessage)

      } finally {
        setLoading(false)
      }
    }

    fetchDashboard()

    return () => {
      if (notificationTimer.current) {
        clearTimeout(notificationTimer.current)
      }
    }
  }, [])

  if (loading) {
    return <Skeleton label="Loading Dashboard..." />
  }

  if (error) {
    return (
      <>
        <Toast notification={notification} onClose={() => setNotification(null)} />

        <div className="dashboard-error">{error}</div>
      </>
    )
  }

  if (!dashboard) {
    return <EmptyState message="Couldn’t load the dashboard. Check your connection and try again." onRetry={() => window.location.reload()} />
  }

  const stats = [
    {
      title: 'Total Students',
      value: dashboard.total_students,
      icon: <IUsers size={20} aria-hidden="true" />,
      color: 'blue'
    },
    {
      title: 'Present Students',
      value: dashboard.present_count,
      icon: <ICheck size={20} aria-hidden="true" />,
      color: 'green'
    },
    {
      title: 'Absent Students',
      value: dashboard.absent_count,
      icon: <IX size={20} aria-hidden="true" />,
      color: 'red'
    },
    {
      title: 'Pending Outpasses',
      value: dashboard.pending_outpasses,
      icon: <IClipboardList size={20} aria-hidden="true" />,
      color: 'orange'
    }
  ]

  return (
    <>
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* WELCOME BANNER */}
      <section className="welcome-banner">
        <div>
          <p>ADITHYA INSTITUTE OF TECHNOLOGY</p>
          <h2>Hostel Administration</h2>

          <span>
            Monitor students and manage hostel activities.
          </span>
        </div>

        <div className="welcome-icon"><IBuilding2 size={20} aria-hidden="true" /></div>
      </section>

      {/* HOSTEL OVERVIEW */}
      <section className="management-section">
        <div className="section-heading">
          <div>
            <h2>Hostel Management</h2>
            <p>Quick summary of hostel activities</p>
          </div>
        </div>

        <div className="management-grid">
          <div className="management-card">
            <div className="management-icon purple"><IClipboardList size={20} aria-hidden="true" /></div>
            <div>
              <p>Approved Outpasses</p>
              <h2>{dashboard.approved_outpasses ?? 0}</h2>
            </div>
          </div>

          <div className="management-card">
            <div className="management-icon orange"><IFileText size={20} aria-hidden="true" /></div>
            <div>
              <p>Pending Leaves</p>
              <h2>{dashboard.pending_leaves ?? 0}</h2>
            </div>
          </div>

          <div className="management-card">
            <div className="management-icon teal"><IFootprints size={20} aria-hidden="true" /></div>
            <div>
              <p>Outside Students</p>
              <h2>{dashboard.students_outside ?? 0}</h2>
            </div>
          </div>
        </div>
      </section>

      <section className="stats-section">
        <div className="section-heading">
          <div>
            <h2>Hostel Overview</h2>
            <p>Today's student statistics</p>
          </div>
        </div>

        <div className="stats-grid">
          {stats.map((item) => (
            <div className="stat-card" key={item.title}>
              <div className={`stat-icon ${item.color}`}>
                {item.icon}
              </div>

              <div>
                <p>{item.title}</p>
                <h2>{item.value ?? 0}</h2>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* HOSTEL MANAGEMENT */}

      <AttendanceReports />
    </>
  )
}

export default WardenDashboard
