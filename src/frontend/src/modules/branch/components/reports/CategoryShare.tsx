/** One line of the "Stock by category" panel with its progress bar. */
export function CategoryShare({
  name,
  label,
  share,
  tone = 'blue',
}: {
  name: string
  label: string
  share: number
  tone?: string
}) {
  return (
    <div className="bp-category">
      <div>
        <span>{name}</span>
        <b>{label}</b>
      </div>
      <div className="bp-progress">
        <i className={`bp-bg-${tone}`} style={{ width: `${share}%` }} />
      </div>
    </div>
  )
}
