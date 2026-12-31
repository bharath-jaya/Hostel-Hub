import { Inbox, CircleAlert } from 'lucide-react'

export default function EmptyState({ message, onRetry }) {
  return (
    <div className="hh-empty" role={onRetry ? 'alert' : undefined}>
      {onRetry ? <CircleAlert size={28} aria-hidden="true" /> : <Inbox size={28} aria-hidden="true" />}
      <p>{message}</p>
      {onRetry && <button type="button" onClick={onRetry}>Try again</button>}
    </div>
  )
}
