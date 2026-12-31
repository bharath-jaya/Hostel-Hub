import { useEffect, useState } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'

export default function SidebarToggle() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('hh-collapsed') === '1')
  useEffect(() => {
    document.body.classList.toggle('hh-collapsed', collapsed)
    localStorage.setItem('hh-collapsed', collapsed ? '1' : '0')
  }, [collapsed])
  return (
    <button type="button" className="hh-collapse" onClick={() => setCollapsed(!collapsed)}
      aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
      {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
    </button>
  )
}
