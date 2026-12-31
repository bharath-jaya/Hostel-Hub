import SidebarToggle from '../components/SidebarToggle'
import { CalendarCheck as ICalendarCheck, ClipboardList as IClipboardList, DoorOpen as IDoorOpen, FileText as IFileText, KeyRound as IKeyRound, LayoutDashboard as ILayoutDashboard, Menu as IMenu, Users as IUsers, X as IX } from 'lucide-react'

import { useState, useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import LogoutButton from '../components/LogoutButton'
import './WardenLayout.css'

function WardenLayout() {
  const user = JSON.parse(localStorage.getItem('user') || 'null')
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  const pageDetails = {
    '/warden-dashboard': [
      'Dashboard Overview',
      'Welcome back! Here is your hostel summary.'
    ],
    '/warden-students': [
      'Student Management',
      'View and manage hostel student records.'
    ],
    '/warden-attendance': [
      'Attendance Management',
      "Monitor today's student attendance."
    ],
    '/warden-outpasses': [
      'Outpass Management',
      'Review and manage student outpass requests.'
    ],
    '/warden-leaves': [
      'Leave Management',
      'Review and manage student leave requests.'
    ],
    '/warden-movements': [
      'Gate Movements',
      'Monitor student entry and exit activities.'
    ],
    '/warden-passwords': [
      'Password Management',
      'Reset student, warden, and security passwords securely.'
    ]
  }

  const [title, subtitle] =
    pageDetails[location.pathname] || pageDetails['/warden-dashboard']

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  const menuItems = [
    { path: '/warden-dashboard', label: 'Dashboard', icon: <ILayoutDashboard size={20} aria-hidden="true" /> },
    { path: '/warden-students', label: 'Students', icon: <IUsers size={20} aria-hidden="true" /> },
    { path: '/warden-attendance', label: 'Attendance', icon: <ICalendarCheck size={20} aria-hidden="true" /> },
    { path: '/warden-outpasses', label: 'Outpasses', icon: <IClipboardList size={20} aria-hidden="true" /> },
    { path: '/warden-leaves', label: 'Leaves', icon: <IFileText size={20} aria-hidden="true" /> },
    { path: '/warden-movements', label: 'Gate Movements', icon: <IDoorOpen size={20} aria-hidden="true" /> },
    { path: '/warden-passwords', label: 'Password Management', icon: <IKeyRound size={20} aria-hidden="true" /> }
  ]

  return (
    <div className="warden-layout">

      {/* MOBILE MENU BUTTON */}
      <button
        type="button"
        className="mobile-menu-button"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label="Toggle navigation menu"
        aria-expanded={menuOpen}
      >
        {menuOpen ? <IX size={20} aria-hidden="true" /> : <IMenu size={20} aria-hidden="true" />}
      </button>

      {/* MOBILE OVERLAY */}
      {menuOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setMenuOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`warden-sidebar ${menuOpen ? 'mobile-open' : ''}`}
      >

        <SidebarToggle />
        {/* BRAND */}
        <div className="sidebar-brand">
          <div className="brand-icon">H</div>

          <div>
            <h2>Hostel<span>Hub</span></h2>
            <p>MANAGEMENT SYSTEM</p>
          </div>
        </div>

        {/* NAVIGATION */}
        <nav className="sidebar-menu">
          <p className="menu-heading">MAIN MENU</p>

          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `sidebar-item ${isActive ? 'active' : ''}`
              }
            >
              <span className="menu-icon">{item.icon}</span>
              <span>{item.label}</span>
              <span className="active-dot"></span>
            </NavLink>
          ))}
        </nav>

        {/* USER + LOGOUT */}
        <div className="sidebar-footer">

          <div className="sidebar-user-info">
            <div className="user-avatar">
              {user?.username?.charAt(0)?.toUpperCase() || 'W'}
            </div>

            <div className="sidebar-user">
              <h4>{user?.username || 'Warden'}</h4>
              <p>Warden</p>
            </div>
          </div>

          <div className="sidebar-logout">
            <LogoutButton />
          </div>

        </div>

      </aside>

      {/* MAIN CONTENT */}
      <main className="warden-main">

        <header className="top-header">

          <div className="header-title">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>

          <div className="header-profile">
            <div className="profile-avatar">
              {user?.username?.charAt(0)?.toUpperCase() || 'W'}
            </div>

            <div>
              <h4>{user?.username || 'Warden'}</h4>
              <p>Warden</p>
            </div>
          </div>

        </header>

        <Outlet />

        <footer className="dashboard-footer">
          Smart Hostel Management System · Adithya Institute of Technology
        </footer>

      </main>

    </div>
  )
}

export default WardenLayout
