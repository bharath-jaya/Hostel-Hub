import { useLocation } from 'react-router-dom'
import './DemoAccess.css'

export default function DemoBadge() {
  const { pathname } = useLocation()
  if (pathname === '/' || pathname === '/login') return null
  let demo = false
  try {
    demo = JSON.parse(localStorage.getItem('user'))?.demo === true
  } catch {
    demo = false
  }
  return demo ? <div className="demo-badge">DEMO ACCOUNT</div> : null
}
