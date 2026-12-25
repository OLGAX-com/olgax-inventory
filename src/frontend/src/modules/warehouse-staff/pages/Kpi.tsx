import { useEffect, useMemo, useState } from 'react'
import {
  WarehouseStaffMetrics,
  WarehouseStaffPanel,
  WarehouseStaffTitle,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { WarehouseStaffPage } from '../data/warehouseStaffStore'
import { formatKpiValue, formatLkr } from '../../warehouse/kpi/kpiCalculator'
import { deriveStaffKpiInputs } from '../../warehouse/kpi/kpiDataAdapters'
import {
  buildDemoDashboard,
  exportKpiReportCsv,
  exportKpiReportPdf,
  fetchRealKpiDashboard,
  loadSavedKpiDefinitions,
} from '../../warehouse/kpi/kpiService'
import type {
  KpiCode,
  KpiComputedMetric,
  KpiDateFilter,
  KpiPeriodPreset,
  KpiReportType,
  KpiStatus,
} from '../../warehouse/kpi/kpiTypes'

const staffFocusCodes = new Set<KpiCode>([
  'inventory_accuracy',
  'picking_accuracy',
  'receiving_accuracy',
  'space_utilization',
  'warehouse_productivity',
  'order_processing_time',
  'wastage_rate',
  'expiry_rate',
])

const statusPillMeta: Record<KpiStatus, { pillCls: string; label: string; barCls: string }> = {
  target_achieved: {
    pillCls: 'ws-pill--green',
    label: 'Target Achieved',
    barCls: 'ws-kpi-fill--green',
  },
  good: { pillCls: 'ws-pill--blue', label: 'Good', barCls: 'ws-kpi-fill--blue' },
  needs_improvement: {
    pillCls: 'ws-pill--amber',
    label: 'Needs Improvement',
    barCls: 'ws-kpi-fill--orange',
  },
  critical: { pillCls: 'ws-pill--red', label: 'Critical', barCls: 'ws-kpi-fill--red' },
  no_data: { pillCls: 'ws-pill--amber', label: 'No Data', barCls: 'ws-kpi-fill--muted' },
}

const reportOptions: { value: KpiReportType; label: string }[] = [
  { value: 'warehouse_kpi_performance', label: 'Shift KPI Performance' },
  { value: 'inventory_accuracy', label: 'Inventory Accuracy' },
  { value: 'stock_movement', label: 'Stock Movement' },
  { value: 'warehouse_productivity', label: 'Shift Productivity' },
  { value: 'wastage_and_shrinkage', label: 'Wastage & Shrinkage' },
  { value: 'supplier_delivery_performance', label: 'Supplier Delivery SLA' },
  { value: 'order_fulfillment', label: 'Order Fulfillment' },
  { value: 'warehouse_capacity_utilization', label: 'Space Utilization' },
]

function mapAlertToStaffPage(code: KpiCode): { page: WarehouseStaffPage; actionLabel: string } {
  switch (code) {
    case 'inventory_accuracy':
    case 'receiving_accuracy':
      return { page: 'scan', actionLabel: 'Open Barcode Scan' }
    case 'space_utilization':
    case 'dead_stock':
      return { page: 'locations', actionLabel: 'Inspect Zones & Bins' }
    case 'wastage_rate':
    case 'shrinkage_rate':
    case 'expiry_rate':
      return { page: 'exceptions', actionLabel: 'Open Exceptions' }
    default:
      return { page: 'sop', actionLabel: 'Review SOP Checklist' }
  }
}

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

  const [tab, setTab] = useState<'scorecard' | 'analytics' | 'targets' | 'alerts'>('scorecard')
  const [scope, setScope] = useState<'shift_focus' | 'all_warehouse'>('shift_focus')
  const [filter, setFilter] = useState<KpiDateFilter>({
    preset: 'daily',
    customFrom: isRealMode ? '' : '2026-11-22',
    customTo: isRealMode ? '' : '2026-11-28',
    warehouseId: 'WH_001',
  })
  const [statusFilter, setStatusFilter] = useState<'All' | KpiStatus>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [reportType, setReportType] = useState<KpiReportType>('warehouse_kpi_performance')
  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>([])
  const [selectedMetric, setSelectedMetric] = useState<KpiComputedMetric | null>(null)
  const [exportNotice, setExportNotice] = useState<{ title: string; detail: string } | null>(null)

  const filterKey = `${filter.preset}|${filter.warehouseId}|${filter.customFrom}|${filter.customTo}`
  const [resolvedKey, setResolvedKey] = useState('')
  const [realError, setRealError] = useState('')
  const [realData, setRealData] = useState<ReturnType<typeof buildDemoDashboard> | null>(null)
  const loading = isRealMode && resolvedKey !== filterKey

  const demo = useMemo(() => {
    if (isRealMode) return null
    const data = deriveStaffKpiInputs(products, tasks, activities, exceptions, relocationTasks)
    return {
      inputs: data.inputs,
      dashboard: buildDemoDashboard(
        loadSavedKpiDefinitions(),
        data.inputs,
        filter,
        data.nearExpiryBatches,
      ),
    }
  }, [isRealMode, products, tasks, activities, exceptions, relocationTasks, filter])
  const inputs = demo?.inputs

  const expiryWatchItems = useMemo(() => {
    const flagged = exceptions
      .filter((e) => e.type === 'Expired' || e.type === 'Near Expiry' || e.type === 'Damaged')
      .map((e) => ({
        key: e.id,
        sku: e.sku,
        name: e.product,
        batchCode: e.batch || 'N/A',
        statusText: e.type,
        tone: e.type === 'Expired' ? 'ws-pill--red' : 'ws-pill--amber',
        qty: e.qty,
      }))
    if (isRealMode || flagged.length > 0) return flagged
    return products.slice(0, 4).map((p) => ({
      key: p.sku,
      sku: p.sku,
      name: p.name,
      batchCode: p.batch,
      statusText: `Exp ${p.expiry}`,
      tone: 'ws-pill--blue',
      qty: p.stock,
    }))
  }, [isRealMode, exceptions, products])

  useEffect(() => {
    if (!isRealMode) return
    if (
      filter.preset === 'custom' &&
      filter.customFrom &&
      filter.customTo &&
      filter.customFrom > filter.customTo
    ) {
      return
    }
    let cancelled = false
    fetchRealKpiDashboard(authToken || '', filter, () => {
      if (!cancelled) onExpired?.()
    })
      .then((res) => {
        if (!cancelled) {
          if (res.mode !== 'real') throw new Error('Unexpected KPI data source.')
          setRealData(res)
          setRealError('')
          setResolvedKey(filterKey)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRealError(
            err instanceof Error ? err.message : 'Unable to reach Warehouse KPI backend.',
          )
          setResolvedKey(filterKey)
        }
      })
    return () => {
      cancelled = true
    }
  }, [authToken, filter, filterKey, isRealMode, onExpired])

  const dashboard = isRealMode ? realData : demo?.dashboard

  const visibleMetrics = useMemo(() => {
    if (!dashboard) return []
    return dashboard.metrics.filter((m) => {
      if (scope === 'shift_focus' && !staffFocusCodes.has(m.definition.code)) return false
      if (statusFilter !== 'All' && m.status !== statusFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        return (
          m.definition.name.toLowerCase().includes(q) ||
          m.definition.formulaText.toLowerCase().includes(q) ||
          m.definition.category.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [dashboard, scope, statusFilter, searchQuery])

  if (loading) return <p role="status">Loading warehouse KPIs…</p>
  if (realError || !dashboard)
    return (
      <div className="ws-info-box" role="alert">
        {realError || 'No KPI data received.'}
        <button
          className="ws-btn-secondary"
          onClick={() => {
            setResolvedKey('')
            setFilter({ ...filter })
          }}
        >
          Retry
        </button>
      </div>
    )

  const availableReports = reportOptions.filter(
    (report) =>
      !isRealMode ||
      dashboard.trends.length > 0 ||
      !['stock_movement', 'wastage_and_shrinkage'].includes(report.value),
  )
  const cannotExport = isRealMode && (!dashboard.dataSourceAvailable || !visibleMetrics.length)
  const warehouseLabel = isRealMode ? dashboard.warehouseName : profile.facility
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
  const pickAccuracy = dashboard.metrics.find((m) => m.definition.code === 'picking_accuracy')
  const accuracyMetric = dashboard.metrics.find((m) => m.definition.code === 'inventory_accuracy')
  const productivityMetric = dashboard.metrics.find(
    (m) => m.definition.code === 'warehouse_productivity',
  )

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
                exportKpiReportCsv(
                  reportType,
                  visibleMetrics,
                  dashboard.trends,
                  inputs,
                  warehouseLabel,
                )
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

      {/* Period & Scope Filters */}
      <div className="ws-kpi-filter-bar">
        <div className="ws-kpi-pill-group">
          {(
            ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'custom'] as KpiPeriodPreset[]
          ).map((p) => (
            <button
              key={p}
              type="button"
              className={`ws-kpi-period-btn ${filter.preset === p ? 'active' : ''}`}
              onClick={() => setFilter((prev) => ({ ...prev, preset: p }))}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>

        <div className="ws-kpi-scope-controls">
          {filter.preset === 'custom' && (
            <>
              <input
                type="date"
                className="ws-kpi-input"
                value={filter.customFrom}
                onChange={(e) => setFilter((prev) => ({ ...prev, customFrom: e.target.value }))}
                aria-label="Custom range start"
              />
              <span className="ws-kpi-muted-inline">to</span>
              <input
                type="date"
                className="ws-kpi-input"
                value={filter.customTo}
                onChange={(e) => setFilter((prev) => ({ ...prev, customTo: e.target.value }))}
                aria-label="Custom range end"
              />
            </>
          )}

          <select
            className="ws-kpi-select"
            value={scope}
            onChange={(e) => setScope(e.target.value as 'shift_focus' | 'all_warehouse')}
            aria-label="KPI view scope"
          >
            <option value="shift_focus">Staff Shift Focus KPIs ({shiftMetrics.length})</option>
            <option value="all_warehouse">All Warehouse KPIs ({dashboard.metrics.length})</option>
          </select>
        </div>
      </div>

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

      {/* Top 4 Staff Summary Cards matching Home & SOP aesthetic */}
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
            value: accuracyMetric
              ? formatKpiValue(accuracyMetric.currentValue, accuracyMetric.definition.unit)
              : '—',
            caption: accuracyMetric
              ? 'Target ' + formatKpiValue(accuracyMetric.definition.targetValue, '%')
              : 'No target',
            accentColor: '#16a34a',
          },
          {
            title: 'Order Picking Accuracy',
            value: pickAccuracy
              ? formatKpiValue(pickAccuracy.currentValue, pickAccuracy.definition.unit)
              : '—',
            caption: `${tasks.filter((t) => t.status === 'Completed').length} of ${tasks.length} shift tasks completed`,
            accentColor: '#7c3aed',
          },
          {
            title: 'Shift Productivity',
            value: productivityMetric
              ? formatKpiValue(productivityMetric.currentValue, productivityMetric.definition.unit)
              : '—',
            caption: `${activeAlerts.length} active floor alert${activeAlerts.length === 1 ? '' : 's'}`,
            accentColor: activeAlerts.length > 0 ? '#ea580c' : '#0d9488',
          },
        ]}
      />

      {/* Staff KPI Section Tabs */}
      <div className="ws-kpi-tabs-bar">
        <button
          type="button"
          className={`ws-kpi-tab-btn ${tab === 'scorecard' ? 'active' : ''}`}
          onClick={() => setTab('scorecard')}
        >
          Floor KPI Cards ({visibleMetrics.length})
        </button>
        <button
          type="button"
          className={`ws-kpi-tab-btn ${tab === 'analytics' ? 'active' : ''}`}
          onClick={() => setTab('analytics')}
        >
          Trends & Floor Charts (10)
        </button>
        <button
          type="button"
          className={`ws-kpi-tab-btn ${tab === 'targets' ? 'active' : ''}`}
          onClick={() => setTab('targets')}
        >
          Configured Benchmarks
        </button>
        <button
          type="button"
          className={`ws-kpi-tab-btn ${tab === 'alerts' ? 'active' : ''}`}
          onClick={() => setTab('alerts')}
        >
          Shift Alerts & Reports ({activeAlerts.length})
        </button>
      </div>

      {/* TAB 1: STAFF SCORECARD */}
      {tab === 'scorecard' && (
        <WarehouseStaffPanel
          title="Staff & Facility KPI Breakdown"
          description="Live figures derived from barcode scans, shift task completion, exception logs, bin relocations, and stock balances."
          extra={
            <div className="ws-kpi-legend">
              <span className="ws-pill ws-pill--green">Target Achieved</span>
              <span className="ws-pill ws-pill--blue">Good</span>
              <span className="ws-pill ws-pill--amber">Needs Improvement</span>
              <span className="ws-pill ws-pill--red">Critical</span>
            </div>
          }
        >
          <div className="ws-kpi-search-row">
            <input
              type="text"
              className="ws-kpi-input ws-kpi-input--grow"
              placeholder="Search KPI name, formula, or operational area…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <select
              className="ws-kpi-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | KpiStatus)}
              aria-label="Filter KPIs by status"
            >
              <option value="All">All performance statuses</option>
              <option value="target_achieved">Green · Target Achieved</option>
              <option value="good">Blue · Good</option>
              <option value="needs_improvement">Orange · Needs Improvement</option>
              <option value="critical">Red · Critical</option>
            </select>
          </div>

          {visibleMetrics.length === 0 ? (
            <div className="ws-info-box">
              <span>🔍</span>
              <div>
                <strong>No KPIs Match Filter</strong>
                <p>Clear your search query or switch scope to View All Warehouse KPIs.</p>
              </div>
            </div>
          ) : (
            <div className="ws-kpi-cards-grid">
              {visibleMetrics.map((m) => {
                const meta = statusPillMeta[m.status]
                const widthPct = Math.min(100, Math.max(0, m.achievementPct ?? 0))
                return (
                  <article key={m.definition.id} className="ws-kpi-card">
                    <div className="ws-kpi-card-top">
                      <div>
                        <span className="ws-kpi-cat-tag">{m.definition.category}</span>
                        <h3>{m.definition.name}</h3>
                      </div>
                      <span className={`ws-pill ${meta.pillCls}`}>{meta.label}</span>
                    </div>

                    <div className="ws-kpi-card-val-row">
                      <div>
                        <strong className="ws-kpi-big-num">
                          {formatKpiValue(m.currentValue, m.definition.unit)}
                        </strong>
                        <small className="ws-kpi-sub-meta">
                          Target: {formatKpiValue(m.definition.targetValue, m.definition.unit)}
                          {m.definition.direction === 'lower_is_better' ? ' (Lower is better)' : ''}
                        </small>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <strong style={{ fontSize: '15px', color: 'var(--ws-fg)' }}>
                          {m.achievementPct === null ? '—' : `${m.achievementPct.toFixed(1)}%`}
                        </strong>
                        <small className="ws-kpi-sub-meta">Achievement</small>
                      </div>
                    </div>

                    <div className="ws-kpi-progress-track">
                      <div
                        className={`ws-kpi-progress-fill ${meta.barCls}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>

                    <div className="ws-kpi-delta-row">
                      <span>
                        Prev: {formatKpiValue(m.definition.previousValue, m.definition.unit)}
                      </span>
                      <span
                        className={
                          m.deltaImproved === null
                            ? ''
                            : m.deltaImproved
                              ? 'ws-kpi-delta-good'
                              : 'ws-kpi-delta-bad'
                        }
                      >
                        {m.deltaValue === null
                          ? 'No baseline delta'
                          : `${m.deltaValue > 0 ? '+' : ''}${m.deltaValue.toFixed(2)} ${m.definition.unit} (${m.deltaImproved ? 'Improved' : 'Declined'})`}
                      </span>
                    </div>

                    <div className="ws-kpi-formula">
                      <strong>Formula:</strong> {m.definition.formulaText}
                    </div>

                    <div className="ws-kpi-card-footer">
                      <small>Updated {m.definition.lastUpdated}</small>
                      <button
                        type="button"
                        className="ws-btn-secondary ws-kpi-xs-btn"
                        onClick={() => setSelectedMetric(m)}
                      >
                        Inspect Breakdown
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </WarehouseStaffPanel>
      )}

      {/* TAB 2: ANALYTICS & FLOOR CHARTS */}
      {tab === 'analytics' && isRealMode && !dashboard.trends.length && (
        <WarehouseStaffPanel title="Warehouse trends">
          <p>No historical trend series is available. See the KPI cards for current values.</p>
        </WarehouseStaffPanel>
      )}
      {tab === 'analytics' && (!isRealMode || dashboard.trends.length > 0) && (
        <div className="ws-kpi-charts-grid">
          <WarehouseStaffPanel
            title="1. Warehouse Performance Trend"
            description="Overall weighted KPI score across selected dates"
          >
            <div className="ws-kpi-bars-row">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="ws-kpi-bar-col">
                  <div className="ws-kpi-bar-well">
                    <div
                      className="ws-kpi-bar-colfill ws-kpi-bar--blue"
                      style={{ height: `${pt.overallScore}%` }}
                    />
                  </div>
                  <strong>{pt.overallScore}%</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="2. Actual vs Target (Shift KPIs)"
            description="Progress toward daily & monthly targets"
          >
            <div className="ws-kpi-horiz-list">
              {shiftMetrics.slice(0, 6).map((m) => (
                <div key={m.definition.id} className="ws-kpi-horiz-item">
                  <div className="ws-kpi-horiz-head">
                    <span>{m.definition.name}</span>
                    <strong>
                      {formatKpiValue(m.currentValue, m.definition.unit)} /{' '}
                      {formatKpiValue(m.definition.targetValue, m.definition.unit)}
                    </strong>
                  </div>
                  <div className="ws-kpi-progress-track">
                    <div
                      className={`ws-kpi-progress-fill ${statusPillMeta[m.status].barCls}`}
                      style={{ width: `${Math.min(100, m.achievementPct ?? 0)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="3. Inventory Accuracy Trend"
            description="Cycle count verification vs ledger balance (%)"
          >
            <div className="ws-kpi-bars-row">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="ws-kpi-bar-col">
                  <div className="ws-kpi-bar-well">
                    <div
                      className="ws-kpi-bar-colfill ws-kpi-bar--teal"
                      style={{ height: `${pt.inventoryAccuracy}%` }}
                    />
                  </div>
                  <strong>{pt.inventoryAccuracy}%</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="4. Inbound vs Dispatched Units"
            description="Floor put-away & outbound fulfillment volume"
          >
            <div className="ws-kpi-bars-row">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="ws-kpi-bar-col">
                  <div className="ws-kpi-pair-well">
                    <div
                      className="ws-kpi-bar-colfill ws-kpi-bar--blue"
                      style={{
                        height: `${Math.min(100, Math.round((pt.receivedUnits / 2600) * 100))}%`,
                        width: '10px',
                      }}
                      title={`Inbound: ${pt.receivedUnits}`}
                    />
                    <div
                      className="ws-kpi-bar-colfill ws-kpi-bar--green"
                      style={{
                        height: `${Math.min(100, Math.round((pt.dispatchedUnits / 2600) * 100))}%`,
                        width: '10px',
                      }}
                      title={`Dispatched: ${pt.dispatchedUnits}`}
                    />
                  </div>
                  <strong>{pt.dispatchedUnits}</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="5. Wastage & Damaged Stock"
            description="LKR wastage impact recorded on the floor"
          >
            <div className="ws-kpi-horiz-list">
              {dashboard.trends.map((pt) => {
                const wastagePct = inputs
                  ? (pt.wastageLkr / Math.max(1, inputs.totalHandledInventoryValueLkr)) * 100
                  : null
                return (
                  <div key={pt.label} className="ws-kpi-horiz-item">
                    <div className="ws-kpi-horiz-head">
                      <span>
                        {pt.label}
                        {wastagePct !== null &&
                          ' · ' + wastagePct.toFixed(2) + '% of handled stock'}
                      </span>
                      <strong>{formatLkr(pt.wastageLkr)}</strong>
                    </div>
                    <div className="ws-kpi-progress-track">
                      <div
                        className="ws-kpi-progress-fill ws-kpi-fill--orange"
                        style={{
                          width: `${Math.min(100, Math.round((pt.wastageLkr / 50000) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="6. Expired & Near-Expiry Shelf Monitor"
            description="Batch watch inside Cold & Dry bays"
          >
            {isRealMode && !dashboard.dataSourceAvailable ? (
              <div className="ws-info-box">
                <span>ℹ</span>
                <div>
                  <strong>Batch Expiry Source Pending</strong>
                  <p>
                    Live shelf expiry batch telemetry will appear once inventory batch tables are
                    connected.
                  </p>
                </div>
              </div>
            ) : (
              <div className="ws-table-container">
                <table className="ws-table">
                  <thead>
                    <tr>
                      <th>SKU / Product</th>
                      <th>Batch</th>
                      <th>Flag / Expiry</th>
                      <th>Qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expiryWatchItems.map((b) => (
                      <tr key={b.key}>
                        <td>
                          <strong>{b.sku}</strong> · {b.name}
                        </td>
                        <td>{b.batchCode}</td>
                        <td>
                          <span className={`ws-pill ${b.tone}`}>{b.statusText}</span>
                        </td>
                        <td>{b.qty} units</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="7. Warehouse Space Utilization"
            description="Bay occupancy across active floor zones"
          >
            <div className="ws-kpi-bars-row">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="ws-kpi-bar-col">
                  <div className="ws-kpi-bar-well">
                    <div
                      className="ws-kpi-bar-colfill ws-kpi-bar--purple"
                      style={{ height: `${pt.spaceUtilization}%` }}
                    />
                  </div>
                  <strong>{pt.spaceUtilization}%</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="8. Supplier Delivery SLA Trend"
            description="Receiving docks on-time PO arrivals"
          >
            <div className="ws-kpi-bars-row">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="ws-kpi-bar-col">
                  <div className="ws-kpi-bar-well">
                    <div
                      className="ws-kpi-bar-colfill ws-kpi-bar--green"
                      style={{ height: `${pt.supplierOnTime}%` }}
                    />
                  </div>
                  <strong>{pt.supplierOnTime}%</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="9. Order Fulfillment Trend"
            description="Orders picked & packed completely"
          >
            <div className="ws-kpi-bars-row">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="ws-kpi-bar-col">
                  <div className="ws-kpi-bar-well">
                    <div
                      className="ws-kpi-bar-colfill ws-kpi-bar--blue"
                      style={{ height: `${pt.orderFulfillment}%` }}
                    />
                  </div>
                  <strong>{pt.orderFulfillment}%</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="10. Shift Productivity Trend"
            description="Processed orders per labor hour"
          >
            <div className="ws-kpi-bars-row">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="ws-kpi-bar-col">
                  <div className="ws-kpi-bar-well">
                    <div
                      className="ws-kpi-bar-colfill ws-kpi-bar--teal"
                      style={{
                        height: `${Math.min(100, Math.round((pt.productivity / 25) * 100))}%`,
                      }}
                    />
                  </div>
                  <strong>{pt.productivity}</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </WarehouseStaffPanel>
        </div>
      )}

      {/* TAB 3: CONFIGURED TARGET BENCHMARKS (Role-scoped reference for Staff) */}
      {tab === 'targets' && (
        <WarehouseStaffPanel
          title="Active Warehouse KPI Benchmarks & Thresholds"
          description="Target thresholds configured by Warehouse Management for shift & facility performance."
        >
          <div className="ws-table-container">
            <table className="ws-table">
              <thead>
                <tr>
                  <th>KPI</th>
                  <th>Category</th>
                  <th>Target</th>
                  <th>Good (Blue)</th>
                  <th>Warning (Orange)</th>
                  <th>Weight</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {dashboard.metrics.map((m) => (
                  <tr key={m.definition.id}>
                    <td>
                      <strong>{m.definition.name}</strong>
                      <div className="ws-kpi-table-sub">{m.definition.formulaText}</div>
                    </td>
                    <td>{m.definition.category}</td>
                    <td>
                      <strong>{formatKpiValue(m.definition.targetValue, m.definition.unit)}</strong>
                    </td>
                    <td>{formatKpiValue(m.definition.thresholds.good, m.definition.unit)}</td>
                    <td>{formatKpiValue(m.definition.thresholds.warning, m.definition.unit)}</td>
                    <td>{m.definition.weight}%</td>
                    <td>
                      <span className={`ws-pill ${statusPillMeta[m.status].pillCls}`}>
                        {statusPillMeta[m.status].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ws-info-box" style={{ marginTop: '14px' }}>
            <span>🔒</span>
            <div>
              <strong>Role-Based Target Governance</strong>
              <p>
                Warehouse Staff monitor real-time floor targets and alerts. Target edits, weights,
                and KPI creation require Warehouse Manager or Administrator privileges.
              </p>
            </div>
          </div>
        </WarehouseStaffPanel>
      )}

      {/* TAB 4: ALERTS & STAFF EXPORTS */}
      {tab === 'alerts' && (
        <div className="ws-kpi-alerts-layout">
          <WarehouseStaffPanel
            title="Smart Operational Alerts"
            description="Triggered automatically when shelf accuracy, expiry, space, wastage, or dispatch thresholds drift."
            extra={
              !isRealMode && activeAlerts.length > 0 ? (
                <button
                  type="button"
                  className="ws-btn-secondary ws-kpi-xs-btn"
                  onClick={() => setAcknowledgedIds(dashboard.alerts.map((a) => a.id))}
                >
                  Acknowledge All
                </button>
              ) : undefined
            }
          >
            {activeAlerts.length === 0 ? (
              <div className="ws-info-box">
                <span>✓</span>
                <div>
                  <strong>No Active Shift Alerts</strong>
                  <p>
                    {isRealMode
                      ? 'No KPI alerts returned.'
                      : 'All monitored warehouse thresholds are currently clear or acknowledged.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="ws-kpi-alert-list">
                {activeAlerts.map((al) => {
                  const dest = mapAlertToStaffPage(al.kpiCode)
                  return (
                    <div key={al.id} className="ws-kpi-alert-card">
                      <div className="ws-kpi-alert-top">
                        <span
                          className={`ws-pill ${al.severity === 'critical' ? 'ws-pill--red' : 'ws-pill--amber'}`}
                        >
                          {al.severity === 'critical' ? 'Critical Breach' : 'Threshold Warning'}
                        </span>
                        <small>{al.triggeredAt}</small>
                      </div>
                      <strong>{al.title}</strong>
                      <p>{al.detail}</p>
                      <div className="ws-kpi-alert-actions">
                        {!isRealMode && (
                          <button
                            type="button"
                            className="ws-btn-secondary ws-kpi-xs-btn"
                            onClick={() => setAcknowledgedIds((prev) => [...prev, al.id])}
                          >
                            Acknowledge
                          </button>
                        )}
                        <button
                          type="button"
                          className="ws-btn-primary ws-kpi-xs-btn"
                          onClick={() => navigate(dest.page)}
                        >
                          {dest.actionLabel} →
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </WarehouseStaffPanel>

          <WarehouseStaffPanel
            title="Shift & Warehouse KPI Exports"
            description="Download CSV data sheets or formatted PDF executive briefings."
          >
            <div className="ws-kpi-alert-list">
              {availableReports.map((rep) => (
                <div key={rep.value} className="ws-kpi-report-row">
                  <div>
                    <strong>{rep.label}</strong>
                    <small>
                      {profile.facility} · {profile.shift}
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="ws-btn-secondary ws-kpi-xs-btn"
                      disabled={cannotExport}
                      onClick={() =>
                        exportKpiReportCsv(
                          rep.value,
                          visibleMetrics,
                          dashboard.trends,
                          inputs,
                          warehouseLabel,
                        )
                      }
                    >
                      CSV
                    </button>
                    <button
                      type="button"
                      className="ws-btn-primary ws-kpi-xs-btn"
                      disabled={cannotExport}
                      onClick={() => printReport(rep.value)}
                    >
                      PDF
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </WarehouseStaffPanel>
        </div>
      )}

      {selectedMetric && (
        <WarehouseConfirmModal
          title={selectedMetric.definition.name}
          badgeText="SHIFT KPI DETAIL"
          description={selectedMetric.definition.formulaText}
          summaryTitle="CURRENT PERIOD BREAKDOWN"
          summaryBadge={statusPillMeta[selectedMetric.status].label}
          details={
            <>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Current Value</span>
                <strong>
                  {formatKpiValue(selectedMetric.currentValue, selectedMetric.definition.unit)}
                </strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Configured Target</span>
                <strong>
                  {formatKpiValue(
                    selectedMetric.definition.targetValue,
                    selectedMetric.definition.unit,
                  )}
                </strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Previous Period</span>
                <strong>
                  {formatKpiValue(
                    selectedMetric.definition.previousValue,
                    selectedMetric.definition.unit,
                  )}
                </strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Achievement %</span>
                <strong>
                  {selectedMetric.achievementPct === null
                    ? '—'
                    : `${selectedMetric.achievementPct.toFixed(1)}%`}
                </strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Assigned Zone</span>
                <strong>{profile.assignedZones}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Last Updated</span>
                <strong>{selectedMetric.definition.lastUpdated}</strong>
              </div>
            </>
          }
          backLabel="Back to Floor KPIs"
          onClose={() => setSelectedMetric(null)}
          tone={selectedMetric.status === 'critical' ? 'amber' : 'blue'}
        />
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
