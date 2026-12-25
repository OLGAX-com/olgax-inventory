import { useEffect, type ReactNode } from 'react'
import type { StaffActivity } from '../types/staffTypes'

export function StaffTitle({
  eyebrow,
  title,
  description,
  branch = 'Moratuwa Branch',
}: {
  eyebrow: string
  title: string
  description: string
  /** Demo pages leave this out and show the sample branch. */
  branch?: string
}) {
  return (
    <div className="bs-page-title">
      <div>
        <span className="bs-eyebrow">STAFF WORKSPACE / {eyebrow.toUpperCase()}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <span className="bs-branch-chip">{branch}</span>
    </div>
  )
}
export function StaffMetrics({
  cards,
}: {
  cards: { title: string; value: string; detail: string }[]
}) {
  return (
    <div className="bs-metrics">
      {cards.map((x) => (
        <article className="bs-metric" key={x.title}>
          <small>{x.title}</small>
          <strong>{x.value}</strong>
          <p>{x.detail}</p>
        </article>
      ))}
    </div>
  )
}
export function StaffPanel({
  title,
  description,
  children,
  extra,
}: {
  title: string
  description?: string
  children: ReactNode
  extra?: ReactNode
}) {
  return (
    <section className="bs-panel">
      <div className="bs-panel-head">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {extra}
      </div>
      {children}
    </section>
  )
}
export function StaffPill({ status }: { status: string }) {
  const tone = /approved|completed|updated|resolved|scanned|active/i.test(status)
    ? 'green'
    : /high|damaged|expired|rejected/i.test(status)
      ? 'red'
      : /pending|progress|review|flagged/i.test(status)
        ? 'amber'
        : 'blue'
  return <span className={`bs-pill bs-pill--${tone}`}>{status}</span>
}
export function StaffDialog({
  title,
  message,
  details,
  back,
  onClose,
}: {
  title: string
  message: string
  details?: ReactNode
  back: string
  onClose: () => void
}) {
  useEffect(() => {
    const cb = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', cb)
    return () => document.removeEventListener('keydown', cb)
  }, [onClose])
  return (
    <div
      className="bs-modal-scrim"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section className="bs-modal" role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="bs-modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="bs-success-halo">
          <span>✓</span>
        </div>
        <span className="bs-success-badge">ACTION RECORDED</span>
        <h2>{title}</h2>
        <p>{message}</p>
        {details && <div className="bs-modal-summary">{details}</div>}
        <button className="bs-primary bs-modal-back" type="button" onClick={onClose}>
          ← &nbsp; {back}
        </button>
        <small>This is a browser-local demo. No backend action was performed.</small>
      </section>
    </div>
  )
}

/** The empty text is shown as a row of its own when it is given. */
export function StaffTable({
  columns,
  empty,
  children,
}: {
  columns: string[]
  empty?: string | false
  children: ReactNode
}) {
  return (
    <div className="bs-table-scroll">
      <table className="bs-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {empty && (
            <tr>
              <td colSpan={columns.length}>{empty}</td>
            </tr>
          )}
          {children}
        </tbody>
      </table>
    </div>
  )
}

export function ActivityTable({
  activities,
  rows,
  actionTitle,
  empty,
}: {
  activities: StaffActivity[]
  /** Only the newest rows are shown. */
  rows: number
  actionTitle: string
  empty?: string
}) {
  return (
    <StaffTable
      columns={['PRODUCT / SKU', actionTitle, 'QUANTITY', 'TIME', 'STATUS']}
      empty={!activities.length && empty}
    >
      {activities.slice(0, rows).map((activity) => (
        <tr key={activity.id}>
          <td>
            <strong>
              {activity.product} · {activity.sku}
            </strong>
          </td>
          <td>{activity.action}</td>
          <td>{activity.qty} units</td>
          <td>{activity.time}</td>
          <td>
            <StaffPill status={activity.status} />
          </td>
        </tr>
      ))}
    </StaffTable>
  )
}
