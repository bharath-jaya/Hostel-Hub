export default function Skeleton({ label }) {
  return (
    <div className="hh-skeleton" role="status" aria-label={label}>
      <i /><i /><i />
    </div>
  )
}
