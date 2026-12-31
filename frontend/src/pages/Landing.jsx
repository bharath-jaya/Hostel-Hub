import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Menu, X, ArrowRight, ArrowDown, GraduationCap, UserCog, ShieldCheck, Settings, ClipboardList, QrCode, DoorOpen, MapPin, FileText, LayoutDashboard } from 'lucide-react'
import './Landing.css'

const NAV = [['solution', 'Why HostelHub'], ['features', 'Features'], ['how', 'How it works'], ['dashboards', 'Dashboards'], ['about', 'About']]

const PROBLEMS = [
  [MapPin, 'Manual attendance registers', 'GPS-based attendance'],
  [FileText, 'Paper-based leave requests', 'Digital leave management'],
  [QrCode, 'Manual gate registers', 'QR-based gate verification'],
  [LayoutDashboard, 'Scattered student information', 'Centralized dashboards']
]

const ROLES = [
  ['student', 'Student', GraduationCap, 'Handles daily hostel tasks from one portal.', ['Mark attendance with GPS', 'View attendance history', 'Request outpasses and leave', 'Show a QR pass at the gate', 'View gate history and profile']],
  ['warden', 'Warden', UserCog, 'Oversees students and decides on requests.', ['Manage student records and passwords', 'Monitor attendance and reports', 'Approve or reject outpasses', 'Approve or reject leave', 'Monitor gate movements']],
  ['security', 'Security', ShieldCheck, 'Controls who leaves and returns.', ['Scan QR codes', 'Verify outpasses and leave', 'Record student exit and entry', 'Look up student records', 'Review movement history']],
  ['admin', 'Admin', Settings, 'Manages accounts and hostel-wide reporting.', ['Add, edit and deactivate students', 'Manage warden and security accounts', 'View a system-wide overview', 'View and export reports as CSV']]
]

const STEPS = [
  [GraduationCap, 'Student', 'Marks attendance, or sends a leave or outpass request.'],
  [ClipboardList, 'Request', 'Leave and outpass requests wait for a decision.'],
  [UserCog, 'Warden approval', 'The warden approves or rejects the request.'],
  [QrCode, 'QR verification', 'Security scans the approved pass at the gate.'],
  [DoorOpen, 'Gate record', 'The exit or entry is saved to movement history.']
]

const Shot = ({ role, name }) => (
  <img src={`/screenshots/${role}.jpg`} alt={`HostelHub ${name} dashboard with sample data`} width="1280" height="800" />
)

export default function Landing() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState(0)
  const [key, name, , summary] = ROLES[tab]

  const go = (id) => {
    setOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }
  const links = NAV.map(([id, label]) => <button type="button" key={id} onClick={() => go(id)}>{label}</button>)
  const logo = (
    <button type="button" className="lp-logo" onClick={() => go('home')}><b><Building2 size={20} /></b>Hostel<em>Hub</em></button>
  )

  return (
    <div className="lp">
      <header className="lp-header">
        <div className="lp-wrap lp-nav">
          {logo}
          <nav className={open ? 'open' : ''} aria-label="Main">{links}</nav>
          <Link to="/login" className="lp-btn primary">Login</Link>
          <button type="button" className="lp-menu" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>{open ? <X /> : <Menu />}</button>
        </div>
      </header>

      <main>
        <section id="home" className="lp-hero">
          <div className="lp-wrap lp-hero-grid">
            <div>
              <h1>HostelHub – Smart Hostel Management System</h1>
              <p className="lp-tagline">One Platform. Smarter Hostel Operations.</p>
              <p>A centralized hostel management platform that simplifies student attendance, leave requests, outpass approvals and QR-based gate management through dedicated dashboards for students, wardens, security personnel and administrators.</p>
              <div className="lp-actions">
                <Link to="/login" className="lp-btn primary">Try Live Demo</Link>
                <button type="button" className="lp-btn" onClick={() => go('features')}>Explore Features</button>
                <button type="button" className="lp-btn" onClick={() => go('dashboards')}>View Dashboards</button>
              </div>
            </div>
            <div className="lp-frame"><Shot role="warden" name="Warden" /></div>
          </div>
        </section>

        <section id="solution" className="lp-section">
          <div className="lp-wrap">
            <h2>From registers and paper to one system</h2>
            <div className="lp-grid four">
              {PROBLEMS.map(([Icon, before, after]) => (
                <article key={after} className="lp-card">
                  <span className="lp-icon"><Icon size={22} /></span>
                  <p><s>{before}</s></p>
                  <h3>{after}</h3>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="lp-section tint">
          <div className="lp-wrap">
            <h2>Four dashboards, one for each role</h2>
            <div className="lp-grid four">
              {ROLES.map(([id, title, Icon, text, items]) => (
                <article key={id} className="lp-card">
                  <span className="lp-icon"><Icon size={22} /></span>
                  <h3>{title} Dashboard</h3>
                  <p>{text}</p>
                  <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="lp-section">
          <div className="lp-wrap">
            <h2>How HostelHub works</h2>
            <p>Attendance is recorded directly. Leave and outpass requests go through approval and the gate.</p>
            <ol className="lp-flow">
              {STEPS.map(([Icon, title, text], i) => (
                <li key={title} className="lp-card">
                  <span className="lp-icon"><Icon size={22} /></span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  {i < STEPS.length - 1 && <span className="lp-arrow" aria-hidden="true"><ArrowRight className="x" size={18} /><ArrowDown className="y" size={18} /></span>}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="dashboards" className="lp-section tint">
          <div className="lp-wrap lp-gallery">
            <h2>The actual application</h2>
            <div className="lp-tabs">
              {ROLES.map(([id, title], i) => <button type="button" aria-pressed={i === tab} key={id} onClick={() => setTab(i)}>{title}</button>)}
            </div>
            <p>{summary} Screenshot uses sample data.</p>
            <a className="lp-frame" href={`/screenshots/${key}.jpg`} target="_blank" rel="noreferrer"><Shot role={key} name={name} /></a>
            <p className="lp-hint">Select the screenshot to open it full size.</p>
          </div>
        </section>

        <section id="about" className="lp-section">
          <div className="lp-wrap lp-narrow">
            <h2>About HostelHub</h2>
            <p>HostelHub is a smart hostel management platform designed to simplify everyday hostel operations. It connects students, wardens, security personnel and administrators through a centralized system, making attendance monitoring, leave management and gate operations more organized and efficient.</p>
          </div>
        </section>

        <section className="lp-section lp-cta">
          <div className="lp-wrap">
            <div className="lp-glass">
              <h2>Experience HostelHub in Action</h2>
              <p>Explore how HostelHub simplifies everyday hostel operations through its dedicated dashboards.</p>
              <Link to="/login" className="lp-btn primary">Try the Live Demo <ArrowRight size={18} /></Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap">
          {logo}
          <p>Hostel attendance, approvals and gate records in one place.</p>
          <nav aria-label="Footer">{links}<Link to="/login">Login</Link></nav>
          <small>© {new Date().getFullYear()} HostelHub</small>
        </div>
      </footer>
    </div>
  )
}
