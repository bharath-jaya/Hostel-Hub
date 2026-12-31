import { useEffect, useState } from 'react'
import { ExternalLink, Download, RefreshCw } from 'lucide-react'
import API from '../api/axios'
import Toast from './Toast'
import './AttendanceReports.css'

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })

export default function AttendanceReports() {
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState('')
  const [notification, setNotification] = useState(null)

  const load = () => API.get('/reports/attendance/status', auth())
    .then((res) => setStatus(res.data))
    .catch(() => setStatus({ error: true }))

  useEffect(() => { load() }, [])

  const download = async () => {
    setBusy('download')
    try {
      const res = await API.get('/reports/attendance/export', { ...auth(), responseType: 'blob' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(res.data)
      link.download = 'hostelhub-attendance.csv'
      link.click()
      URL.revokeObjectURL(link.href)
    } catch {
      setNotification({ type: 'error', message: 'Attendance could not be downloaded.' })
    }
    setBusy('')
  }

  const retry = async () => {
    setBusy('retry')
    try {
      const res = await API.post('/reports/attendance/retry', {}, auth())
      setNotification({ type: 'success', message: res.data.message })
    } catch (err) {
      setNotification({ type: 'error', message: err.response?.data?.message || 'Sync failed.' })
    }
    await load()
    setBusy('')
  }

  let state = 'Checking…'
  if (status?.error) state = 'Status unavailable'
  else if (status?.demo) state = 'Not available in the demo'
  else if (status && !status.configured) state = 'Google Sheets is not configured'
  else if (status && !status.ready) state = 'Database setup needed: run npm run sheets:migrate'
  else if (status) state = status.failed ? 'Some records failed to sync' : 'Configured'

  return (
    <section className="att-reports">
      <Toast notification={notification} onClose={() => setNotification(null)} />
      <h2>Attendance Reports</h2>
      <p>Google Sheets: <strong>{state}</strong></p>
      {status?.ready && (
        <dl>
          <div><dt>Last sync</dt><dd>{status.last_synced ? new Date(status.last_synced).toLocaleString('en-IN') : 'Never'}</dd></div>
          <div><dt>Synced</dt><dd>{status.synced}</dd></div>
          <div><dt>Pending</dt><dd>{status.pending}</dd></div>
          <div><dt>Failed</dt><dd>{status.failed}</dd></div>
        </dl>
      )}
      {status?.failed > 0 && <p className="att-error">{status.last_error}</p>}
      <div className="att-actions">
        {status?.configured && status.url
          ? <a href={status.url} target="_blank" rel="noreferrer"><ExternalLink size={18} />View Google Sheet</a>
          : <button type="button" disabled><ExternalLink size={18} />View Google Sheet</button>}
        <button type="button" onClick={download} disabled={busy !== ''}><Download size={18} />Download Attendance (CSV)</button>
        <button type="button" onClick={retry} disabled={busy !== '' || !status?.configured || !status.ready}>
          <RefreshCw size={18} />{busy === 'retry' ? 'Syncing…' : 'Sync / Retry'}
        </button>
      </div>
    </section>
  )
}
