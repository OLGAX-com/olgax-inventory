import { useEffect, useState } from 'react'
import type { WarehouseReportsApi } from '../../../services/api/warehouseApiTypes'
import { demoReportFigures, reportFigures } from '../components/reports/reportFigures'
import {
  allCategories,
  buildReportTable,
  productsInCategory,
} from '../components/reports/reportTable'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { categoryBreakdown, movementChartDays, reportDownloads } from '../data/demo/reports'
import { useWarehouse } from '../data/warehouseStore'
import { downloadWarehouseCsv, openPrintableWarehouseReport } from '../utils/warehouseExport'
import { ReportDownloads } from '../components/reports/ReportDownloads'
import { ReportPerformance } from '../components/reports/ReportPerformance'
import { CategoryBreakdown } from '../components/reports/CategoryBreakdown'
import { MovementChart } from '../components/reports/MovementChart'
import { ReportMetrics } from '../components/reports/ReportMetrics'
import { ReportControls } from '../components/reports/ReportControls'

export function ReportsPage() {
  const { isRealMode, fetchReports, products, zones, exceptions } = useWarehouse()
  const [period, setPeriod] = useState(isRealMode ? 'Last 30 days' : '01 Oct – 20 Oct 2026')
  const [reportType, setReportType] = useState('All report types')
  const [category, setCategory] = useState(allCategories)
  const [realReport, setRealReport] = useState<WarehouseReportsApi | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [failure, setFailure] = useState('')
  const [blocked, setBlocked] = useState(false)
  const reportKey = `${attempt}|${period}|${reportType}|${category}`
  const [resolvedKey, setResolvedKey] = useState('')
  const loadingReport = isRealMode && resolvedKey !== reportKey
  const [downloadModal, setDownloadModal] = useState<string | null>(null)

  useEffect(() => {
    if (!isRealMode) return
    let active = true
    void fetchReports({ period, reportType, category })
      .then((data) => {
        if (!active) return
        setRealReport(data)
        setFailure('')
        setResolvedKey(reportKey)
      })
      .catch((reason) => {
        if (!active) return
        setFailure(reason instanceof Error ? reason.message : 'Unable to load reports.')
        setResolvedKey(reportKey)
      })
    return () => {
      active = false
    }
  }, [isRealMode, period, reportType, category, reportKey, fetchReports])

  if (loadingReport)
    return (
      <p className="wm-notice-strip" role="status">
        Loading warehouse reports…
      </p>
    )
  if (isRealMode && (!realReport || failure))
    return (
      <div role="alert" className="wm-notice-strip">
        {failure || 'Report unavailable.'}
        <button type="button" onClick={() => setAttempt((n) => n + 1)}>
          Retry
        </button>
      </div>
    )

  const categoryOptions = isRealMode
    ? ['All categories', ...Array.from(new Set(zones.map((z) => z.category).filter(Boolean)))]
    : ['All categories', 'Dry products', 'Dairy & Chilled']

  const displayMovement = isRealMode && realReport ? realReport.movementSeries : movementChartDays
  const displayCategories =
    isRealMode && realReport ? realReport.categoryBreakdown : categoryBreakdown
  const displaySnapshots = isRealMode && realReport ? realReport.snapshots : reportDownloads

  const figures = isRealMode && realReport ? reportFigures(realReport) : demoReportFigures

  const maxBarValue = Math.max(
    isRealMode ? 1 : 230,
    ...displayMovement.flatMap((d) => [d.received, d.dispatched]),
  )

  const exportData = (type: string) =>
    buildReportTable({
      type,
      isRealMode,
      movement: displayMovement,
      exceptions,
      products: productsInCategory(products, zones, category),
      allCategories: category === allCategories,
    })
  const handleExportCsv = (filename: string, type = reportType) => {
    const data = exportData(type)
    downloadWarehouseCsv(filename, data.headers, data.rows)
    setDownloadModal(filename)
  }

  const handleExportPdf = (titleLabel: string) => {
    const opened = openPrintableWarehouseReport({
      title: `Central Warehouse Report — ${titleLabel}`,
      subtitle: `Period: ${period} · Filter: ${reportType} · Category: ${category}`,
      metrics: [
        { label: 'Total Stock Units', value: figures.totalUnits },
        { label: 'Inventory Value', value: figures.inventoryValue },
        { label: 'Low-Stock SKUs', value: figures.lowStock },
        { label: 'Expired Units', value: figures.expiredUnits },
      ],
      ...exportData(reportType),
    })
    setBlocked(!opened)
    if (!opened) return
    setDownloadModal(titleLabel)
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />
      {blocked && <p role="alert">Allow pop-ups to open the printable report.</p>}

      <div className="wm-page-header">
        <div>
          <h2>Reports</h2>
          <p>
            Review central warehouse stock, branch dispatches, receiving and operational
            performance.
          </p>
        </div>
        <span className="wm-context-pill">Central Warehouse • WH_001</span>
      </div>

      <ReportControls
        period={period}
        setPeriod={setPeriod}
        reportType={reportType}
        setReportType={setReportType}
        category={category}
        setCategory={setCategory}
        categoryOptions={categoryOptions}
        handleExportCsv={handleExportCsv}
        handleExportPdf={handleExportPdf}
      />

      {/* 4 KPI Cards */}
      <ReportMetrics figures={figures} loadingReport={loadingReport} />

      {/* 2-Column Charts Row */}
      <div className="wm-reports-chart-grid">
        <MovementChart displayMovement={displayMovement} maxBarValue={maxBarValue} />

        <CategoryBreakdown displayCategories={displayCategories} />
      </div>

      {/* Report Highlights */}
      <ReportPerformance figures={figures} />

      {/* Reports and Downloads */}
      <ReportDownloads
        handleExportPdf={handleExportPdf}
        displaySnapshots={displaySnapshots}
        handleExportCsv={handleExportCsv}
      />

      {!isRealMode && (
        <div className="wm-notice-strip">
          <WarehouseIcon name="alert" size={14} />
          <span>
            Warehouse report preview with illustrative data. Sign in with Real Mode to load live
            PostgreSQL analytics.
          </span>
        </div>
      )}

      {downloadModal && (
        <WarehouseConfirmModal
          title="Report Download Ready"
          description={`Prepared "${downloadModal}" for Central Warehouse (WH_001).`}
          badgeText="Export Complete"
          backLabel="Done"
          onClose={() => setDownloadModal(null)}
        />
      )}
    </div>
  )
}
