import type { ReactNode } from 'react'
import { auditFieldLabels, type AuditEvent } from '../types/auditTypes'
import { auditTimestamp } from '../utils/audit'

export function AuditRecordDetails({
  event,
  demo,
  loading = false,
  error,
  changedFields = [],
  onRetry,
}: {
  event: AuditEvent | null
  demo: boolean
  loading?: boolean
  error?: string
  changedFields?: string[]
  onRetry?: () => void
}) {
  return (
    <section
      className="av-audit-details"
      id="audit-record-details"
      tabIndex={-1}
      aria-labelledby="admin-audit-details-title"
    >
      <h2 id="admin-audit-details-title">Record details</h2>
      {event ? (
        <EventDetails event={event} demo={demo} changedFields={changedFields} />
      ) : (
        <NoDetails loading={loading} error={error} onRetry={onRetry} />
      )}
    </section>
  )
}

function EventDetails({
  event,
  demo,
  changedFields,
}: {
  event: AuditEvent
  demo: boolean
  changedFields: string[]
}) {
  const rows: [string, ReactNode][] = [
    ['Action', event.action],
    ['Actor', [event.actor, event.actorRole].filter(Boolean).join(' · ')],
    ['Entity', event.entity || '—'],
    ['Record ID', event.recordId || '—'],
    ['Timestamp', <time dateTime={event.timestamp}>{auditTimestamp(event.timestamp)}</time>],
  ]
  if (!demo) rows.push(['Outcome', event.outcome])
  if (!demo && changedFields.length) {
    const names = changedFields.map((field) => auditFieldLabels[field] ?? field)
    rows.push(['Changed fields', names.join(', ')])
  }
  return (
    <>
      <span className="av-audit-event-id">
        {event.id}
        {demo ? ' · DEMO' : ''}
      </span>
      <h3>{event.title}</h3>
      <dl className="av-audit-properties">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {event.comparison && (
        <section
          className="av-audit-comparison"
          aria-label={`Before and after ${event.comparison.field}`}
        >
          <h4>CHANGE SUMMARY · {event.comparison.field.toUpperCase()}</h4>
          <dl>
            <div>
              <dt>BEFORE</dt>
              <dd>{event.comparison.before}</dd>
            </div>
            <div>
              <dt>AFTER</dt>
              <dd>{event.comparison.after}</dd>
            </div>
          </dl>
        </section>
      )}
      {demo && !event.comparison && (
        <p className="av-audit-no-comparison">
          Before/After values are not available for this fictional event. No comparison is inferred.
        </p>
      )}
      {demo && <p className="av-audit-details-note">Illustrative audit record · read-only</p>}
    </>
  )
}

function NoDetails({
  loading,
  error,
  onRetry,
}: {
  loading: boolean
  error?: string
  onRetry?: () => void
}) {
  if (loading)
    return (
      <p className="av-audit-detail-empty" role="status">
        Loading record details…
      </p>
    )
  if (error)
    return (
      <div className="av-audit-detail-empty" role="alert">
        <p>{error}</p>
        <button type="button" onClick={onRetry}>
          Retry details
        </button>
      </div>
    )
  return (
    <p className="av-audit-detail-empty">
      No event is selected. Change the filters to find a record.
    </p>
  )
}
