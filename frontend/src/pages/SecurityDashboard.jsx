import SidebarToggle from '../components/SidebarToggle'
import EmptyState from '../components/EmptyState'
import Skeleton from '../components/Skeleton'
import Toast from '../components/Toast'
import { Camera as ICamera } from 'lucide-react'
import { Check as ICheck, ClipboardList as IClipboardList, DoorOpen as IDoorOpen, Footprints as IFootprints, LayoutDashboard as ILayoutDashboard, Menu as IMenu, Users as IUsers, X as IX } from 'lucide-react'

import { useEffect, useRef, useState } from 'react'
import API from '../api/axios'
import LogoutButton from '../components/LogoutButton'
import GateManagement from './GateManagement'
import StudentRecords from './StudentRecords'
import MovementHistory from './MovementHistory'
import './SecurityDashboard.css'

function SecurityDashboard() {
  const user = JSON.parse(localStorage.getItem('user') || 'null')

  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notification, setNotification] = useState(null)
  const [activeSection, setActiveSection] = useState('dashboard')
  const [menuOpen, setMenuOpen] = useState(false)
  const [autoScan, setAutoScan] = useState(false)

  const notificationTimer = useRef(null)

  // CUSTOM ERROR NOTIFICATION
  const showNotification = (message) => {
    if (notificationTimer.current) {
      clearTimeout(notificationTimer.current)
    }

    setNotification({
      type: 'error',
      message
    })

    notificationTimer.current = setTimeout(() => {
      setNotification(null)
    }, 3500)
  }

  // CLEAR NOTIFICATION TIMER
  useEffect(() => {
    return () => {
      if (notificationTimer.current) {
        clearTimeout(notificationTimer.current)
      }
    }
  }, [])

  // FETCH DASHBOARD DATA
  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const token = localStorage.getItem('token')

        const response = await API.get('/security/dashboard', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        })

        setDashboard(response.data.dashboard)
      } catch (error) {
        console.error('Security Dashboard Error:', error)

        const errorMessage =
          error.response?.data?.message ||
          'Unable to load security dashboard'

        setError(errorMessage)
        showNotification(errorMessage)
      } finally {
        setLoading(false)
      }
    }

    fetchDashboard()
  }, [])

  // CLOSE MOBILE MENU
  const handleMenuClick = (section) => {
    setActiveSection(section)
    setMenuOpen(false)
  }

  // CUSTOM NOTIFICATION UI
  const notificationUI = <Toast notification={notification} onClose={() => setNotification(null)} />

  if (loading) {
    return (
      <>
        {notificationUI}
        <Skeleton label="Loading Dashboard..." />
      </>
    )
  }

  if (error) {
    return (
      <>
        {notificationUI}
        <div className="dashboard-error">{error}</div>
      </>
    )
  }

  if (!dashboard) {
    return (
      <>
        {notificationUI}
        <EmptyState message="Couldn’t load the dashboard. Check your connection and try again." onRetry={() => window.location.reload()} />
      </>
    )
  }

  const stats = [
    {
      title: 'Total Students',
      value: dashboard.total_students ?? 0,
      icon: <IUsers size={20} aria-hidden="true" />,
      color: 'blue'
    },
    {
      title: 'Students Inside',
      value: dashboard.inside_students ?? 0,
      icon: <ICheck size={20} aria-hidden="true" />,
      color: 'green'
    },
    {
      title: 'Students Outside',
      value: dashboard.outside_students ?? 0,
      icon: <IFootprints size={20} aria-hidden="true" />,
      color: 'orange'
    },
    {
      title: "Today's IN",
      value: dashboard.today_in ?? 0,
      icon: '↙',
      color: 'purple'
    },
    {
      title: "Today's OUT",
      value: dashboard.today_out ?? 0,
      icon: '↗',
      color: 'red'
    }
  ]

  const movements = dashboard.recent_movements || []
  if (activeSection !== 'gate' && autoScan) setAutoScan(false)


  const menuItems = [
    { id: 'dashboard', icon: <ILayoutDashboard size={20} aria-hidden="true" />, label: 'Dashboard' },
    { id: 'gate', icon: <IDoorOpen size={20} aria-hidden="true" />, label: 'Gate Movements' },
    { id: 'students', icon: <IUsers size={20} aria-hidden="true" />, label: 'Student Records' },
    { id: 'history', icon: <IClipboardList size={20} aria-hidden="true" />, label: 'Movement History' }
  ]

  const pageTitles = {
    dashboard: 'Dashboard Overview',
    gate: 'Gate Management',
    students: 'Student Records',
    history: 'Movement History'
  }

  return (
    <div className="warden-layout security-layout">

      {notificationUI}

      {/* MOBILE HAMBURGER BUTTON */}
      <button
        type="button"
        className="security-mobile-menu-button"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label="Toggle security navigation"
        aria-expanded={menuOpen}
      >
        {menuOpen ? <IX size={20} aria-hidden="true" /> : <IMenu size={20} aria-hidden="true" />}
      </button>

      {/* MOBILE OVERLAY */}
      {menuOpen && (
        <div
          className="security-sidebar-overlay"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <nav className="hh-bottom-nav" aria-label="Quick navigation">
        <button type="button" aria-current={activeSection === 'dashboard' ? 'page' : undefined} onClick={() => handleMenuClick('dashboard')}><ILayoutDashboard size={22} aria-hidden="true" />Home</button>
        <button type="button" aria-current={activeSection === 'gate' ? 'page' : undefined} onClick={() => handleMenuClick('gate')}><IDoorOpen size={22} aria-hidden="true" />Gate</button>
        <button type="button" aria-current={activeSection === 'students' ? 'page' : undefined} onClick={() => handleMenuClick('students')}><IUsers size={22} aria-hidden="true" />Students</button>
        <button type="button" aria-current={activeSection === 'history' ? 'page' : undefined} onClick={() => handleMenuClick('history')}><IClipboardList size={22} aria-hidden="true" />History</button>
      </nav>

      {/* SIDEBAR */}
      <aside
        className={`warden-sidebar security-sidebar ${
          menuOpen ? 'mobile-open' : ''
        }`}
      >

        <SidebarToggle />
        {/* BRAND */}
        <div className="sidebar-brand">
          <div className="brand-icon">H</div>

          <div>
            <h2>Hostel<span>Hub</span></h2>
            <p>SECURITY PORTAL</p>
          </div>
        </div>

        {/* NAVIGATION */}
        <nav className="sidebar-menu">

          <p className="menu-heading">MAIN MENU</p>

          {menuItems.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`sidebar-item ${
                activeSection === item.id ? 'active' : ''
              }`}
              onClick={() => handleMenuClick(item.id)}
            >
              <span className="menu-icon">{item.icon}</span>
              <span>{item.label}</span>
              <span className="active-dot"></span>
            </button>
          ))}

        </nav>

        {/* SIDEBAR FOOTER */}
        <div className="sidebar-footer">

          <div className="sidebar-user-info">

            <div className="user-avatar">
              {user?.username?.charAt(0)?.toUpperCase() || 'S'}
            </div>

            <div className="sidebar-user">
              <h4>{user?.username || 'Security'}</h4>
              <p>Security Staff</p>
            </div>

          </div>

          <div className="sidebar-logout">
            <LogoutButton />
          </div>

        </div>

      </aside>

      {/* MAIN CONTENT */}
      <main className="warden-main security-main">

        {/* HEADER */}
        <header className="top-header">

          <div className="header-title">
            <h1>{pageTitles[activeSection]}</h1>

            <p>
              Welcome back, {user?.username || 'Security'}!
              Monitor hostel gate activities.
            </p>
          </div>

          <div className="header-profile">

            <div className="profile-avatar">
              {user?.username?.charAt(0)?.toUpperCase() || 'S'}
            </div>

            <div>
              <h4>{user?.username || 'Security'}</h4>
              <p>Security Staff</p>
            </div>

            <LogoutButton />

          </div>

        </header>

        {/* DASHBOARD CONTENT */}
        {activeSection === 'dashboard' && (
          <>

            <section className="welcome-banner">

              <div>
                <p>ADITHYA INSTITUTE OF TECHNOLOGY</p>
                <h2>Hostel Gate Management</h2>

                <span>
                  Monitor student entry and exit activities in real time.
                </span>
              </div>

              <div className="welcome-icon"><IDoorOpen size={20} aria-hidden="true" /></div>

            </section>

            <button type="button" className="hh-scan" onClick={() => { setAutoScan(true); setActiveSection('gate') }}>
              <ICamera size={24} aria-hidden="true" />Scan QR code
            </button>

            {/* STATISTICS */}
            <section className="stats-section">

              <div className="section-heading">
                <div>
                  <h2>Gate Overview</h2>
                  <p>Today's student movement statistics</p>
                </div>
              </div>

              <div className="stats-grid security-stats-grid">

                {stats.map((item) => (
                  <div className="stat-card" key={item.title}>

                    <div className={`stat-icon ${item.color}`}>
                      {item.icon}
                    </div>

                    <div>
                      <p>{item.title}</p>
                      <h2>{item.value}</h2>
                    </div>

                  </div>
                ))}

              </div>

            </section>

            {/* RECENT MOVEMENTS */}
            <section className="management-section">

              <div className="section-heading">
                <div>
                  <h2>Recent Gate Movements</h2>
                  <p>Latest student IN / OUT records</p>
                </div>
              </div>

              <div className="security-movement-list">

                {movements.length === 0 ? (
                  <div className="management-card">
                    <EmptyState message="No gate movements recorded yet." />
                  </div>
                ) : (
                  movements.map((movement, index) => (
                    <div
                      className="management-card security-movement-card"
                      key={movement.id || index}
                    >

                      <div className="management-icon teal">
                        <IFootprints size={20} aria-hidden="true" />
                      </div>

                      <div className="security-movement-details">

                        <h4>
                          {movement.student_name ||
                            movement.name ||
                            `Student ${movement.student_id || ''}`}
                        </h4>

                        <p>
                          {movement.register_number || 'Student'}
                        </p>

                        <p>
                          {movement.movement_time
                            ? new Date(
                                movement.movement_time
                              ).toLocaleString()
                            : 'Time unavailable'}
                        </p>

                      </div>

                      <span
                        className={`security-movement-status ${
                          movement.movement_type?.toLowerCase()
                        }`}
                      >
                        {movement.movement_type}
                      </span>

                    </div>
                  ))
                )}

              </div>

            </section>

            <footer className="dashboard-footer">
              Smart Hostel Management System · Adithya Institute of Technology
            </footer>

          </>
        )}

        {/* GATE MANAGEMENT */}
        {activeSection === 'gate' && (
          <GateManagement autoScan={autoScan} />
        )}

        {/* STUDENT RECORDS */}
        {activeSection === 'students' && (
          <StudentRecords />
        )}

        {/* MOVEMENT HISTORY */}
        {activeSection === 'history' && (
          <MovementHistory />
        )}

      </main>

    </div>
  )
}

export default SecurityDashboard
