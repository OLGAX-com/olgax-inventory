import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { AdminLocation } from '../types/locationTypes'
import type {
  AdminReportService,
  ReportFilters,
  ReportFormat,
  ReportPreview,
} from '../types/reportTypes'
import { reportLocationLabel, validateReportRange } from '../utils/reports'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'

function optionKeys(event: KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
  event.preventDefault()
  buttons[next]?.focus()
}
export function ReportOptions({
  kind,
  filters,
  locations,
  position,
  onClose,
  onApply,
  onCustom,
  onFormat,
}: {
  kind: 'period' | 'locations' | 'formats'
  filters: ReportFilters
  locations: AdminLocation[]
  position?: CSSProperties
  onClose: () => void
  onApply: (filters: ReportFilters) => void
  onCustom: () => void
  onFormat: (format: ReportFormat) => void
}) {
  const period = kind === 'period',
    formats = kind === 'formats'
  return (
    <AdminDialog
      title={period ? 'Reporting Period' : formats ? 'Export Report' : 'Report Locations'}
      subtitle={
        period
          ? 'Select a period for the report'
          : formats
            ? 'Choose a report export format.'
            : `Only the ${locations.length} active company locations`
      }
      onClose={onClose}
      style={position}
      className={`av-report-options av-report-options--${kind}`}
    >
      <div className="av-report-option-list" onKeyDown={optionKeys}>
        {period && (
          <>
            {(['7', '30', '90'] as const).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={filters.period === value}
                onClick={() => onApply({ ...filters, period: value })}
              >
                Last {value} Days{filters.period === value && <span aria-hidden="true"> ✓</span>}
              </button>
            ))}
            <button type="button" onClick={onCustom}>
              Custom Date Range <span aria-hidden="true">→</span>
            </button>
          </>
        )}
        {kind === 'locations' && (
          <>
            <button
              type="button"
              aria-pressed={!filters.locationId}
              onClick={() => onApply({ ...filters, locationId: '' })}
            >
              All {locations.length} Active Locations
              {!filters.locationId && <span aria-hidden="true"> ✓</span>}
            </button>
            {locations.map((location) => (
              <button
                type="button"
                key={location.id}
                aria-pressed={filters.locationId === location.id}
                onClick={() => onApply({ ...filters, locationId: location.id })}
              >
                {location.name}
                {filters.locationId === location.id && <span aria-hidden="true"> ✓</span>}
              </button>
            ))}
          </>
        )}
        {formats &&
          (['PDF', 'CSV'] as const).map((format) => (
            <button type="button" key={format} onClick={() => onFormat(format)}>
              <strong>{format}</strong>
              <small>
                {format === 'PDF'
                  ? 'Formatted report with charts & KPI summary'
                  : 'Tabular report values for further analysis'}
              </small>
            </button>
          ))}
      </div>
      <p>
        {period
          ? 'Custom dates open a separate range form.'
          : formats
            ? 'Demo: export actions show a preview only.'
            : 'Storage is grouped under its parent branch.'}
      </p>
      <button
        type="button"
        className="av-dashboard-sr-only av-report-option-close"
        onClick={onClose}
      >
        Close options
      </button>
    </AdminDialog>
  )
}
export function ReportCustomRange({
  filters,
  onClose,
  onApply,
}: {
  filters: ReportFilters
  onClose: () => void
  onApply: (filters: ReportFilters) => void
}) {
  const [start, setStart] = useState(filters.start),
    [end, setEnd] = useState(filters.end),
    [errors, setErrors] = useState<Record<string, string>>({})
  return (
    <AdminDialog
      title="Custom Date Range"
      subtitle="Choose reporting start and end dates."
      onClose={onClose}
      className="av-report-custom"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          const invalid = validateReportRange(start, end)
          setErrors(invalid)
          if (!Object.keys(invalid).length) onApply({ ...filters, period: 'custom', start, end })
        }}
      >
        <AccessErrors errors={errors} />
        <AccessField
          label="Start Date"
          required
          type="date"
          autoFocus
          value={start}
          error={errors.start}
          onChange={setStart}
        />
        <AccessField
          label="End Date"
          required
          type="date"
          value={end}
          error={errors.end}
          onChange={setEnd}
        />
        <p>Date range must be valid. Fictional demo data only.</p>
        <div className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="av-access-primary">
            Apply Range
          </button>
        </div>
      </form>
    </AdminDialog>
  )
}
export function ReportExportPreview({
  filters,
  format,
  service,
  onClose,
}: {
  filters: ReportFilters
  format: ReportFormat
  service: AdminReportService
  onClose: () => void
}) {
  const [preview, setPreview] = useState<ReportPreview | null>(null),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [status, setStatus] = useState(false)
  useEffect(() => {
    let active = true
    service
      .previewReport(filters, format)
      .then((value) => {
        if (active) setPreview(value)
      })
      .catch((error) => {
        if (active)
          setErrors({
            export:
              error instanceof Error
                ? error.message
                : 'Export preview is unavailable. No file was generated.',
          })
      })
    return () => {
      active = false
    }
  }, [service, filters, format])
  if (status)
    return (
      <AdminDialog
        key="status"
        title="Export preview only."
        onClose={onClose}
        className="av-report-export-status"
      >
        <div className="av-report-export-state-label">
          <span aria-hidden="true">·</span>
          <strong>PREVIEW · DEMO</strong>
        </div>
        <p role="status">PDF/CSV generation requires backend.</p>
        <p>No file was generated or queued.</p>
        <button type="button" className="av-access-primary" onClick={onClose}>
          Close preview
        </button>
      </AdminDialog>
    )
  return (
    <AdminDialog
      key="preview"
      title={`${format} Report Preview`}
      subtitle="Demo preview only · no file will be generated."
      onClose={onClose}
      className="av-report-export-preview"
    >
      <AccessErrors errors={errors} />
      {!preview && !Object.keys(errors).length && <p role="status">Loading fictional preview…</p>}
      <ul>
        {format === 'PDF' ? (
          <>
            <li>Included: reporting period &amp; selected locations</li>
            <li>Included: three KPIs and both analytics charts</li>
            <li>Format: illustrated printable summary</li>
          </>
        ) : (
          <>
            <li>Included: period, location and metric columns</li>
            <li>Included: underlying numeric reporting records</li>
            <li>Format: CSV table preview</li>
          </>
        )}
      </ul>
      {preview && (
        <details className="av-report-preview-data">
          <summary tabIndex={0}>View selected filters &amp; sample data</summary>
          <p>
            {preview.report.range.start} – {preview.report.range.end} ·{' '}
            {reportLocationLabel(filters, preview.report.locations)}
          </p>
          <p>Fictional snapshot: {preview.report.snapshotDate ?? 'No samples in this range'}</p>
          {format === 'PDF' ? (
            <>
              <dl>
                {[
                  ['Total products', preview.report.kpis.products],
                  ['Low-stock items', preview.report.kpis.lowStock],
                  ['Pending purchase orders', preview.report.kpis.pendingOrders],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{preview.report.hasData ? value : 'Unavailable'}</dd>
                  </div>
                ))}
              </dl>
              <p>
                Inventory movements:{' '}
                {preview.report.trend.reduce((sum, row) => sum + row.stockIn, 0)} in /{' '}
                {preview.report.trend.reduce((sum, row) => sum + row.stockOut, 0)} out.
              </p>
              <ul>
                {preview.report.lowStock.map((row) => (
                  <li key={row.id}>
                    {row.name}: {row.items} low-stock items
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <p>
                First {Math.min(12, preview.report.records.length)} of{' '}
                {preview.report.records.length} fictional daily records.
              </p>
              <div className="av-report-preview-table">
                <table>
                  <caption>CSV numeric record preview</caption>
                  <thead>
                    <tr>
                      {[
                        'Date',
                        'Location',
                        'Products',
                        'Low-stock',
                        'Pending POs',
                        'Stock In',
                        'Stock Out',
                      ].map((label) => (
                        <th key={label}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.report.records.slice(0, 12).map((row) => (
                      <tr key={`${row.date}-${row.locationId}`}>
                        <td>{row.date}</td>
                        <td>
                          {
                            preview.report.locations.find(
                              (location) => location.id === row.locationId,
                            )?.name
                          }
                        </td>
                        <td>{row.productCount}</td>
                        <td>{row.lowStock}</td>
                        <td>{row.pendingOrders}</td>
                        <td>{row.stockIn}</td>
                        <td>{row.stockOut}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </details>
      )}
      <button
        type="button"
        className="av-report-export-status-link"
        disabled={!preview}
        onClick={() => setStatus(true)}
      >
        View export status <span aria-hidden="true">→</span>
      </button>
      <button type="button" className="av-access-primary" onClick={onClose}>
        Close Preview
      </button>
    </AdminDialog>
  )
}
