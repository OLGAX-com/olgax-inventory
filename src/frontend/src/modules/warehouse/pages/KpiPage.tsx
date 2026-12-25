import { useEffect, useMemo, useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { useWarehouse, type WarehousePage } from '../data/warehouseStore'
import { deriveManagerKpiInputs } from '../kpi/kpiDataAdapters'
import { formatKpiValue, formatLkr } from '../kpi/kpiCalculator'
import {
  buildDemoDashboard,
  exportKpiReportCsv,
  exportKpiReportPdf,
  fetchRealKpiDashboard,
  loadSavedKpiDefinitions,
  saveKpiDefinitions,
} from '../kpi/kpiService'
import type {
  KpiCategory,
  KpiComputedMetric,
  KpiDateFilter,
  KpiDefinition,
  KpiPeriodPreset,
  KpiReportType,
  KpiStatus,
} from '../kpi/kpiTypes'

const statusBadgeMap: Record<KpiStatus, { cls: string; dot: string; label: string }> = {
  target_achieved: { cls: 'wm-kpi-badge--green', dot: '#16a34a', label: 'Target Achieved' },
  good: { cls: 'wm-kpi-badge--blue', dot: '#2563eb', label: 'Good' },
  needs_improvement: { cls: 'wm-kpi-badge--orange', dot: '#d97706', label: 'Needs Improvement' },
  critical: { cls: 'wm-kpi-badge--red', dot: '#dc2626', label: 'Critical' },
  no_data: { cls: 'wm-kpi-badge--muted', dot: '#94a3b8', label: 'No Source Data' },
}

const reportOptions: { value: KpiReportType; label: string }[] = [
  { value: 'warehouse_kpi_performance', label: 'Warehouse KPI Performance' },
  { value: 'inventory_accuracy', label: 'Inventory Accuracy' },
  { value: 'stock_movement', label: 'Stock Movement' },
  { value: 'warehouse_productivity', label: 'Warehouse Productivity' },
  { value: 'wastage_and_shrinkage', label: 'Wastage & Shrinkage' },
  { value: 'supplier_delivery_performance', label: 'Supplier Delivery Performance' },
  { value: 'order_fulfillment', label: 'Order Fulfillment' },
  { value: 'warehouse_capacity_utilization', label: 'Warehouse Capacity Utilization' },
]

export function KpiPage({
  onNavigate,
  authToken,
  onExpired,
}: {
  onNavigate: (p: WarehousePage) => void
  authToken?: string
  onExpired?: () => void
}) {
  const {
    products,
    requests,
    adjustments,
    zones,
    exceptions,
    kpiRevisionRequests,
    createKpiRevisionRequest,
    isRealMode,
  } = useWarehouse()

  const [activeTab, setActiveTab] = useState<'scorecard' | 'analytics' | 'targets' | 'alerts'>(
    'scorecard',
  )
  const [selectedDepartment, setSelectedDepartment] = useState<'All' | string>('All')
  const [filter, setFilter] = useState<KpiDateFilter>({
    preset: 'monthly',
    customFrom: isRealMode ? '' : '2026-11-01',
    customTo: isRealMode ? '' : '2026-11-28',
    warehouseId: 'WH_001',
  })
  const [categoryFilter, setCategoryFilter] = useState<'All' | KpiCategory>('All')
  const [statusFilter, setStatusFilter] = useState<'All' | KpiStatus>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [reportType, setReportType] = useState<KpiReportType>('warehouse_kpi_performance')

  const [definitions] = useState<KpiDefinition[]>(() =>
    isRealMode ? [] : loadSavedKpiDefinitions(),
  )
  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>([])
  const [editingKpi, setEditingKpi] = useState<KpiDefinition | null>(null)
  const [revisionTargetInput, setRevisionTargetInput] = useState('')
  const [revisionReason, setRevisionReason] = useState(
    isRealMode ? '' : 'Operational adjustment after recent warehouse audit cycle.',
  )
  const [submittingRevision, setSubmittingRevision] = useState(false)
  const openRevision = (definition: KpiDefinition) => {
    if (isRealMode) {
      setRevisionTargetInput(String(definition.targetValue))
      setRevisionReason('')
    }
    setEditingKpi(definition)
  }
  const validRevision =
    revisionReason.trim() &&
    revisionTargetInput.trim() &&
    Number.isFinite(Number(revisionTargetInput)) &&
    Number(revisionTargetInput) >= 0 &&
    (editingKpi?.unit !== '%' || Number(revisionTargetInput) <= 100)
  const [notice, setNotice] = useState<{ title: string; desc: string } | null>(null)

  // Real-mode state (keyed by filter so loading is derived without synchronous setState in useEffect)
  const [retry, setRetry] = useState(0)
  const filterKey = `${retry}|${filter.preset}|${filter.warehouseId}|${filter.customFrom}|${filter.customTo}`
  const [resolvedKey, setResolvedKey] = useState('')
  const [realError, setRealError] = useState('')
  const [realData, setRealData] = useState<ReturnType<typeof buildDemoDashboard> | null>(null)
  const loading = isRealMode && resolvedKey !== filterKey

  const selectedZone = useMemo(() => {
    if (selectedDepartment === 'All') return null
    return zones.find((z) => z.id === selectedDepartment) || null
  }, [zones, selectedDepartment])

  const demo = useMemo(() => {
    if (isRealMode) return null
    if (!selectedZone) {
      return deriveManagerKpiInputs(products, requests, adjustments, zones, exceptions)
    }
    const deptProducts = products.filter(
      (p) => p.zone === selectedZone.code || p.category === selectedZone.category,
    )
    const activeProducts = deptProducts.length > 0 ? deptProducts : products
    const deptAdjustments = adjustments.filter(
      (a) =>
        a.location.toLowerCase().includes(selectedZone.code.toLowerCase()) ||
        a.location.toLowerCase().includes(selectedZone.name.split('·')[0].trim().toLowerCase()),
    )
    const deptExceptions = exceptions.filter((e) => e.zone === selectedZone.code)
    return deriveManagerKpiInputs(
      activeProducts,
      requests,
      deptAdjustments,
      [selectedZone],
      deptExceptions,
    )
  }, [isRealMode, selectedZone, products, requests, adjustments, zones, exceptions])

  useEffect(() => {
    if (!isRealMode) saveKpiDefinitions(definitions)
  }, [isRealMode, definitions])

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
          setRealData(res)
          setRealError('')
          setResolvedKey(filterKey)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRealError(
            err instanceof Error ? err.message : 'Unable to load KPI data from backend API.',
          )
          setResolvedKey(filterKey)
        }
      })
    return () => {
      cancelled = true
    }
  }, [authToken, filter, filterKey, isRealMode, onExpired])

  const inputs = demo?.inputs
  const dashboard = useMemo(
    () =>
      demo
        ? buildDemoDashboard(definitions, demo.inputs, filter, demo.nearExpiryBatches)
        : realData,
    [demo, realData, definitions, filter],
  )

  const filteredMetrics = useMemo(() => {
    return (dashboard?.metrics ?? []).filter((m) => {
      const mCat = categoryFilter === 'All' || m.definition.category === categoryFilter
      const mStat = statusFilter === 'All' || m.status === statusFilter
      const q = searchQuery.trim().toLowerCase()
      const mSearch =
        q === '' ||
        m.definition.name.toLowerCase().includes(q) ||
        m.definition.formulaText.toLowerCase().includes(q) ||
        m.definition.description.toLowerCase().includes(q)
      return mCat && mStat && mSearch
    })
  }, [dashboard, categoryFilter, statusFilter, searchQuery])

  if (loading)
    return (
      <p className="wm-notice-strip" role="status">
        Loading warehouse KPIs…
      </p>
    )
  if (!dashboard || realError)
    return (
      <div className="wm-notice-strip" role="alert">
        {realError || 'Warehouse KPIs are unavailable.'}
        <button type="button" onClick={() => setRetry((n) => n + 1)}>
          Retry
        </button>
      </div>
    )
  const availableReports =
    !isRealMode || dashboard.trends.length > 0
      ? reportOptions
      : reportOptions.filter(
          (option) => !['stock_movement', 'wastage_and_shrinkage'].includes(option.value),
        )
  const activeAlerts = dashboard.alerts.filter((a) => !acknowledgedIds.includes(a.id))
  const achievedCount = dashboard.metrics.filter((m) => m.status === 'target_achieved').length
  const attentionCount = dashboard.metrics.filter(
    (m) => m.status === 'needs_improvement' || m.status === 'critical',
  ).length

  const handleExportCsv = () => {
    exportKpiReportCsv(
      reportType,
      dashboard.metrics,
      dashboard.trends,
      inputs,
      dashboard.warehouseName,
    )
    setNotice({
      title: 'KPI CSV Report Downloaded',
      desc: `Exported ${reportOptions.find((r) => r.value === reportType)?.label} CSV for ${dashboard.warehouseName}.`,
    })
  }

  const handleExportPdf = () => {
    const ok = exportKpiReportPdf(
      reportType,
      dashboard.metrics,
      dashboard.overallScore,
      dashboard.warehouseName,
    )
    if (!ok) {
      setNotice({
        title: 'Pop-up Blocked for Print/PDF',
        desc: 'Please allow pop-ups in your browser to generate the printable PDF KPI report.',
      })
    }
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-breadcrumb-bar">
        <span className="wm-breadcrumb-left">
          <WarehouseIcon name="kpi" size={14} />
          AUREVIX Central Warehouse · KPI Management
        </span>
        <span className="wm-breadcrumb-right">
          {!isRealMode ? 'Demo Calculation Engine (Live State)' : 'Real Backend API Mode'}
        </span>
      </div>

      {/* Header + Report Controls */}
      <div className="wm-page-header">
        <div>
          <h2>Warehouse KPIs</h2>
          <p>
            Track warehouse accuracy, fulfillment, wastage, supplier SLA, space utilization and
            weighted target achievement.
          </p>
        </div>

        <div className="wm-page-header-actions" style={{ flexWrap: 'wrap' }}>
          <select
            className="wm-select"
            style={{ width: '215px' }}
            value={reportType}
            onChange={(e) => setReportType(e.target.value as KpiReportType)}
            aria-label="Select KPI report type"
          >
            {availableReports.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button type="button" className="wm-btn wm-btn--outline" onClick={handleExportCsv}>
            <WarehouseIcon name="download" size={15} />
            <span>Export CSV</span>
          </button>
          <button type="button" className="wm-btn wm-btn--primary" onClick={handleExportPdf}>
            <WarehouseIcon name="request" size={15} />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      <section className="wm-card" style={{ padding: '16px 20px' }}>
        <div className="wm-kpi-filter-row">
          <div className="wm-pill-tabs">
            {(
              ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'custom'] as KpiPeriodPreset[]
            ).map((p) => (
              <button
                key={p}
                type="button"
                className={`wm-pill-tab ${filter.preset === p ? 'active' : ''}`}
                onClick={() => setFilter((prev) => ({ ...prev, preset: p }))}
              >
                {p.charAt(0).toUpperCase() + p.slice(1)}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {filter.preset === 'custom' && (
              <>
                <input
                  type="date"
                  className="wm-input"
                  style={{ width: '148px' }}
                  value={filter.customFrom}
                  onChange={(e) => setFilter((prev) => ({ ...prev, customFrom: e.target.value }))}
                  aria-label="Custom start date"
                />
                <span className="wm-td-muted">to</span>
                <input
                  type="date"
                  className="wm-input"
                  style={{ width: '148px' }}
                  value={filter.customTo}
                  onChange={(e) => setFilter((prev) => ({ ...prev, customTo: e.target.value }))}
                  aria-label="Custom end date"
                />
              </>
            )}

            {isRealMode && (
              <button
                type="button"
                className="wm-btn wm-btn--outline wm-btn--sm"
                onClick={() => setRetry((n) => n + 1)}
              >
                Refresh KPIs
              </button>
            )}

            {/* Single Warehouse Indicator (Fixed Central Warehouse WH_001 - No multi-warehouse dropdown) */}
            <div
              className="wm-single-warehouse-tag"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '7px 14px',
                borderRadius: '8px',
                background: 'var(--wm-card-bg)',
                border: '1px solid var(--wm-border)',
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--wm-text)',
              }}
              title="AUREVIX Central Warehouse (WH_001)"
            >
              <WarehouseIcon name="home" size={15} />
              <span>Central Warehouse (WH_001)</span>
              <span
                className="wm-status-pill wm-status-pill--approved"
                style={{ fontSize: '11px', padding: '2px 8px' }}
              >
                Single Facility Scope
              </span>
            </div>
          </div>
        </div>

        {/* Department-wise KPI Performance Filter (10 Departments + All) */}
        <div
          style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--wm-border)' }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '10px',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <WarehouseIcon name="filter" size={14} className="wm-td-muted" />
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: 'var(--wm-text)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Department-wise KPI Evaluation
              </span>
            </div>
            <span style={{ fontSize: '12px', color: 'var(--wm-muted)' }}>
              {zones.length > 0
                ? `${zones.length} Warehouse Departments`
                : '10 Warehouse Departments'}{' '}
              · Filter KPIs individually or across entire warehouse
            </span>
          </div>

          <div className="wm-dept-kpi-pills-row">
            <button
              type="button"
              className={`wm-dept-pill ${selectedDepartment === 'All' ? 'active' : ''}`}
              onClick={() => setSelectedDepartment('All')}
            >
              All Departments (Central Overall)
            </button>
            {zones.map((z) => (
              <button
                key={z.id}
                type="button"
                className={`wm-dept-pill ${selectedDepartment === z.id ? 'active' : ''}`}
                onClick={() => setSelectedDepartment(z.id)}
              >
                {z.name.split('·')[0].trim()} · {z.category}
              </button>
            ))}
          </div>

          {selectedZone && (
            <div className="wm-dept-active-strip wm-fade-in" style={{ marginTop: '12px' }}>
              <div className="wm-dept-active-head">
                <div className="wm-dept-active-main">
                  <span className="wm-dept-zone-badge">{selectedZone.code}</span>
                  <div className="wm-dept-active-copy">
                    <strong>
                      {selectedZone.emoji ? `${selectedZone.emoji} ` : ''}
                      {selectedZone.name} — Department Performance Scorecard
                    </strong>
                    <small>
                      {selectedZone.description} · Category: {selectedZone.category}
                    </small>
                  </div>
                </div>
                <span
                  className={`wm-status-pill ${
                    selectedZone.status === 'Critical'
                      ? 'wm-status-pill--error'
                      : selectedZone.status === 'Near Capacity'
                        ? 'wm-status-pill--warning'
                        : 'wm-status-pill--active'
                  }`}
                >
                  {selectedZone.status}
                </span>
              </div>
              <div className="wm-dept-active-stats">
                <div className="wm-dept-stat-item">
                  <span>Capacity</span>
                  <strong>
                    {selectedZone.occupiedPallets} / {selectedZone.totalCapacity} pallets (
                    {selectedZone.capacityPercent}%)
                  </strong>
                </div>
                <div className="wm-dept-stat-item">
                  <span>Temperature</span>
                  <strong>{selectedZone.temperature}</strong>
                </div>
                <div className="wm-dept-stat-item">
                  <span>Assigned Staff</span>
                  <strong>{selectedZone.assignedStaff}</strong>
                </div>
                <div className="wm-dept-stat-item">
                  <span>Aisles</span>
                  <strong>{selectedZone.aisles}</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
      {isRealMode && !loading && !dashboard.dataSourceAvailable && (
        <div className="wm-notice-strip wm-notice-strip--blue">
          <WarehouseIcon name="alert" size={16} />
          <span>
            Live operational sources pending integration ({dashboard.missingSources.join(', ')}).
            Production KPI values are not fabricated.
          </span>
        </div>
      )}

      {/* Top 4 Executive Summary Cards */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">
              {selectedZone
                ? `${selectedZone.name.split('·')[0].trim()} Department Score`
                : 'Overall Warehouse Score'}
            </span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="kpi" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {dashboard.overallScore === null ? '—' : `${dashboard.overallScore.toFixed(1)}%`}
            </span>
          </div>
          <span className="wm-metric-foot">
            {selectedZone
              ? `Evaluated across ${selectedZone.category} department metrics`
              : `Weighted score across ${dashboard.metrics.filter((m) => m.definition.active).length} active KPIs`}
          </span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Targets Achieved</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="check" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String(achievedCount).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">
            {selectedZone
              ? `${selectedZone.code} metrics meeting benchmark target`
              : 'KPIs meeting or exceeding configured target'}
          </span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Needs Attention</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="exceptions" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String(attentionCount).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">
            {selectedZone
              ? `${selectedZone.code} metrics requiring improvement`
              : 'Orange or Critical status requiring action'}
          </span>
        </div>

        <button
          type="button"
          className="wm-metric-card wm-metric-card--red wm-metric-card--clickable"
          onClick={() => setActiveTab('alerts')}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">Smart KPI Alerts</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--red">
              <WarehouseIcon name="bell" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String(activeAlerts.length).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">Click to review triggered threshold alerts</span>
        </button>
      </div>

      {/* Main Navigation Tabs */}
      <div className="wm-sop-tabs-bar">
        <button
          type="button"
          className={`wm-sop-tab-btn ${activeTab === 'scorecard' ? 'active' : ''}`}
          onClick={() => setActiveTab('scorecard')}
        >
          KPI Scorecard ({dashboard.metrics.length})
        </button>
        <button
          type="button"
          className={`wm-sop-tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          {isRealMode ? 'Analytics & Charts' : 'Analytics & Charts (10)'}
        </button>
        <button
          type="button"
          className={`wm-sop-tab-btn ${activeTab === 'targets' ? 'active' : ''}`}
          onClick={() => setActiveTab('targets')}
        >
          Target Management
        </button>
        <button
          type="button"
          className={`wm-sop-tab-btn ${activeTab === 'alerts' ? 'active' : ''}`}
          onClick={() => setActiveTab('alerts')}
        >
          Smart Alerts & Reports ({activeAlerts.length})
        </button>
      </div>

      {/* TAB 1: KPI SCORECARD */}
      {activeTab === 'scorecard' && (
        <section className="wm-card">
          <div className="wm-card-head" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
                {selectedZone
                  ? `${selectedZone.name} — KPI Performance Cards`
                  : 'Warehouse KPI Performance Cards'}
              </h3>
              <p>
                {selectedZone
                  ? `Evaluated for Department ${selectedZone.code} (${selectedZone.category}) based on department stock counts, capacity utilization (${selectedZone.capacityPercent}%), and zone exceptions.`
                  : 'Calculated automatically from warehouse stock counts, branch requests, adjustments, capacity, and exception logs.'}
              </p>
            </div>
            <div className="wm-kpi-legend-row">
              <span className="wm-kpi-badge wm-kpi-badge--green">Green · Target Achieved</span>
              <span className="wm-kpi-badge wm-kpi-badge--blue">Blue · Good</span>
              <span className="wm-kpi-badge wm-kpi-badge--orange">Orange · Needs Improvement</span>
              <span className="wm-kpi-badge wm-kpi-badge--red">Red · Critical</span>
            </div>
          </div>

          <div className="wm-filter-grid">
            <div className="wm-filter-field">
              <label>Search KPIs or formulas</label>
              <div className="wm-search-wrap">
                <WarehouseIcon name="search" size={14} className="wm-search-icon" />
                <input
                  type="text"
                  placeholder="Search Inventory Accuracy, Wastage, Productivity…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="wm-filter-field">
              <label>Category</label>
              <select
                className="wm-select"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'All' | KpiCategory)}
              >
                <option value="All">All categories</option>
                <option value="Accuracy">Accuracy</option>
                <option value="Availability">Availability</option>
                <option value="Fulfillment">Fulfillment</option>
                <option value="Cost & Loss">Cost & Loss</option>
                <option value="Operations">Operations</option>
              </select>
            </div>

            <div className="wm-filter-field">
              <label>Performance Status</label>
              <select
                className="wm-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | KpiStatus)}
              >
                <option value="All">All statuses</option>
                <option value="target_achieved">Target Achieved (Green)</option>
                <option value="good">Good (Blue)</option>
                <option value="needs_improvement">Needs Improvement (Orange)</option>
                <option value="critical">Critical (Red)</option>
              </select>
            </div>
          </div>

          {filteredMetrics.length === 0 ? (
            <div className="wm-inline-review-card" style={{ textAlign: 'center', padding: '32px' }}>
              <strong>No KPIs match the selected filters</strong>
              <span className="wm-td-muted">Try clearing your search or status filter.</span>
            </div>
          ) : (
            <div className="wm-kpi-cards-grid">
              {filteredMetrics.map((m) => (
                <KpiCardItem
                  key={m.definition.id}
                  metric={m}
                  onEdit={() => openRevision(m.definition)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: ANALYTICS & CHARTS (10 Visualizations) */}
      {activeTab === 'analytics' && isRealMode && (
        <section className="wm-card">
          <h3>Current target achievement</h3>
          <p>Historical comparisons require dated KPI snapshots.</p>
          {dashboard.metrics
            .filter((metric) => metric.achievementPct !== null)
            .map((metric) => (
              <div key={metric.definition.code} className="wm-callout-row">
                <span>{metric.definition.name}</span>
                <progress
                  max="100"
                  value={metric.achievementPct ?? 0}
                  aria-label={metric.definition.name}
                />
                <strong>{metric.achievementPct?.toFixed(1)}%</strong>
              </div>
            ))}
        </section>
      )}
      {activeTab === 'analytics' && !isRealMode && inputs && (
        <div className="wm-kpi-charts-grid">
          {/* 1. Warehouse Performance Trends */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>
                  1. Warehouse Performance Trends
                </h3>
                <p>Weighted KPI score vs 92% benchmark across selected period</p>
              </div>
              <span className="wm-context-pill">Score vs Target</span>
            </div>
            <div className="wm-kpi-mini-bars">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="wm-kpi-mini-bar-col">
                  <div className="wm-kpi-bar-track">
                    <div
                      className="wm-kpi-bar-fill wm-kpi-bar-fill--blue"
                      style={{ height: `${pt.overallScore}%` }}
                      title={`${pt.label}: ${pt.overallScore}%`}
                    />
                  </div>
                  <strong>{pt.overallScore}%</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Actual vs Target Performance */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>
                  2. Actual vs Target Performance
                </h3>
                <p>Achievement % across core warehouse KPIs</p>
              </div>
            </div>
            <div className="wm-category-bar-list">
              {dashboard.metrics.slice(0, 6).map((m) => {
                const pct = Math.min(100, m.achievementPct ?? 0)
                return (
                  <div key={m.definition.id} className="wm-category-bar-item">
                    <div className="wm-category-bar-head">
                      <span>{m.definition.name}</span>
                      <span>
                        {formatKpiValue(m.currentValue, m.definition.unit)} /{' '}
                        {formatKpiValue(m.definition.targetValue, m.definition.unit)}
                      </span>
                    </div>
                    <div className="wm-progress-bar">
                      <div
                        className={`wm-progress-fill wm-progress-fill--${m.status}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* 3. Inventory Accuracy Trends */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>3. Inventory Accuracy Trends</h3>
                <p>Cycle count vs system balance accuracy (%)</p>
              </div>
            </div>
            <div className="wm-kpi-mini-bars">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="wm-kpi-mini-bar-col">
                  <div className="wm-kpi-bar-track">
                    <div
                      className="wm-kpi-bar-fill wm-kpi-bar-fill--teal"
                      style={{ height: `${pt.inventoryAccuracy}%` }}
                    />
                  </div>
                  <strong>{pt.inventoryAccuracy}%</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Stock Movement Analysis */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>4. Stock Movement Analysis</h3>
                <p>Inbound received vs outbound branch dispatches (units)</p>
              </div>
            </div>
            <div className="wm-bars-row" style={{ height: '190px' }}>
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="wm-bar-col">
                  <div className="wm-bar-pair" style={{ height: '150px' }}>
                    <div
                      className="wm-bar-seg wm-bar-seg--received"
                      style={{
                        height: `${Math.min(145, Math.round((pt.receivedUnits / 2600) * 145))}px`,
                      }}
                      title={`Received: ${pt.receivedUnits}`}
                    />
                    <div
                      className="wm-bar-seg wm-bar-seg--issued"
                      style={{
                        height: `${Math.min(145, Math.round((pt.dispatchedUnits / 2600) * 145))}px`,
                      }}
                      title={`Dispatched: ${pt.dispatchedUnits}`}
                    />
                  </div>
                  <span className="wm-bar-day-label">{pt.label}</span>
                </div>
              ))}
            </div>
          </section>

          {/* 5. Wastage & Damaged Stock Analysis */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>
                  5. Wastage & Damaged Stock Analysis
                </h3>
                <p>Monetary impact in LKR across reporting intervals</p>
              </div>
              <span className="wm-kpi-badge wm-kpi-badge--orange">
                {formatLkr(
                  inputs?.wastedInventoryValueLkr ??
                    dashboard.trends.reduce((s, t) => s + t.wastageLkr, 0),
                )}
              </span>
            </div>
            <div className="wm-category-bar-list">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="wm-category-bar-item">
                  <div className="wm-category-bar-head">
                    <span>{pt.label}</span>
                    <strong>{formatLkr(pt.wastageLkr)}</strong>
                  </div>
                  <div className="wm-progress-bar">
                    <div
                      className="wm-progress-fill wm-progress-fill--needs_improvement"
                      style={{
                        width: `${Math.min(100, Math.round((pt.wastageLkr / 50000) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 6. Expired & Near-Expiry Stock Analysis */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>
                  6. Expired & Near-Expiry Analysis
                </h3>
                <p>At-risk perishable stock & FEFO exposure (LKR)</p>
              </div>
              <span className="wm-kpi-badge wm-kpi-badge--red">
                {formatLkr(
                  inputs?.expiredInventoryValueLkr ??
                    dashboard.trends.reduce((s, t) => s + t.expiredLkr, 0),
                )}
              </span>
            </div>
            <div className="wm-category-bar-list">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="wm-category-bar-item">
                  <div className="wm-category-bar-head">
                    <span>{pt.label}</span>
                    <strong>{formatLkr(pt.expiredLkr)}</strong>
                  </div>
                  <div className="wm-progress-bar">
                    <div
                      className="wm-progress-fill wm-progress-fill--critical"
                      style={{
                        width: `${Math.min(100, Math.round((pt.expiredLkr / 35000) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 7. Warehouse Capacity Utilization */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>
                  7. Warehouse Capacity Utilization
                </h3>
                <p>Live pallet occupancy across storage zones</p>
              </div>
            </div>
            <div className="wm-category-bar-list">
              {zones.slice(0, 6).map((z) => (
                <div key={z.id} className="wm-category-bar-item">
                  <div className="wm-category-bar-head">
                    <span>{z.name}</span>
                    <strong>
                      {z.occupiedPallets}/{z.totalCapacity} ({z.capacityPercent}%)
                    </strong>
                  </div>
                  <div className="wm-progress-bar">
                    <div
                      className={`wm-progress-fill ${
                        z.capacityPercent >= 90
                          ? 'wm-progress-fill--critical'
                          : z.capacityPercent >= 80
                            ? 'wm-progress-fill--needs_improvement'
                            : 'wm-progress-fill--target_achieved'
                      }`}
                      style={{ width: `${z.capacityPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 8. Supplier Delivery Performance */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>
                  8. Supplier Delivery Performance
                </h3>
                <p>On-time supplier arrival rate vs 92% SLA</p>
              </div>
            </div>
            <div className="wm-kpi-mini-bars">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="wm-kpi-mini-bar-col">
                  <div className="wm-kpi-bar-track">
                    <div
                      className="wm-kpi-bar-fill wm-kpi-bar-fill--blue"
                      style={{ height: `${pt.supplierOnTime}%` }}
                    />
                  </div>
                  <strong>{pt.supplierOnTime}%</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </section>

          {/* 9. Order Fulfillment Performance */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>
                  9. Order Fulfillment Performance
                </h3>
                <p>Branch replenishment orders fulfilled cleanly (%)</p>
              </div>
            </div>
            <div className="wm-kpi-mini-bars">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="wm-kpi-mini-bar-col">
                  <div className="wm-kpi-bar-track">
                    <div
                      className="wm-kpi-bar-fill wm-kpi-bar-fill--green"
                      style={{ height: `${pt.orderFulfillment}%` }}
                    />
                  </div>
                  <strong>{pt.orderFulfillment}%</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </section>

          {/* 10. Warehouse Productivity Trends */}
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: 700 }}>
                  10. Warehouse Productivity Trends
                </h3>
                <p>Orders processed per labor hour (orders/hr)</p>
              </div>
            </div>
            <div className="wm-kpi-mini-bars">
              {dashboard.trends.map((pt) => (
                <div key={pt.label} className="wm-kpi-mini-bar-col">
                  <div className="wm-kpi-bar-track">
                    <div
                      className="wm-kpi-bar-fill wm-kpi-bar-fill--purple"
                      style={{
                        height: `${Math.min(100, Math.round((pt.productivity / 22) * 100))}%`,
                      }}
                    />
                  </div>
                  <strong>{pt.productivity}</strong>
                  <small>{pt.label}</small>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: KPI TARGET MANAGEMENT (Governed by Central Operations Admin / Audit) */}
      {activeTab === 'targets' && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
                KPI Target & Benchmark Audit Specifications
              </h3>
              <p>
                KPI target benchmarks, threshold boundaries, and scoring weights are governed
                strictly by Central Operations Admin / Audit compliance. Warehouse Managers have
                view-only audit visibility.
              </p>
            </div>
            <div
              className="wm-status-pill wm-status-pill--warning"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                padding: '6px 12px',
              }}
            >
              <WarehouseIcon name="shield" size={13} />
              <span>Admin / Audit Benchmark Governance</span>
            </div>
          </div>

          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>KPI Name</th>
                  <th>Facility</th>
                  <th>Current</th>
                  <th>Audit Target</th>
                  <th>Good / Warning</th>
                  <th>Weight</th>
                  <th>Status</th>
                  <th>Audit State</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {dashboard.metrics.map((m) => {
                  const badge = statusBadgeMap[m.status]
                  return (
                    <tr key={m.definition.id}>
                      <td>
                        <strong>{m.definition.name}</strong>
                        <small className="wm-d-block wm-td-muted">{m.definition.formulaText}</small>
                      </td>
                      <td className="wm-td-muted">Central Warehouse (WH_001)</td>
                      <td>
                        <strong>{formatKpiValue(m.currentValue, m.definition.unit)}</strong>
                      </td>
                      <td>
                        <strong style={{ color: '#16a34a' }}>
                          {formatKpiValue(m.definition.targetValue, m.definition.unit)}
                        </strong>
                      </td>
                      <td className="wm-td-muted">
                        {m.definition.thresholds.good} / {m.definition.thresholds.warning}{' '}
                        {m.definition.unit}
                      </td>
                      <td>
                        <strong>{m.definition.weight}%</strong>
                      </td>
                      <td>
                        <span className={`wm-kpi-badge ${badge.cls}`}>{badge.label}</span>
                      </td>
                      <td>
                        <span
                          className="wm-status-pill wm-status-pill--approved"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11px',
                          }}
                        >
                          <WarehouseIcon name="shield" size={10} />
                          Active · Locked
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="wm-btn wm-btn--outline wm-btn--xs"
                          onClick={() => openRevision(m.definition)}
                        >
                          Audit Specs 🔒
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: SMART ALERTS & REPORTS */}
      {activeTab === 'alerts' && (
        <div className="wm-two-col">
          <section className="wm-card">
            <div className="wm-card-head">
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Smart KPI Threshold Alerts</h3>
                <p>Automated operational alerts triggered when KPIs breach configured limits.</p>
              </div>
              {acknowledgedIds.length > 0 && (
                <button
                  type="button"
                  className="wm-link-btn"
                  onClick={() => setAcknowledgedIds([])}
                >
                  Reset acknowledged
                </button>
              )}
            </div>

            {activeAlerts.length === 0 ? (
              <div
                className="wm-inline-review-card"
                style={{ textAlign: 'center', padding: '28px' }}
              >
                <strong>All Warehouse KPI Alerts Cleared</strong>
                <span className="wm-td-muted">
                  {isRealMode
                    ? 'No KPI alerts provided by the service.'
                    : 'No unacknowledged KPI threshold breaches right now.'}
                </span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {activeAlerts.map((al) => (
                  <div key={al.id} className="wm-inline-review-card">
                    <div className="wm-card-head" style={{ alignItems: 'center' }}>
                      <span
                        className={`wm-kpi-badge ${
                          al.severity === 'critical' ? 'wm-kpi-badge--red' : 'wm-kpi-badge--orange'
                        }`}
                      >
                        {al.severity === 'critical' ? 'Critical Breach' : 'Threshold Warning'}
                      </span>
                      <small className="wm-td-muted">{al.triggeredAt}</small>
                    </div>
                    <strong style={{ fontSize: '13.5px' }}>{al.title}</strong>
                    <p className="wm-td-muted" style={{ fontSize: '12px' }}>
                      {al.detail}
                    </p>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="wm-btn wm-btn--outline wm-btn--xs"
                        disabled={isRealMode}
                        onClick={() => setAcknowledgedIds((prev) => [...prev, al.id])}
                      >
                        Acknowledge
                      </button>
                      <button
                        type="button"
                        className="wm-btn wm-btn--primary wm-btn--xs"
                        onClick={() => onNavigate(al.targetPage)}
                      >
                        Inspect Module →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="wm-card">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Downloadable KPI Reports</h3>
              <p>
                Export executive PDF or raw CSV files across available warehouse KPI report domains.
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {availableReports.map((rep) => (
                <div
                  key={rep.value}
                  className="wm-inline-review-card"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <strong style={{ fontSize: '13px' }}>{rep.label}</strong>
                    <small className="wm-d-block wm-td-muted">{dashboard.warehouseName}</small>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={() =>
                        exportKpiReportCsv(
                          rep.value,
                          dashboard.metrics,
                          dashboard.trends,
                          inputs,
                          dashboard.warehouseName,
                        )
                      }
                    >
                      CSV
                    </button>
                    <button
                      type="button"
                      className="wm-btn wm-btn--primary wm-btn--xs"
                      onClick={() =>
                        exportKpiReportPdf(
                          rep.value,
                          dashboard.metrics,
                          dashboard.overallScore,
                          dashboard.warehouseName,
                        )
                      }
                    >
                      PDF
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* KPI Audit Specification Modal (Read-Only for Warehouse Manager; Target edits restricted to Admin / Audit) */}
      {editingKpi && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setEditingKpi(null)}
        >
          <div className="wm-modal-card" style={{ maxWidth: '580px' }}>
            <button type="button" className="wm-modal-close" onClick={() => setEditingKpi(null)}>
              ×
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span className="wm-dept-zone-badge" style={{ background: '#2563eb' }}>
                {editingKpi.category}
              </span>
              <span
                className="wm-status-pill wm-status-pill--warning"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <WarehouseIcon name="shield" size={12} />
                Admin Audit Benchmark 🔒
              </span>
            </div>

            <h2 style={{ marginBottom: '4px' }}>{editingKpi.name}</h2>
            <p className="wm-modal-sub" style={{ marginBottom: '16px' }}>
              {editingKpi.description}
            </p>

            <div
              className="wm-notice-strip wm-notice-strip--blue"
              style={{ marginBottom: '20px', padding: '10px 14px' }}
            >
              <WarehouseIcon name="alert" size={16} />
              <span style={{ fontSize: '13px' }}>
                <strong>Audit Compliance Policy:</strong> KPI targets, score weighting, and
                threshold boundaries can only be edited by authorized{' '}
                <strong>Central Operations Admin / Audit</strong>. Warehouse Managers have view-only
                audit visibility.
              </span>
            </div>

            <div className="wm-form-grid-2" style={{ gap: '16px', marginBottom: '16px' }}>
              <div className="wm-field">
                <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
                  AUDIT TARGET BENCHMARK
                </label>
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    background: 'var(--wm-bg-muted, rgba(0,0,0,0.03))',
                    border: '1px solid var(--wm-border)',
                    fontWeight: 700,
                    fontSize: '16px',
                    color: '#16a34a',
                  }}
                >
                  {formatKpiValue(editingKpi.targetValue, editingKpi.unit)}
                </div>
              </div>

              <div className="wm-field">
                <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
                  SCORE WEIGHTING
                </label>
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    background: 'var(--wm-bg-muted, rgba(0,0,0,0.03))',
                    border: '1px solid var(--wm-border)',
                    fontWeight: 700,
                    fontSize: '16px',
                  }}
                >
                  {editingKpi.weight}% of Total Score
                </div>
              </div>

              <div className="wm-field">
                <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
                  GOOD THRESHOLD (BLUE)
                </label>
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    background: 'var(--wm-bg-muted, rgba(0,0,0,0.03))',
                    border: '1px solid var(--wm-border)',
                    fontWeight: 600,
                    fontSize: '14px',
                    color: '#2563eb',
                  }}
                >
                  ≥ {formatKpiValue(editingKpi.thresholds.good, editingKpi.unit)}
                </div>
              </div>

              <div className="wm-field">
                <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
                  WARNING THRESHOLD (ORANGE)
                </label>
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    background: 'var(--wm-bg-muted, rgba(0,0,0,0.03))',
                    border: '1px solid var(--wm-border)',
                    fontWeight: 600,
                    fontSize: '14px',
                    color: '#d97706',
                  }}
                >
                  &lt; {formatKpiValue(editingKpi.thresholds.warning, editingKpi.unit)}
                </div>
              </div>
            </div>

            <div className="wm-field" style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
                CALCULATION FORMULA
              </label>
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--wm-bg-muted, rgba(0,0,0,0.03))',
                  border: '1px solid var(--wm-border)',
                  fontFamily: 'monospace',
                  fontSize: '13px',
                }}
              >
                {editingKpi.formulaText}
              </div>
            </div>

            <div className="wm-field" style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
                ASSIGNED FACILITY
              </label>
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--wm-bg-muted, rgba(0,0,0,0.03))',
                  border: '1px solid var(--wm-border)',
                  fontSize: '13px',
                }}
              >
                Central Warehouse (WH_001) · Single Warehouse Scope
              </div>
            </div>

            <div className="wm-form-grid-2" style={{ gap: '12px', marginBottom: '16px' }}>
              <div className="wm-field">
                <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
                  PROPOSED NEW TARGET ({editingKpi.unit})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={isRealMode ? 0 : undefined}
                  max={isRealMode && editingKpi.unit === '%' ? 100 : undefined}
                  className="wm-input"
                  value={
                    isRealMode
                      ? revisionTargetInput
                      : revisionTargetInput || String(editingKpi.targetValue)
                  }
                  onChange={(e) => setRevisionTargetInput(e.target.value)}
                />
              </div>
              <div className="wm-field">
                <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
                  AUDIT JUSTIFICATION
                </label>
                <input
                  type="text"
                  className="wm-input"
                  maxLength={500}
                  value={revisionReason}
                  onChange={(e) => setRevisionReason(e.target.value)}
                />
              </div>
            </div>

            {isRealMode && kpiRevisionRequests.some((r) => r.kpiCode === editingKpi.code) && (
              <div className="wm-notice-strip" style={{ marginBottom: '16px' }}>
                <WarehouseIcon name="shield" size={14} />
                <span style={{ fontSize: '12.5px' }}>
                  Latest submitted audit request: target{' '}
                  {kpiRevisionRequests.find((r) => r.kpiCode === editingKpi.code)?.requestedTarget}{' '}
                  ({kpiRevisionRequests.find((r) => r.kpiCode === editingKpi.code)?.status}).
                </span>
              </div>
            )}

            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                disabled={submittingRevision || (isRealMode && !validRevision)}
                onClick={() => {
                  const requested = Number(revisionTargetInput || editingKpi.targetValue)
                  setSubmittingRevision(true)
                  void createKpiRevisionRequest({
                    kpiCode: editingKpi.code,
                    kpiName: editingKpi.name,
                    currentTarget: editingKpi.targetValue,
                    requestedTarget: Number.isFinite(requested)
                      ? requested
                      : editingKpi.targetValue,
                    reason: isRealMode
                      ? revisionReason.trim()
                      : revisionReason.trim() || 'Operational target review.',
                  })
                    .then(() => {
                      setNotice({
                        title: 'Audit Revision Request Logged',
                        desc: `Formal request to adjust ${editingKpi.name} target (${editingKpi.targetValue} → ${requested}) has been saved for Operations Audit review.`,
                      })
                      setEditingKpi(null)
                      setRevisionTargetInput('')
                    })
                    .catch((err: unknown) => {
                      setNotice({
                        title: 'Revision Request Failed',
                        desc:
                          err instanceof Error
                            ? err.message
                            : 'Unable to submit target revision request.',
                      })
                    })
                    .finally(() => setSubmittingRevision(false))
                }}
              >
                {submittingRevision ? 'Submitting…' : 'Request Target Revision'}
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                onClick={() => setEditingKpi(null)}
              >
                Close Audit Specification
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <WarehouseConfirmModal
          title={notice.title}
          description={notice.desc}
          badgeText="Warehouse KPI"
          backLabel="Done"
          onClose={() => setNotice(null)}
        />
      )}
    </div>
  )
}

function KpiCardItem({ metric, onEdit }: { metric: KpiComputedMetric; onEdit: () => void }) {
  const { definition, currentValue, achievementPct, deltaValue, deltaImproved, status } = metric
  const badge = statusBadgeMap[status]
  const barWidth = Math.min(100, Math.max(0, achievementPct ?? 0))

  return (
    <article className="wm-kpi-detail-card">
      <div className="wm-kpi-detail-head">
        <div>
          <span className="wm-kpi-cat-chip">{definition.category}</span>
          <h4>{definition.name}</h4>
        </div>
        <span className={`wm-kpi-badge ${badge.cls}`}>
          <span className="wm-status-dot" style={{ backgroundColor: badge.dot }} />
          {badge.label}
        </span>
      </div>

      <div className="wm-kpi-values-row">
        <div>
          <strong className="wm-kpi-main-val">
            {formatKpiValue(currentValue, definition.unit)}
          </strong>
          <small className="wm-d-block wm-td-muted">
            Target: {formatKpiValue(definition.targetValue, definition.unit)}
            {definition.direction === 'lower_is_better' ? ' (Lower is better)' : ''}
          </small>
        </div>

        <div style={{ textAlign: 'right' }}>
          <strong style={{ fontSize: '15px' }}>
            {achievementPct === null ? '—' : `${achievementPct.toFixed(1)}%`}
          </strong>
          <small className="wm-d-block wm-td-muted">Achievement</small>
        </div>
      </div>

      <div className="wm-progress-bar">
        <div
          className={`wm-progress-fill wm-progress-fill--${status}`}
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <div className="wm-kpi-meta-split">
        <span>Prev: {formatKpiValue(definition.previousValue, definition.unit)}</span>
        <span
          className={
            deltaImproved === null ? 'wm-td-muted' : deltaImproved ? 'wm-text-green' : 'wm-text-red'
          }
          style={{ fontWeight: 600 }}
        >
          {deltaValue === null
            ? 'No delta'
            : `${deltaValue > 0 ? '+' : ''}${deltaValue.toFixed(2)} ${definition.unit} (${deltaImproved ? 'Improved' : 'Declined'})`}
        </span>
      </div>

      <div className="wm-kpi-formula-box">
        <strong>Formula:</strong> {definition.formulaText}
      </div>

      <div className="wm-kpi-card-foot">
        <small className="wm-td-muted">Updated: {definition.lastUpdated}</small>
        <button
          type="button"
          className="wm-link-btn"
          onClick={onEdit}
          title="Benchmark governed by Operations Audit"
        >
          Audit Target 🔒
        </button>
      </div>
    </article>
  )
}
