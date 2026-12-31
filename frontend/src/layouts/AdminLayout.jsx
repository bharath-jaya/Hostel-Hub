import SidebarToggle from '../components/SidebarToggle'
import { ChartColumn as IChartColumn, LayoutDashboard as ILayoutDashboard, Menu as IMenu, ShieldCheck as IShieldCheck, UserCog as IUserCog, Users as IUsers, X as IX } from 'lucide-react'
import { useState, useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import LogoutButton from '../components/LogoutButton'
import './AdminLayout.css'

function AdminLayout() {
  const user = JSON.parse(localStorage.getItem('user') || 'null')
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  const pageDetails = {
    '/admin-dashboard': [
      'Admin Dashboard',
      'System-wide overview of students, staff, attendance, and gate activity.'
    ],
    '/admin-students': [
      'Student Management',
      'Add, edit, search, filter, deactivate, and reactivate student accounts.'
    ],
    '/admin-wardens': [
      'Warden Management',
      'Create, edit, reset passwords, and manage warden staff accounts.'
    ],
    '/admin-security': [
      'Security Management',
      'Create, edit, reset passwords, and manage security staff accounts.'
    ],
    '/admin-reports': [
      'Hostel Reports',
      'View overall summaries, filter records by date, and export CSV reports.'
    ]
  }

  const [title, subtitle] =
    pageDetails[location.pathname] || pageDetails['/admin-dashboard']

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  const menuItems = [
    { path: '/admin-dashboard', label: 'Dashboard', icon: <ILayoutDashboard size={20} aria-hidden="true" /> },
    { path: '/admin-students', label: 'Students', icon: <IUsers size={20} aria-hidden="true" /> },
    { path: '/admin-wardens', label: 'Wardens', icon: <IUserCog size={20} aria-hidden="true" /> },
    { path: '/admin-security', label: 'Security', icon: <IShieldCheck size={20} aria-hidden="true" /> },
    { path: '/admin-reports', label: 'Reports', icon: <IChartColumn size={20} aria-hidden="true" /> }
  ]

  return (
    <div className="admin-layout">

      {/* MOBILE MENU BUTTON */}
      <button
        type="button"
        className="admin-mobile-menu-button"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label="Toggle navigation menu"
        aria-expanded={menuOpen}
      >
        {menuOpen ? <IX size={20} aria-hidden="true" /> : <IMenu size={20} aria-hidden="true" />}
      </button>

      {/* MOBILE OVERLAY */}
      {menuOpen && (
        <div
          className="admin-sidebar-overlay"
          onClick={() => setMenuOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`admin-sidebar ${menuOpen ? 'mobile-open' : ''}`}
      >

        <SidebarToggle />
        {/* BRAND */}
        <div className="admin-sidebar-brand">
          <div className="admin-brand-icon">H</div>

          <div>
            <h2>Hostel<span>Hub</span></h2>
            <p>ADMIN PANEL</p>
          </div>
        </div>

        {/* NAVIGATION */}
        <nav className="admin-sidebar-menu">
          <p className="admin-menu-heading">MAIN MENU</p>

          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `admin-sidebar-item ${isActive ? 'active' : ''}`
              }
            >
              <span className="admin-menu-icon">{item.icon}</span>
              <span>{item.label}</span>
              <span className="admin-active-dot"></span>
            </NavLink>
          ))}
        </nav>

        {/* USER + LOGOUT */}
        <div className="admin-sidebar-footer">

          <div className="admin-sidebar-user-info">
            <div className="admin-user-avatar">
              {user?.username?.charAt(0)?.toUpperCase() || 'A'}
            </div>

            <div className="admin-sidebar-user">
              <h4>{user?.username || 'Admin'}</h4>
              <p>Administrator</p>
            </div>
          </div>

          <div className="admin-sidebar-logout">
            <LogoutButton />
          </div>

        </div>

      </aside>

      {/* MAIN CONTENT */}
      <main className="admin-main">

        <header className="admin-top-header">

          <div className="admin-header-title">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>

          <div className="admin-header-profile">
            <div className="admin-profile-avatar">
              {user?.username?.charAt(0)?.toUpperCase() || 'A'}
            </div>

            <div>
              <h4>{user?.username || 'Admin'}</h4>
              <p>Administrator</p>
            </div>
          </div>

        </header>

        <Outlet />

        <footer className="admin-dashboard-footer">
          Smart Hostel Management System · Adithya Institute of Technology
        </footer>

      </main>

    </div>
  )
}

export default AdminLayout
