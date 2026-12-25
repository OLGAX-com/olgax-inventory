import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { auditTypeLabels, type AuditEvent } from '../types/auditTypes'
import { auditTimestamp, type AuditPageView } from '../utils/audit'
import { moveFocus } from '../utils/popups'
import { AdminIcon } from './AdminIcon'

/** The list of events on the left side, with the page buttons. */
export function AuditHistory({
  view,
  demo,
  theme,
  lastAllowedPage = Infinity,
  onSelect,
  onPage,
  onReset,
}: {
  view: AuditPageView
  demo: boolean
  theme: DashboardTheme
  lastAllowedPage?: number
  onSelect: (id: string) => void
  onPage: (page: number) => void
  onReset: () => void
}) {
  return (
    <section className="av-audit-history" aria-labelledby="admin-audit-history-title">
      <header>
        <h2 id="admin-audit-history-title">Activity history</h2>
        <span className="av-audit-policy" aria-describedby="admin-audit-policy-note">
          APPEND-ONLY
        </span>
      </header>
      <p className="av-audit-history-caption">
        {demo
          ? 'Read-only demo preview · records cannot be edited or deleted'
          : 'Read-only security history'}
      </p>
      <ul
        className="av-audit-events"
        aria-label={demo ? 'Fictional audit events' : 'Audit events'}
        onKeyDown={(event) => moveFocus(event, 'stop')?.click()}
      >
        {view.rows.map((event) => (
          <AuditRow
            key={event.id}
            event={event}
            demo={demo}
            theme={theme}
            selected={view.selected?.id === event.id}
            onSelect={() => onSelect(event.id)}
          />
        ))}
      </ul>
      {!view.rows.length && (
        <div className="av-audit-empty" role="status">
          <h3>No matching events</h3>
          <p>
            Try another search, event type or time period. No records are generated to fill this
            view.
          </p>
          <button type="button" className="av-access-secondary" onClick={onReset}>
            Reset filters
          </button>
        </div>
      )}
      <footer>
        <p>
          Showing {view.from}–{view.to} of {view.total} {demo ? 'sample events' : 'events'}
        </p>
        <nav aria-label="Audit pagination">
          <button
            type="button"
            aria-label="Previous audit page"
            disabled={view.page <= 1}
            onClick={() => onPage(view.page - 1)}
          >
            ‹
          </button>
          <span>
            Page {view.page} of {view.pages}
          </span>
          <button
            type="button"
            aria-label="Next audit page"
            disabled={view.page >= Math.min(view.pages, lastAllowedPage)}
            onClick={() => onPage(view.page + 1)}
          >
            ›
          </button>
        </nav>
      </footer>
      {view.selected && (
        <a
          className="av-audit-details-link"
          href="#audit-record-details"
          onClick={(event) => {
            // The address after # selects the Admin page, so the link must not change it.
            event.preventDefault()
            const details = document.getElementById('audit-record-details')
            details?.scrollIntoView({ block: 'start' })
            details?.focus({ preventScroll: true })
          }}
        >
          View selected record details ↓
        </a>
      )}
    </section>
  )
}

function AuditRow({
  event,
  demo,
  theme,
  selected,
  onSelect,
}: {
  event: AuditEvent
  demo: boolean
  theme: DashboardTheme
  selected: boolean
  onSelect: () => void
}) {
  return (
    <li>
      <button
        type="button"
        data-audit-id={event.id}
        aria-pressed={selected}
        aria-controls="audit-record-details"
        tabIndex={selected ? 0 : -1}
        onClick={onSelect}
      >
        <span className="av-audit-event-icon">
          <AdminIcon name="auditFile" theme={theme} />
        </span>
        <span className="av-audit-event-copy">
          <strong>{event.title}</strong>
          <span>
            {auditTypeLabels[event.type]} · {demo ? `${event.actorRole} (demo)` : event.outcome}
          </span>
          <time dateTime={event.timestamp}>{auditTimestamp(event.timestamp)} · View details</time>
        </span>
        {selected && <small>SELECTED</small>}
      </button>
    </li>
  )
}

/** Tells screen readers how many events match and which one is selected. */
export function AuditAnnouncement({ view }: { view: AuditPageView }) {
  return (
    <p className="av-dashboard-sr-only" role="status" aria-live="polite">
      {view.total} matching events.{' '}
      {view.selected
        ? `Selected ${view.selected.id}: ${view.selected.title}`
        : 'No event selected.'}
    </p>
  )
}
