import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { SummaryCard } from '../../../components/dashboard/DashboardUI'
import type { AdminLocation } from '../types/locationTypes'
import type {
  AdminReport,
  AdminReportService,
  ReportFilters,
  ReportFormat,
} from '../types/reportTypes'
import { emptyReportFilters, reportLocationLabel, reportPeriodLabel } from '../utils/reports'
import { AdminIcon } from '../components/AdminIcon'
import { ReportCharts } from '../components/ReportCharts'
import { ReportCustomRange, ReportExportPreview, ReportOptions } from '../components/ReportDialogs'
import '../styles/reports.css'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; key: string; message: string }
  | { status: 'ready'; key: string; report: AdminReport; locations: AdminLocation[] }
type Dialog =
  | { kind: 'period' | 'locations' | 'formats' | 'custom'; position?: CSSProperties }
  | { kind: 'preview'; format: ReportFormat }
export function AdminReports({
  service,
  theme,
  filters,
  onFiltersChange,
  onAudit,
}: {
  service: AdminReportService
  theme: DashboardTheme
  filters: ReportFilters
  onFiltersChange: (filters: ReportFilters) => void
  onAudit: () => void
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' }),
    [attempt, setAttempt] = useState(0),
    [dialog, setDialog] = useState<Dialog | null>(null)
  const origin = useRef<HTMLButtonElement | null>(null),
    requestKey = JSON.stringify(filters)
  useEffect(() => {
    let active = true
    Promise.all([service.getReport(filters), service.getLocations()])
      .then(([report, locations]) => {
        if (active) setState({ status: 'ready', key: requestKey, report, locations })
      })
      .catch((error) => {
        if (active)
          setState({
            status: 'error',
            key: requestKey,
            message:
              error instanceof Error
                ? error.message
                : 'Reports are unavailable. No export was generated.',
          })
      })
    return () => {
      active = false
    }
  }, [service, filters, requestKey, attempt])
  const ready =
    service.mode === 'demo' && state.status === 'ready' && state.key === requestKey ? state : null
  const loading = state.status === 'loading' || state.key !== requestKey
  const close = () => {
    setDialog(null)
    requestAnimationFrame(
      () => origin.current?.isConnected && origin.current.focus({ preventScroll: true }),
    )
  }
  const open = (kind: 'period' | 'locations' | 'formats', trigger: HTMLButtonElement) => {
    trigger.focus()
    origin.current = trigger
    const rect = trigger.getBoundingClientRect(),
      width = kind === 'period' ? 350 : kind === 'locations' ? 365 : 385
    setDialog({
      kind,
      position: {
        left: Math.max(16, Math.min(rect.left, innerWidth - width - 16)),
        top: Math.max(
          16,
          Math.min(rect.bottom + 8, innerHeight - (kind === 'locations' ? 380 : 340)),
        ),
      },
    })
  }
  const apply = (next: ReportFilters) => {
    onFiltersChange(next)
    close()
  }
  return (
    <main className="av-admin-content av-report-content" id="admin-dashboard-content" tabIndex={-1}>
      <div className="av-access-eyebrow-row">
        <p className="av-admin-eyebrow">ADMINISTRATION / A10</p>
        <span className="av-access-demo-label">
          {service.mode === 'demo'
            ? 'DEMO · Fictional reports · No live data'
            : 'REAL MODE · Reports integration unavailable'}
        </span>
      </div>
      <div className="av-access-title-row">
        <div>
          <h1>Reports &amp; Analytics</h1>
          <p>Compare inventory positions and purchase activity</p>
        </div>
        <div className="av-access-heading-actions">
          <button type="button" className="av-access-secondary av-report-audit" onClick={onAudit}>
            View Audit &amp; Activity Logs <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
      <div className="av-report-banner" role="note">
        <AdminIcon name="referenceBanner" theme={theme} />
        <p>Explore inventory and purchasing insights.</p>
      </div>
      <section className="av-report-filters" aria-labelledby="admin-report-filters-title">
        <h2 id="admin-report-filters-title">Report period &amp; locations</h2>
        <div className="av-report-filter-controls">
          <button
            type="button"
            className="av-report-filter av-report-period"
            disabled={!ready}
            aria-haspopup="dialog"
            aria-expanded={dialog?.kind === 'period' || dialog?.kind === 'custom'}
            onClick={(event) => open('period', event.currentTarget)}
          >
            <AdminIcon name="reportClock" theme={theme} />
            {reportPeriodLabel(filters)} <span aria-hidden="true">▾</span>
          </button>
          <button
            type="button"
            className="av-report-filter av-report-location"
            disabled={!ready || !ready.locations.length}
            aria-haspopup="dialog"
            aria-expanded={dialog?.kind === 'locations'}
            onClick={(event) => open('locations', event.currentTarget)}
          >
            <AdminIcon name="reportBuilding" theme={theme} />
            {ready ? reportLocationLabel(filters, ready.locations) : 'Report locations'}{' '}
            <span aria-hidden="true">▾</span>
          </button>
          <button
            type="button"
            className="av-access-primary av-report-export"
            disabled={!ready || !ready.report.hasData}
            aria-haspopup="dialog"
            aria-expanded={dialog?.kind === 'formats' || dialog?.kind === 'preview'}
            onClick={(event) => open('formats', event.currentTarget)}
          >
            Export report
            <AdminIcon name="forwardArrow" theme={theme} />
          </button>
        </div>
      </section>
      {loading && (
        <p className="av-admin-load-state" role="status">
          Loading report preview…
        </p>
      )}
      {!loading && state.status === 'error' && (
        <div className="av-admin-load-state" role="alert">
          <h2>Reports &amp; Analytics unavailable</h2>
          <p>{state.message}</p>
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Retry
          </button>
          <button type="button" onClick={() => onFiltersChange({ ...emptyReportFilters })}>
            Reset filters
          </button>
        </div>
      )}
      {ready && (
        <>
          <section className="av-report-kpis" aria-label="Fictional report summary">
            {[
              { label: 'TOTAL PRODUCTS', value: ready.report.kpis.products },
              { label: 'LOW-STOCK ITEMS', value: ready.report.kpis.lowStock },
              { label: 'PENDING PURCHASE ORDERS', value: ready.report.kpis.pendingOrders },
            ].map((item) => (
              <SummaryCard
                key={item.label}
                label={item.label}
                value={ready.report.hasData ? item.value : '—'}
                note="Illustrative · not live data"
                icon={null}
              />
            ))}
          </section>
          {ready.report.hasData ? (
            <ReportCharts report={ready.report} />
          ) : (
            <div className="av-report-empty" role="status">
              <h2>No reporting samples</h2>
              <p>
                No fictional records match these dates and locations. Missing samples do not mean
                the location has no stock.
              </p>
              <button
                type="button"
                className="av-access-secondary"
                onClick={() => onFiltersChange({ ...emptyReportFilters })}
              >
                Reset filters
              </button>
            </div>
          )}
          <p className="av-report-scope" role="status">
            {ready.report.range.start} – {ready.report.range.end} ·{' '}
            {reportLocationLabel(filters, ready.locations)} · Demo calendar ends {ready.report.asOf}
            . KPIs use the latest sampled snapshot
            {ready.report.snapshotDate ? ` (${ready.report.snapshotDate})` : ''}; movement charts
            use the selected period.
          </p>
        </>
      )}
      {dialog && ready && (
        <>
          {['period', 'locations', 'formats'].includes(dialog.kind) && (
            <ReportOptions
              kind={dialog.kind as 'period' | 'locations' | 'formats'}
              filters={filters}
              locations={ready.locations}
              position={'position' in dialog ? dialog.position : undefined}
              onClose={close}
              onApply={apply}
              onCustom={() => setDialog({ kind: 'custom' })}
              onFormat={(format) => setDialog({ kind: 'preview', format })}
            />
          )}
          {dialog.kind === 'custom' && (
            <ReportCustomRange filters={filters} onClose={close} onApply={apply} />
          )}
          {dialog.kind === 'preview' && (
            <ReportExportPreview
              filters={filters}
              format={dialog.format}
              service={service}
              onClose={close}
            />
          )}
        </>
      )}
    </main>
  )
}
