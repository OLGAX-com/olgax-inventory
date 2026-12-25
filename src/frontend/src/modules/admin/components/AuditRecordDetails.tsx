import type { AuditEvent } from '../types/auditTypes'
import { auditTimestamp } from '../utils/audit'

export function AuditRecordDetails({
  event,
  demo,
  loading,
  error,
  changedFields,
  onRetry,
}: {
  event: AuditEvent | null
  demo: boolean
  loading: boolean
  error?: string
  changedFields?: string[]
  onRetry: () => void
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
        <>
          <span className="av-audit-event-id">
            {event.id}
            {demo ? ' · DEMO' : ''}
          </span>
          <h3>{event.title}</h3>
          <dl className="av-audit-properties">
            {[
              ['Action', event.action],
              ['Actor', [event.actor, event.actorRole].filter(Boolean).join(' · ')],
              ['Entity', event.entity || '—'],
              ['Record ID', event.recordId || '—'],
              ['Timestamp', auditTimestamp(event.timestamp)],
              ...(!demo
                ? [
                    ['Outcome', event.outcome],
                    ...(changedFields?.length
                      ? [
                          [
                            'Changed fields',
                            changedFields
                              .map((field) => (field === 'fullName' ? 'Full name' : 'Phone number'))
                              .join(', '),
                          ],
                        ]
                      : []),
                  ]
                : []),
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {label === 'Timestamp' ? <time dateTime={event.timestamp}>{value}</time> : value}
                </dd>
              </div>
            ))}
          </dl>
          {event.comparison ? (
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
          ) : (
            demo && (
              <p className="av-audit-no-comparison">
                Before/After values are not available for this fictional event. No comparison is
                inferred.
              </p>
            )
          )}
          {demo && <p className="av-audit-details-note">Illustrative audit record · read-only</p>}
        </>
      ) : loading ? (
        <p className="av-audit-detail-empty" role="status">
          Loading record details…
        </p>
      ) : error ? (
        <div className="av-audit-detail-empty" role="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry}>
            Retry details
          </button>
        </div>
      ) : (
        <p className="av-audit-detail-empty">
          No event is selected. Change the filters to find a record.
        </p>
      )}
    </section>
  )
}
