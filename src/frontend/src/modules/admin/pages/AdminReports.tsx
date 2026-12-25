import { useCallback, useState, type CSSProperties } from 'react'
import { SummaryCard } from '../../../components/dashboard/DashboardUI'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AdminIcon } from '../components/AdminIcon'
import { LoadingMessage, LoadProblem, PageEyebrow } from '../components/AdminPageParts'
import { ReportCharts } from '../components/ReportCharts'
import {
  ReportCustomRange,
  ReportFormatOptions,
  ReportLocationOptions,
  ReportPeriodOptions,
} from '../components/ReportDialogs'
import { ReportExportPreview } from '../components/ReportExportPreview'
import { useAdminData } from '../hooks/useAdminData'
import { useDialogFocus } from '../hooks/useDialogFocus'
import type {
  AdminReport,
  AdminReportService,
  ReportFilters,
  ReportFormat,
} from '../types/reportTypes'
import { popupPosition } from '../utils/popups'
import { emptyReportFilters, reportLocationLabel, reportPeriodLabel } from '../utils/reports'
import '../styles/reports.css'

type OptionKind = 'period' | 'locations' | 'formats'
type Dialog =
  | { kind: OptionKind; position: CSSProperties }
  | { kind: 'custom' }
  | { kind: 'preview'; format: ReportFormat }

const optionSizes: Record<OptionKind, { width: number; height: number }> = {
  period: { width: 350, height: 340 },
  locations: { width: 365, height: 380 },
  formats: { width: 385, height: 340 },
}

/** Sample reports. The API has no report data yet, so Real mode says that they are unavailable. */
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
  const load = useCallback(async () => {
    const [report, locations] = await Promise.all([
      service.getReport(filters),
      service.getLocations(),
    ])
    return { filters, report, locations }
  }, [service, filters])
  const { state, data, retry } = useAdminData(
    load,
    'Reports are unavailable. No export was generated.',
  )
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const focus = useDialogFocus()
  // After a filter change the old report stays in the state until the new one is there.
  const ready = data?.filters === filters ? data : null
  const loading = state.status === 'loading' || (state.status === 'ready' && !ready)

  const open = (kind: OptionKind, button: HTMLButtonElement) => {
    focus.remember(button)
    const position = popupPosition(button, { ...optionSizes[kind], gap: 8, align: 'left' })
    setDialog({ kind, position })
  }
  const close = () => {
    setDialog(null)
    focus.restore()
  }
  const apply = (changes: Partial<ReportFilters>) => {
    onFiltersChange({ ...filters, ...changes })
    close()
  }
  const reset = () => onFiltersChange({ ...emptyReportFilters })

  function currentDialog() {
    if (!dialog || !ready) return null
    switch (dialog.kind) {
      case 'period':
        return (
          <ReportPeriodOptions
            selected={filters.period}
            position={dialog.position}
            onClose={close}
            onChoose={(period) => apply({ period })}
            onCustom={() => setDialog({ kind: 'custom' })}
          />
        )
      case 'locations':
        return (
          <ReportLocationOptions
            selected={filters.locationId}
            locations={ready.locations}
            position={dialog.position}
            onClose={close}
            onChoose={(locationId) => apply({ locationId })}
          />
        )
      case 'formats':
        return (
          <ReportFormatOptions
            position={dialog.position}
            onClose={close}
            onChoose={(format) => setDialog({ kind: 'preview', format })}
          />
        )
      case 'custom':
        return (
          <ReportCustomRange
            filters={filters}
            onClose={close}
            onApply={(range) => apply({ period: 'custom', ...range })}
          />
        )
      case 'preview':
        return (
          <ReportExportPreview
            filters={filters}
            format={dialog.format}
            service={service}
            onClose={close}
          />
        )
    }
  }
  const isOpen = (...kinds: Dialog['kind'][]) => dialog !== null && kinds.includes(dialog.kind)

  return (
    <main className="av-admin-content av-report-content" id="admin-dashboard-content" tabIndex={-1}>
      <PageEyebrow
        section="ADMINISTRATION / A10"
        note={
          service.mode === 'demo'
            ? 'DEMO · Fictional reports · No live data'
            : 'REAL MODE · Reports integration unavailable'
        }
      />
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
            aria-expanded={isOpen('period', 'custom')}
            onClick={(event) => open('period', event.currentTarget)}
          >
            <AdminIcon name="reportClock" theme={theme} />
            {reportPeriodLabel(filters)} <span aria-hidden="true">▾</span>
          </button>
          <button
            type="button"
            className="av-report-filter av-report-location"
            disabled={!ready?.locations.length}
            aria-haspopup="dialog"
            aria-expanded={isOpen('locations')}
            onClick={(event) => open('locations', event.currentTarget)}
          >
            <AdminIcon name="reportBuilding" theme={theme} />
            {ready ? reportLocationLabel(filters, ready.locations) : 'Report locations'}{' '}
            <span aria-hidden="true">▾</span>
          </button>
          <button
            type="button"
            className="av-access-primary av-report-export"
            disabled={!ready?.report.hasData}
            aria-haspopup="dialog"
            aria-expanded={isOpen('formats', 'preview')}
            onClick={(event) => open('formats', event.currentTarget)}
          >
            Export report
            <AdminIcon name="forwardArrow" theme={theme} />
          </button>
        </div>
      </section>
      {loading && <LoadingMessage>Loading report preview…</LoadingMessage>}
      {state.status === 'error' && (
        <LoadProblem
          title="Reports & Analytics unavailable"
          message={state.message}
          onRetry={retry}
        >
          <button type="button" onClick={reset}>
            Reset filters
          </button>
        </LoadProblem>
      )}
      {ready && (
        <>
          <ReportResult report={ready.report} onReset={reset} />
          <p className="av-report-scope" role="status">
            {ready.report.range.start} – {ready.report.range.end} ·{' '}
            {reportLocationLabel(filters, ready.locations)} · Demo calendar ends {ready.report.asOf}
            . KPIs use the latest sampled snapshot
            {ready.report.snapshotDate ? ` (${ready.report.snapshotDate})` : ''}; movement charts
            use the selected period.
          </p>
        </>
      )}
      {currentDialog()}
    </main>
  )
}

function ReportResult({ report, onReset }: { report: AdminReport; onReset: () => void }) {
  const kpis = [
    { label: 'TOTAL PRODUCTS', value: report.kpis.products },
    { label: 'LOW-STOCK ITEMS', value: report.kpis.lowStock },
    { label: 'PENDING PURCHASE ORDERS', value: report.kpis.pendingOrders },
  ]
  return (
    <>
      <section className="av-report-kpis" aria-label="Fictional report summary">
        {kpis.map((kpi) => (
          <SummaryCard
            key={kpi.label}
            label={kpi.label}
            value={report.hasData ? kpi.value : '—'}
            note="Illustrative · not live data"
            icon={null}
          />
        ))}
      </section>
      {report.hasData ? (
        <ReportCharts report={report} />
      ) : (
        <div className="av-report-empty" role="status">
          <h2>No reporting samples</h2>
          <p>
            No fictional records match these dates and locations. Missing samples do not mean the
            location has no stock.
          </p>
          <button type="button" className="av-access-secondary" onClick={onReset}>
            Reset filters
          </button>
        </div>
      )}
    </>
  )
}
