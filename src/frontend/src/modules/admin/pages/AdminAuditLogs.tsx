import { useEffect, useMemo, useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { auditEventTypes, auditTypeLabels } from '../types/auditTypes'
import type {
  AdminAuditService,
  AuditFilters,
  AuditSnapshot,
  AuditViewState,
  RealAuditPage,
  RealAuditDetails,
} from '../types/auditTypes'
import {
  auditPage,
  auditTimestamp,
  emptyAuditFilters,
  filterAuditEvents,
  filteredAuditSelection,
} from '../utils/audit'
import { AdminIcon } from '../components/AdminIcon'
import { AuditRecordDetails } from '../components/AuditRecordDetails'
import { AuthServiceError } from '../../../services/auth'
import '../styles/audit.css'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: AuditSnapshot }
export function AdminAuditLogs({
  service,
  theme,
  view,
  onViewChange,
  onReports,
  onSessionRejected,
}: {
  service: AdminAuditService
  theme: DashboardTheme
  view: AuditViewState
  onViewChange: (view: AuditViewState) => void
  onReports: () => void
  onSessionRejected: () => void
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' }),
    [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (service.mode !== 'demo') return
    let active = true
    service
      .getEvents()
      .then((data) => {
        if (active) setState({ status: 'ready', data })
      })
      .catch((error) => {
        if (active)
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Audit records are unavailable. No sample fallback is used.',
          })
      })
    return () => {
      active = false
    }
  }, [service, attempt])
  const data = service.mode === 'demo' && state.status === 'ready' ? state.data : null
  const filtered = data ? filterAuditEvents(data.events, view.filters, data.asOf) : []
  const request = useMemo(
    () => ({ filters: view.filters, page: view.page, asOfUtc: view.asOfUtc, selectedId: null }),
    [view.filters, view.page, view.asOfUtc],
  )
  const [live, setLive] = useState<{
    service: AdminAuditService
    request: AuditViewState
    attempt: number
    data?: RealAuditPage
    error?: string
  }>()
  const [details, setDetails] = useState<{
    page: RealAuditPage
    id: string
    attempt: number
    data?: RealAuditDetails
    error?: string
  }>()
  const [detailAttempt, setDetailAttempt] = useState(0)
  const current =
    live?.service === service && live.request === request && live.attempt === attempt ? live : null
  const livePage = current?.data
  const page = livePage
    ? {
        rows: livePage.items,
        page: livePage.page,
        total: livePage.total,
        pages: Math.max(1, Math.ceil(livePage.total / livePage.pageSize)),
        from: livePage.items.length ? (livePage.page - 1) * livePage.pageSize + 1 : 0,
        to: livePage.items.length
          ? (livePage.page - 1) * livePage.pageSize + livePage.items.length
          : 0,
        selected:
          livePage.items.find((item) => item.id === view.selectedId) ?? livePage.items[0] ?? null,
      }
    : auditPage(filtered, view.page, view.selectedId)
  const selectedId = page.selected?.id
  const selectedDetails =
    details &&
    details.page === livePage &&
    details.id === selectedId &&
    details.attempt === detailAttempt
      ? details
      : null
  useEffect(() => {
    if (service.mode !== 'real') return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      service
        .list(request, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setLive({ service, request, attempt, data })
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          setLive({ service, request, attempt, error: auditError(error) })
          if (error instanceof AuthServiceError && error.kind === 'authentication')
            onSessionRejected()
        })
    }, 200)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [service, request, attempt, onSessionRejected])
  useEffect(() => {
    if (service.mode !== 'real' || !livePage || !selectedId) return
    const controller = new AbortController()
    service
      .get(selectedId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setDetails({ page: livePage, id: selectedId, attempt: detailAttempt, data })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof AuthServiceError) {
          setLive({ service, request, attempt, error: auditError(error) })
          if (error.kind === 'authentication') onSessionRejected()
        } else {
          setDetails({
            page: livePage,
            id: selectedId,
            attempt: detailAttempt,
            error: auditError(error),
          })
        }
      })
    return () => controller.abort()
  }, [service, livePage, selectedId, detailAttempt, request, attempt, onSessionRejected])
  const demo = service.mode === 'demo'
  const loadError = demo ? (state.status === 'error' ? state.message : null) : current?.error
  const filter = (filters: AuditFilters) => {
    if (!demo) {
      onViewChange({ filters, page: 1, selectedId: null })
      return
    }
    const next = data ? filterAuditEvents(data.events, filters, data.asOf) : []
    onViewChange({ filters, ...filteredAuditSelection(next, page.selected?.id ?? null) })
  }
  const goToPage = (next: number) =>
    onViewChange({ ...view, page: next, selectedId: null, asOfUtc: livePage?.asOfUtc })
  return (
    <main className="av-admin-content av-audit-content" id="admin-dashboard-content" tabIndex={-1}>
      <div className="av-access-eyebrow-row">
        <p className="av-admin-eyebrow">ADMINISTRATION / A09</p>
        <span className="av-access-demo-label">
          {demo
            ? 'DEMO · Fictional records · Read-only preview'
            : 'REAL MODE · Account security events'}
        </span>
      </div>
      <div className="av-access-title-row">
        <div>
          <h1>Audit &amp; Activity Logs</h1>
          <p>Review administrative and inventory activity records</p>
        </div>
        <div className="av-access-heading-actions">
          <button
            type="button"
            className="av-access-secondary av-audit-reports"
            onClick={onReports}
          >
            ← Reports &amp; Analytics
          </button>
        </div>
      </div>
      <div className="av-audit-banner" role="note">
        <AdminIcon name="referenceBanner" theme={theme} />
        <p>
          {demo
            ? 'Review account and inventory activity.'
            : 'Review recorded sign-in, account, and authorization activity.'}
        </p>
      </div>
      <section className="av-audit-filters" aria-labelledby="admin-audit-filter-title">
        <h2 id="admin-audit-filter-title">Filter audit events</h2>
        <div className="av-audit-filter-controls">
          <label className="av-audit-search">
            <AdminIcon name="auditSearch" theme={theme} />
            <span className="av-dashboard-sr-only">
              Search audit events by actor, record ID, action or entity
            </span>
            <input
              type="search"
              placeholder="Search actor, record ID, action or entity"
              maxLength={200}
              value={view.filters.search}
              disabled={demo && !data}
              onChange={(event) => filter({ ...view.filters, search: event.target.value })}
            />
          </label>
          <label className="av-audit-select">
            <AdminIcon name="auditFilter" theme={theme} />
            <span className="av-dashboard-sr-only">Audit event type</span>
            <select
              disabled={demo && !data}
              value={view.filters.type}
              onChange={(event) =>
                filter({ ...view.filters, type: event.target.value as AuditFilters['type'] })
              }
            >
              <option value="">All Events</option>
              {auditEventTypes.map((type) => (
                <option key={type} value={type}>
                  {auditTypeLabels[type]}
                </option>
              ))}
            </select>
          </label>
          <label className="av-audit-select">
            <AdminIcon name="auditFilter" theme={theme} />
            <span className="av-dashboard-sr-only">Audit time period</span>
            <select
              disabled={demo && !data}
              value={view.filters.period}
              onChange={(event) =>
                filter({ ...view.filters, period: event.target.value as AuditFilters['period'] })
              }
            >
              <option value="24h">Last 24 Hours</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
              <option value="all">All Time</option>
            </select>
          </label>
        </div>
      </section>
      {(demo ? state.status === 'loading' : !current) && (
        <p className="av-admin-load-state" role="status">
          {demo ? 'Loading audit preview…' : 'Loading audit events…'}
        </p>
      )}
      {loadError && (
        <div className="av-admin-load-state" role="alert">
          <h2>Audit &amp; Activity Logs unavailable</h2>
          <p>{loadError}</p>
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Retry
          </button>
        </div>
      )}
      {(data || livePage) && (
        <>
          <div className="av-audit-columns">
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
                onKeyDown={(event) => {
                  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
                  const buttons = [
                    ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button'),
                  ]
                  const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
                  const next =
                    event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? buttons.length - 1
                        : Math.max(
                            0,
                            Math.min(
                              buttons.length - 1,
                              current + (event.key === 'ArrowDown' ? 1 : -1),
                            ),
                          )
                  if (!buttons[next]) return
                  event.preventDefault()
                  buttons[next].focus()
                  buttons[next].click()
                }}
              >
                {page.rows.map((event) => (
                  <li key={event.id}>
                    <button
                      type="button"
                      data-audit-id={event.id}
                      aria-pressed={page.selected?.id === event.id}
                      aria-controls="audit-record-details"
                      tabIndex={page.selected?.id === event.id ? 0 : -1}
                      onClick={() => onViewChange({ ...view, selectedId: event.id })}
                    >
                      <span className="av-audit-event-icon">
                        <AdminIcon name="auditFile" theme={theme} />
                      </span>
                      <span className="av-audit-event-copy">
                        <strong>{event.title}</strong>
                        <span>
                          {auditTypeLabels[event.type]} ·{' '}
                          {demo ? `${event.actorRole} (demo)` : event.outcome}
                        </span>
                        <time dateTime={event.timestamp}>
                          {auditTimestamp(event.timestamp)} · View details
                        </time>
                      </span>
                      {page.selected?.id === event.id && <small>SELECTED</small>}
                    </button>
                  </li>
                ))}
              </ul>
              {!page.rows.length && (
                <div className="av-audit-empty" role="status">
                  <h3>No matching events</h3>
                  <p>
                    Try another search, event type or time period. No records are generated to fill
                    this view.
                  </p>
                  <button
                    type="button"
                    className="av-access-secondary"
                    onClick={() => filter({ ...emptyAuditFilters })}
                  >
                    Reset filters
                  </button>
                </div>
              )}
              <footer>
                <p>
                  Showing {page.from}–{page.to} of {page.total} {demo ? 'sample events' : 'events'}
                </p>
                <nav aria-label="Audit pagination">
                  <button
                    type="button"
                    aria-label="Previous audit page"
                    disabled={page.page <= 1}
                    onClick={() => goToPage(page.page - 1)}
                  >
                    ‹
                  </button>
                  <span>
                    Page {page.page} of {page.pages}
                  </span>
                  <button
                    type="button"
                    aria-label="Next audit page"
                    disabled={page.page >= page.pages || (!demo && page.page >= 1000)}
                    onClick={() => goToPage(page.page + 1)}
                  >
                    ›
                  </button>
                </nav>
              </footer>
              {page.selected && (
                <a
                  className="av-audit-details-link"
                  href="#audit-record-details"
                  onClick={(event) => {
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
            <AuditRecordDetails
              event={demo ? page.selected : (selectedDetails?.data?.event ?? null)}
              demo={demo}
              loading={!demo && !!selectedId && !selectedDetails}
              error={selectedDetails?.error}
              changedFields={selectedDetails?.data?.changedFields}
              onRetry={() => setDetailAttempt((value) => value + 1)}
            />
          </div>
          <p className="av-audit-policy-note" id="admin-audit-policy-note">
            {data
              ? `APPEND-ONLY describes the intended backend policy. These fictional fixtures are a read-only preview, not captured activity, persisted backend logs or cryptographic tamper protection. Demo clock: ${auditTimestamp(data.asOf)} (Asia/Colombo).`
              : 'The application adds records to this history. Times are shown in Asia/Colombo.'}
          </p>
          <p className="av-dashboard-sr-only" role="status" aria-live="polite">
            {page.total} matching events.{' '}
            {page.selected
              ? `Selected ${page.selected.id}: ${page.selected.title}`
              : 'No event selected.'}
          </p>
        </>
      )}
    </main>
  )
}

function auditError(error: unknown) {
  return error instanceof AuthServiceError
    ? error.message
    : error instanceof Error && !(error instanceof TypeError) && !(error instanceof SyntaxError)
      ? error.message
      : 'Audit records could not be loaded. Retry.'
}
