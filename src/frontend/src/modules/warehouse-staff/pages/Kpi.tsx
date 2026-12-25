import { KpiFilters } from '../components/kpi/KpiFilters'
import { StaffKpiScorecard } from '../components/kpi/StaffKpiScorecard'
import { KpiFloorCharts } from '../components/kpi/KpiFloorCharts'
import { KpiBenchmarks } from '../components/kpi/KpiBenchmarks'
import { KpiShiftAlerts } from '../components/kpi/KpiShiftAlerts'
import { KpiReportList } from '../components/kpi/KpiReportList'
import { KpiDetailsModal } from '../components/kpi/KpiDetailsModal'
import {
  filterKpis,
  reportOptions,
  staffFocusCodes,
  type KpiFilter,
} from '../components/kpi/staffKpi'
import { useMemo, useState } from 'react'
import {
  WarehouseStaffMetrics,
  WarehouseStaffPanel,
  WarehouseStaffTitle,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import { useRealKpiDashboard } from '../../warehouse/kpi/useRealKpiDashboard'
import type { WarehouseStaffPage } from '../types/warehouseStaffTypes'
import { formatKpiValue } from '../../warehouse/kpi/kpiCalculator'
import { deriveStaffKpiInputs } from '../../warehouse/kpi/kpiDataAdapters'
import {
  buildDemoDashboard,
  exportKpiReportCsv,
  exportKpiReportPdf,
  defaultKpiDefinitions,
} from '../../warehouse/kpi/kpiService'
import type {
  KpiCode,
  KpiComputedMetric,
  KpiDateFilter,
  KpiReportType,
} from '../../warehouse/kpi/kpiTypes'

type KpiTab = 'scorecard' | 'analytics' | 'targets' | 'alerts'

export function Kpi({
  navigate,
  authToken,
  onExpired,
}: {
  navigate: (p: WarehouseStaffPage) => void
  authToken?: string
  onExpired?: () => void
}) {
  const { profile, products, tasks, activities, exceptions, relocationTasks, isRealMode } =
    useWarehouseStaff()

  const [tab, setTab] = useState<KpiTab>('scorecard')
  const [filter, setFilter] = useState<KpiDateFilter>({
    preset: 'daily',
    customFrom: isRealMode ? '' : '2026-11-22',
    customTo: isRealMode ? '' : '2026-11-28',
    warehouseId: 'WH_001',
  })
  const [kpiFilter, setKpiFilter] = useState<KpiFilter>({
    scope: 'shift_focus',
    status: 'All',
    search: '',
  })
  const [reportType, setReportType] = useState<KpiReportType>('warehouse_kpi_performance')
  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>([])
  const [selectedMetric, setSelectedMetric] = useState<KpiComputedMetric | null>(null)
  const [exportNotice, setExportNotice] = useState<{ title: string; detail: string } | null>(null)

  const changeKpiFilter = (values: Partial<KpiFilter>) =>
    setKpiFilter((current) => ({ ...current, ...values }))

  const real = useRealKpiDashboard({ enabled: isRealMode, authToken, filter, onExpired })

  const demo = useMemo(() => {
    if (isRealMode) return null
    const data = deriveStaffKpiInputs(products, tasks, activities, exceptions, relocationTasks)
    return {
      inputs: data.inputs,
      dashboard: buildDemoDashboard(
        defaultKpiDefinitions,
        data.inputs,
        filter,
        data.nearExpiryBatches,
      ),
    }
  }, [isRealMode, products, tasks, activities, exceptions, relocationTasks, filter])
  const inputs = demo?.inputs

  const dashboard = isRealMode ? real.data : demo?.dashboard

  if (real.loading) return <p role="status">Loading warehouse KPIs…</p>
  if (real.error || !dashboard)
    return (
      <div className="ws-info-box" role="alert">
        {real.error || 'No KPI data received.'}
        <button className="ws-btn-secondary" onClick={real.reload}>
          Retry
        </button>
      </div>
    )

  const visibleMetrics = filterKpis(dashboard.metrics, kpiFilter)
  const availableReports = reportOptions.filter(
    (report) =>
      !isRealMode ||
      dashboard.trends.length > 0 ||
      !['stock_movement', 'wastage_and_shrinkage'].includes(report.value),
  )
  const cannotExport = isRealMode && (!dashboard.dataSourceAvailable || !visibleMetrics.length)
  const warehouseLabel = isRealMode ? dashboard.warehouseName : profile.facility
  const downloadReport = (type: KpiReportType) =>
    exportKpiReportCsv(type, visibleMetrics, dashboard.trends, inputs, warehouseLabel)
  const printReport = (type: KpiReportType) => {
    const opened = exportKpiReportPdf(type, visibleMetrics, dashboard.overallScore, warehouseLabel)
    if (!opened)
      setExportNotice({
        title: 'Print preview blocked',
        detail: 'Allow the print window and try again.',
      })
  }
  const activeAlerts = dashboard.alerts.filter((al) => !acknowledgedIds.includes(al.id))
  const shiftMetrics = dashboard.metrics.filter((m) => staffFocusCodes.has(m.definition.code))
  const findMetric = (code: KpiCode) => dashboard.metrics.find((m) => m.definition.code === code)
  const showValue = (metric?: KpiComputedMetric) =>
    metric ? formatKpiValue(metric.currentValue, metric.definition.unit) : '—'
  const accuracyMetric = findMetric('inventory_accuracy')
  const tabs: [KpiTab, string][] = [
    ['scorecard', `Floor KPI Cards (${visibleMetrics.length})`],
    ['analytics', 'Trends & Floor Charts (10)'],
    ['targets', 'Configured Benchmarks'],
    ['alerts', `Shift Alerts & Reports (${activeAlerts.length})`],
  ]

  return (
    <>
      <div className="ws-kpi-head-wrap">
        <WarehouseStaffTitle
          eyebrow="KPI PERFORMANCE"
          title="Warehouse Floor KPIs"
          description={
            isRealMode
              ? dashboard.warehouseName + ' · ' + dashboard.generatedAt
              : 'Shift performance, scanning & picking accuracy, bin space utilization and wastage metrics for ' +
                profile.assignedZones
          }
        >
          <div className="ws-kpi-export-actions">
            <select
              className="ws-kpi-select"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as KpiReportType)}
              aria-label="Select shift KPI report type"
            >
              {availableReports.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="ws-btn-secondary"
              disabled={cannotExport}
              onClick={() => {
                downloadReport(reportType)
                setExportNotice({
                  title: 'Shift KPI CSV prepared',
                  detail: `${reportOptions.find((r) => r.value === reportType)?.label} download requested.`,
                })
              }}
            >
              Export CSV
            </button>
            <button
              type="button"
              className="ws-btn-primary"
              disabled={cannotExport}
              onClick={() => printReport(reportType)}
            >
              Export PDF
            </button>
          </div>
        </WarehouseStaffTitle>
      </div>

      {real.rangeError && (
        <div className="ws-info-box" role="alert">
          {real.rangeError}
        </div>
      )}

      <KpiFilters
        filter={filter}
        setFilter={setFilter}
        scope={kpiFilter.scope}
        onScopeChange={(scope) => changeKpiFilter({ scope })}
        shiftCount={shiftMetrics.length}
        totalCount={dashboard.metrics.length}
      />

      {isRealMode && !dashboard.dataSourceAvailable && (
        <div className="ws-info-box">
          <span>ℹ</span>
          <div>
            <strong>Live Operational Sources Pending</strong>
            <p>
              Missing sources ({dashboard.missingSources.join(', ')}). Unavailable values are shown
              as dashes.
            </p>
          </div>
        </div>
      )}

      <WarehouseStaffMetrics
        cards={[
          {
            title: 'Warehouse Score',
            value: dashboard.overallScore === null ? '—' : `${dashboard.overallScore.toFixed(1)}%`,
            caption: `${shiftMetrics.filter((m) => m.status === 'target_achieved').length}/${shiftMetrics.length} shift KPIs on target`,
            accentColor: '#2472d4',
          },
          {
            title: 'Cycle Count Accuracy',
            value: showValue(accuracyMetric),
            caption: accuracyMetric
              ? 'Target ' + formatKpiValue(accuracyMetric.definition.targetValue, '%')
              : 'No target',
            accentColor: '#16a34a',
          },
          {
            title: 'Order Picking Accuracy',
            value: showValue(findMetric('picking_accuracy')),
            caption: `${tasks.filter((t) => t.status === 'Completed').length} of ${tasks.length} shift tasks completed`,
            accentColor: '#7c3aed',
          },
          {
            title: 'Shift Productivity',
            value: showValue(findMetric('warehouse_productivity')),
            caption: `${activeAlerts.length} active floor alert${activeAlerts.length === 1 ? '' : 's'}`,
            accentColor: activeAlerts.length > 0 ? '#ea580c' : '#0d9488',
          },
        ]}
      />

      <div className="ws-kpi-tabs-bar">
        {tabs.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`ws-kpi-tab-btn ${tab === value ? 'active' : ''}`}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'scorecard' && (
        <StaffKpiScorecard
          metrics={visibleMetrics}
          filter={kpiFilter}
          onFilterChange={changeKpiFilter}
          onInspect={setSelectedMetric}
        />
      )}
      {tab === 'analytics' &&
        (isRealMode && !dashboard.trends.length ? (
          <WarehouseStaffPanel title="Warehouse trends">
            <p>No historical trend series is available. See the KPI cards for current values.</p>
          </WarehouseStaffPanel>
        ) : (
          <KpiFloorCharts dashboard={dashboard} shiftMetrics={shiftMetrics} inputs={inputs} />
        ))}
      {tab === 'targets' && <KpiBenchmarks metrics={dashboard.metrics} />}
      {tab === 'alerts' && (
        <div className="ws-kpi-alerts-layout">
          <KpiShiftAlerts
            alerts={activeAlerts}
            onAcknowledge={(ids) => setAcknowledgedIds((current) => [...current, ...ids])}
            navigate={navigate}
          />
          <KpiReportList
            reports={availableReports}
            disabled={cannotExport}
            onDownload={downloadReport}
            onPrint={printReport}
          />
        </div>
      )}

      {selectedMetric && (
        <KpiDetailsModal metric={selectedMetric} onClose={() => setSelectedMetric(null)} />
      )}
      {exportNotice && (
        <WarehouseConfirmModal
          title={exportNotice.title}
          badgeText="KPI REPORT"
          description={exportNotice.detail}
          backLabel="Done"
          onClose={() => setExportNotice(null)}
          tone="green"
        />
      )}
    </>
  )
}
