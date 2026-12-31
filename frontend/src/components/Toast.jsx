import { CircleCheck, CircleAlert, X } from 'lucide-react'

export default function Toast({ notification, onClose }) {
  if (!notification) return null
  const failed = notification.type === 'error'
  return (
    <div className={`hh-toast ${failed ? 'error' : 'success'}`} role={failed ? 'alert' : 'status'}>
      {failed ? <CircleAlert size={20} aria-hidden="true" /> : <CircleCheck size={20} aria-hidden="true" />}
      <span>{notification.message || notification.text}</span>
      <button type="button" onClick={onClose} aria-label="Close notification"><X size={18} /></button>
    </div>
  )
}
