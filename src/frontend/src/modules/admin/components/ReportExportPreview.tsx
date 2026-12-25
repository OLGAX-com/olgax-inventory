import { useCallback, useState } from 'react'
import { useAdminData } from '../hooks/useAdminData'
import type {
  AdminReport,
  AdminReportService,
  ReportFilters,
  ReportFormat,
} from '../types/reportTypes'
import { reportLocationLabel } from '../utils/reports'
import { AccessErrors, AdminDialog } from './AccessUI'
import { DetailList } from './AdminPageParts'

const previewRows = 12
const contents: Record<ReportFormat, string[]> = {
  PDF: [
    'Included: reporting period & selected locations',
    'Included: three KPIs and both analytics charts',
    'Format: illustrated printable summary',
  ],
  CSV: [
    'Included: period, location and metric columns',
    'Included: underlying numeric reporting records',
    'Format: CSV table preview',
  ],
}

/** One object for all renders, so the error list does not take the focus again. */
const noErrors = {}

/** Shows what a PDF or CSV export would contain. No file is created. */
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
  const load = useCallback(() => service.previewReport(filters, format), [service, filters, format])
  const { state, data: preview } = useAdminData(
    load,
    'Export preview is unavailable. No file was generated.',
  )
  const [showStatus, setShowStatus] = useState(false)
  if (showStatus) return <ExportStatus onClose={onClose} />
  return (
    <AdminDialog
      key="preview"
      title={`${format} Report Preview`}
      subtitle="Demo preview only · no file will be generated."
      onClose={onClose}
      className="av-report-export-preview"
    >
      <AccessErrors errors={state.status === 'error' ? { export: state.message } : noErrors} />
      {state.status === 'loading' && <p role="status">Loading fictional preview…</p>}
      <ul>
        {contents[format].map((line) => (
          <li key={line}>{line}</li>
        ))}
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
            <SummaryPreview report={preview.report} />
          ) : (
            <RecordPreview report={preview.report} />
          )}
        </details>
      )}
      <button
        type="button"
        className="av-report-export-status-link"
        disabled={!preview}
        onClick={() => setShowStatus(true)}
      >
        View export status <span aria-hidden="true">→</span>
      </button>
      <button type="button" className="av-access-primary" onClick={onClose}>
        Close Preview
      </button>
    </AdminDialog>
  )
}

function ExportStatus({ onClose }: { onClose: () => void }) {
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
}

function SummaryPreview({ report }: { report: AdminReport }) {
  const kpi = (value: number) => (report.hasData ? value : 'Unavailable')
  const total = (field: 'stockIn' | 'stockOut') =>
    report.trend.reduce((sum, row) => sum + row[field], 0)
  return (
    <>
      <DetailList
        rows={[
          ['Total products', kpi(report.kpis.products)],
          ['Low-stock items', kpi(report.kpis.lowStock)],
          ['Pending purchase orders', kpi(report.kpis.pendingOrders)],
        ]}
      />
      <p>
        Inventory movements: {total('stockIn')} in / {total('stockOut')} out.
      </p>
      <ul>
        {report.lowStock.map((row) => (
          <li key={row.id}>
            {row.name}: {row.items} low-stock items
          </li>
        ))}
      </ul>
    </>
  )
}

const recordColumns = [
  'Date',
  'Location',
  'Products',
  'Low-stock',
  'Pending POs',
  'Stock In',
  'Stock Out',
]

function RecordPreview({ report }: { report: AdminReport }) {
  const rows = report.records.slice(0, previewRows)
  return (
    <>
      <p>
        First {rows.length} of {report.records.length} fictional daily records.
      </p>
      <div className="av-report-preview-table">
        <table>
          <caption>CSV numeric record preview</caption>
          <thead>
            <tr>
              {recordColumns.map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.date}-${row.locationId}`}>
                <td>{row.date}</td>
                <td>{report.locations.find((item) => item.id === row.locationId)?.name}</td>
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
  )
}
