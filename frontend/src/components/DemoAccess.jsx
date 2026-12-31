import { useEffect, useState } from 'react'
import { Copy, Check } from 'lucide-react'
import API from '../api/axios'
import './DemoAccess.css'

export default function DemoAccess({ busy, onLogin }) {
  const [demo, setDemo] = useState(null)
  const [copied, setCopied] = useState('')
  const [off, setOff] = useState('')

  useEffect(() => {
    API.get('/auth/demo')
      .then((res) => res.data.enabled
        ? setDemo(res.data)
        : setOff('The demo is not switched on for this server.'))
      .catch(() => setOff('The demo is unavailable because the server cannot be reached.'))
  }, [])

  if (!demo) return off ? <p className="demo-off">{off}</p> : null

  const copy = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(key)
    } catch {
      setCopied('')
    }
  }

  return (
    <section className="demo-access">
      <h2>Explore HostelHub Demo</h2>
      <p>Sample data only. No sign-up needed.</p>
      {[['student', 'Student'], ['warden', 'Warden']].map(([key, label]) => (
        <div className="demo-card" key={key}>
          <strong>{label} Demo</strong>
          {['email', 'password'].map((field) => (
            <div className="demo-row" key={field}>
              <code>{demo[key][field]}</code>
              <button type="button" onClick={() => copy(key + field, demo[key][field])} aria-label={`Copy ${label} ${field}`}>
                {copied === key + field ? <Check size={16} /> : <Copy size={16} />}
              </button>
            </div>
          ))}
          <button type="button" className="demo-login" disabled={busy}
            onClick={() => onLogin({ email: demo[key].email, password: demo[key].password })}>
            Login as {label}
          </button>
        </div>
      ))}
    </section>
  )
}
