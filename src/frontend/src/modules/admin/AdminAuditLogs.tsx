import { useEffect, useState } from 'react'
import type { DashboardTheme } from '../../layouts/DashboardLayout'
import { auditEventTypes, auditTypeLabels } from './auditTypes'
import type { AdminAuditService, AuditFilters, AuditSnapshot, AuditViewState } from './auditTypes'
import { auditPage, auditTimestamp, emptyAuditFilters, filterAuditEvents, filteredAuditSelection } from './utils/audit'
import { AdminIcon } from './components/AdminIcon'
import { AuditRecordDetails } from './components/AuditRecordDetails'
import './audit.css'

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: AuditSnapshot }
export function AdminAuditLogs({ service, theme, view, onViewChange, onReports }: {
  service: AdminAuditService; theme: DashboardTheme; view: AuditViewState; onViewChange: (view: AuditViewState) => void; onReports: () => void
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' }), [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    service.getEvents().then(data => { if (active) setState({ status: 'ready', data }) }).catch(error => { if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Audit records are unavailable. No sample fallback is used.' }) })
    return () => { active = false }
  }, [service, attempt])
  const data = service.mode === 'demo' && state.status === 'ready' ? state.data : null
  const filtered = data ? filterAuditEvents(data.events, view.filters, data.asOf) : []
  const page = auditPage(filtered, view.page, view.selectedId)
  const filter = (filters: AuditFilters) => {
    const next = data ? filterAuditEvents(data.events, filters, data.asOf) : []
    onViewChange({ filters, ...filteredAuditSelection(next, page.selected?.id ?? null) })
  }
  const goToPage = (next: number) => onViewChange({ ...view, page: next, selectedId: null })
  return <main className="av-admin-content av-audit-content" id="admin-dashboard-content" tabIndex={-1}>
    <div className="av-access-eyebrow-row"><p className="av-admin-eyebrow">ADMINISTRATION / A09</p><span className="av-access-demo-label">{service.mode === 'demo' ? 'DEMO · Fictional records · Read-only preview' : 'REAL MODE · Audit integration unavailable'}</span></div>
    <div className="av-access-title-row"><div><h1>Audit &amp; Activity Logs</h1><p>Review administrative and inventory activity records</p></div><div className="av-access-heading-actions"><button type="button" className="av-access-secondary av-audit-reports" onClick={onReports}>← Reports &amp; Analytics</button></div></div>
    <div className="av-audit-banner" role="note"><AdminIcon name="referenceBanner" theme={theme} /><p>Review account and inventory activity.</p></div>
    <section className="av-audit-filters" aria-labelledby="admin-audit-filter-title"><h2 id="admin-audit-filter-title">Filter audit events</h2><div className="av-audit-filter-controls">
      <label className="av-audit-search"><AdminIcon name="auditSearch" theme={theme} /><span className="av-dashboard-sr-only">Search audit events by actor, record ID, action or entity</span><input type="search" placeholder="Search actor, record ID, action or entity" maxLength={200} value={view.filters.search} disabled={!data} onChange={event => filter({ ...view.filters, search: event.target.value })} /></label>
      <label className="av-audit-select"><AdminIcon name="auditFilter" theme={theme} /><span className="av-dashboard-sr-only">Audit event type</span><select disabled={!data} value={view.filters.type} onChange={event => filter({ ...view.filters, type: event.target.value as AuditFilters['type'] })}><option value="">All Events</option>{auditEventTypes.map(type => <option key={type} value={type}>{auditTypeLabels[type]}</option>)}</select></label>
      <label className="av-audit-select"><AdminIcon name="auditFilter" theme={theme} /><span className="av-dashboard-sr-only">Audit time period</span><select disabled={!data} value={view.filters.period} onChange={event => filter({ ...view.filters, period: event.target.value as AuditFilters['period'] })}><option value="24h">Last 24 Hours</option><option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="90">Last 90 Days</option><option value="all">All Time</option></select></label>
    </div></section>
    {state.status === 'loading' && <p className="av-admin-load-state" role="status">Loading audit preview…</p>}
    {state.status === 'error' && <div className="av-admin-load-state" role="alert"><h2>Audit &amp; Activity Logs unavailable</h2><p>{state.message}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></div>}
    {data && <>
      <div className="av-audit-columns">
        <section className="av-audit-history" aria-labelledby="admin-audit-history-title"><header><h2 id="admin-audit-history-title">Activity history</h2><span className="av-audit-policy" aria-describedby="admin-audit-policy-note">APPEND-ONLY</span></header><p className="av-audit-history-caption">Read-only demo preview · records cannot be edited or deleted</p>
          <ul className="av-audit-events" aria-label="Fictional audit events" onKeyDown={event => {
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
            const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
            const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : Math.max(0, Math.min(buttons.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)))
            if (!buttons[next]) return
            event.preventDefault(); buttons[next].focus(); buttons[next].click()
          }}>
            {page.rows.map(event => <li key={event.id}><button type="button" data-audit-id={event.id} aria-pressed={page.selected?.id === event.id} aria-controls="audit-record-details" tabIndex={page.selected?.id === event.id ? 0 : -1} onClick={() => onViewChange({ ...view, page: page.page, selectedId: event.id })}>
              <span className="av-audit-event-icon"><AdminIcon name="auditFile" theme={theme} /></span><span className="av-audit-event-copy"><strong>{event.title}</strong><span>{auditTypeLabels[event.type]} · {event.actorRole} (demo)</span><time dateTime={event.timestamp}>{auditTimestamp(event.timestamp)} · View details</time></span>{page.selected?.id === event.id && <small>SELECTED</small>}
            </button></li>)}
          </ul>
          {!page.rows.length && <div className="av-audit-empty" role="status"><h3>No matching events</h3><p>Try another search, event type or time period. No records are generated to fill this view.</p><button type="button" className="av-access-secondary" onClick={() => filter({ ...emptyAuditFilters })}>Reset filters</button></div>}
          <footer><p>Showing {page.from}–{page.to} of {page.total} sample events</p><nav aria-label="Audit pagination"><button type="button" aria-label="Previous audit page" disabled={page.page <= 1} onClick={() => goToPage(page.page - 1)}>‹</button><span>Page {page.page} of {page.pages}</span><button type="button" aria-label="Next audit page" disabled={page.page >= page.pages} onClick={() => goToPage(page.page + 1)}>›</button></nav></footer>
          {page.selected && <a className="av-audit-details-link" href="#audit-record-details" onClick={event => { event.preventDefault(); const details = document.getElementById('audit-record-details'); details?.scrollIntoView({ block: 'start' }); details?.focus({ preventScroll: true }) }}>View selected record details ↓</a>}
        </section>
        <AuditRecordDetails event={page.selected} />
      </div>
      <p className="av-audit-policy-note" id="admin-audit-policy-note">APPEND-ONLY describes the intended backend policy. These fictional fixtures are a read-only preview, not captured activity, persisted backend logs or cryptographic tamper protection. Demo clock: {auditTimestamp(data.asOf)} (Asia/Colombo).</p>
      <p className="av-dashboard-sr-only" role="status" aria-live="polite">{page.total} matching events. {page.selected ? `Selected ${page.selected.id}: ${page.selected.title}` : 'No event selected.'}</p>
    </>}
  </main>
}
