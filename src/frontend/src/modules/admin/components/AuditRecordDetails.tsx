import type { AuditEvent } from '../auditTypes'
import { auditTimestamp } from '../utils/audit'

export function AuditRecordDetails({ event }: { event: AuditEvent | null }) {
  return <section className="av-audit-details" id="audit-record-details" tabIndex={-1} aria-labelledby="admin-audit-details-title">
    <h2 id="admin-audit-details-title">Record details</h2>
    {event ? <>
      <span className="av-audit-event-id">{event.id} · DEMO</span><h3>{event.title}</h3>
      <dl className="av-audit-properties">{[
        ['Action', event.action], ['Actor', `${event.actor} · ${event.actorRole}`], ['Entity', event.entity], ['Record ID', event.recordId], ['Timestamp', auditTimestamp(event.timestamp)],
      ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{label === 'Timestamp' ? <time dateTime={event.timestamp}>{value}</time> : value}</dd></div>)}</dl>
      {event.comparison ? <section className="av-audit-comparison" aria-label={`Before and after ${event.comparison.field}`}><h4>CHANGE SUMMARY · {event.comparison.field.toUpperCase()}</h4><dl><div><dt>BEFORE</dt><dd>{event.comparison.before}</dd></div><div><dt>AFTER</dt><dd>{event.comparison.after}</dd></div></dl></section>
        : <p className="av-audit-no-comparison">Before/After values are not available for this fictional event. No comparison is inferred.</p>}
      <p className="av-audit-details-note">Illustrative audit record · read-only</p>
    </> : <p className="av-audit-detail-empty">No event is selected. Change the filters to find a record.</p>}
  </section>
}
