import { matchesSearch } from '../../../utils/search'
import { useMemo, useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { KpiAlertList } from '../components/kpi/KpiAlertList'
import { KpiAnalyticsCharts } from '../components/kpi/KpiAnalyticsCharts'
import { KpiFilterCard } from '../components/kpi/KpiFilterCard'
import { KpiReportDownloads } from '../components/kpi/KpiReportDownloads'
import { KpiScorecard } from '../components/kpi/KpiScorecard'
import { KpiSummaryCards } from '../components/kpi/KpiSummaryCards'
import { KpiTargetAuditModal } from '../components/kpi/KpiTargetAuditModal'
import { KpiTargetsTable } from '../components/kpi/KpiTargetsTable'
import { useWarehouse } from '../data/warehouseStore'
import { deriveDepartmentKpiInputs, deriveManagerKpiInputs } from '../kpi/kpiDataAdapters'
import { reportOptions } from '../kpi/kpiDisplay'
import {
  buildDemoDashboard,
  defaultKpiDefinitions,
  exportKpiReportCsv,
  exportKpiReportPdf,
} from '../kpi/kpiService'
import type { KpiCategory, KpiDateFilter, KpiReportType, KpiStatus } from '../kpi/kpiTypes'
import { useKpiTargetRevision } from '../kpi/useKpiTargetRevision'
import { useRealKpiDashboard } from '../kpi/useRealKpiDashboard'
import type { PageNotice, WarehousePage } from '../types/warehouseTypes'

export function KpiPage({
  onNavigate,
  authToken,
  onExpired,
}: {
  onNavigate: (p: WarehousePage) => void
  authToken?: string
  onExpired?: () => void
}) {
  const { products, requests, adjustments, zones, exceptions, isRealMode } = useWarehouse()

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

  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>([])
  const [notice, setNotice] = useState<PageNotice | null>(null)
  const revision = useKpiTargetRevision(setNotice)

  const real = useRealKpiDashboard({ enabled: isRealMode, authToken, filter, onExpired })

  const selectedZone = useMemo(() => {
    if (selectedDepartment === 'All') return null
    return zones.find((z) => z.id === selectedDepartment) || null
  }, [zones, selectedDepartment])

  const demo = useMemo(() => {
    if (isRealMode) return null
    if (!selectedZone) {
      return deriveManagerKpiInputs(products, requests, adjustments, zones, exceptions)
    }
    return deriveDepartmentKpiInputs(selectedZone, products, requests, adjustments, exceptions)
  }, [isRealMode, selectedZone, products, requests, adjustments, zones, exceptions])

  const inputs = demo?.inputs
  const dashboard = useMemo(
    () =>
      demo
        ? buildDemoDashboard(defaultKpiDefinitions, demo.inputs, filter, demo.nearExpiryBatches)
        : real.data,
    [demo, real.data, filter],
  )

  const filteredMetrics = useMemo(() => {
    return (dashboard?.metrics ?? []).filter((m) => {
      const mCat = categoryFilter === 'All' || m.definition.category === categoryFilter
      const mStat = statusFilter === 'All' || m.status === statusFilter
      const q = searchQuery.trim().toLowerCase()
      const mSearch = matchesSearch(q, [
        m.definition.name,
        m.definition.formulaText,
        m.definition.description,
      ])
      return mCat && mStat && mSearch
    })
  }, [dashboard, categoryFilter, statusFilter, searchQuery])

  if (real.loading)
    return (
      <p className="wm-notice-strip" role="status">
        Loading warehouse KPIs…
      </p>
    )
  if (!dashboard || real.error)
    return (
      <div className="wm-notice-strip" role="alert">
        {real.error || 'Warehouse KPIs are unavailable.'}
        <button type="button" onClick={real.reload}>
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

      <KpiFilterCard
        filter={filter}
        setFilter={setFilter}
        reload={real.reload}
        selectedDepartment={selectedDepartment}
        setSelectedDepartment={setSelectedDepartment}
        selectedZone={selectedZone}
      />
      {real.rangeError && (
        <div className="wm-notice-strip" role="alert">
          {real.rangeError}
        </div>
      )}
      {isRealMode && !dashboard.dataSourceAvailable && (
        <div className="wm-notice-strip wm-notice-strip--blue">
          <WarehouseIcon name="alert" size={16} />
          <span>
            Live operational sources pending integration ({dashboard.missingSources.join(', ')}).
            Production KPI values are not fabricated.
          </span>
        </div>
      )}

      {/* Top 4 Executive Summary Cards */}
      <KpiSummaryCards
        selectedZone={selectedZone}
        dashboard={dashboard}
        achievedCount={achievedCount}
        attentionCount={attentionCount}
        setActiveTab={setActiveTab}
        activeAlerts={activeAlerts}
      />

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
        <KpiScorecard
          selectedZone={selectedZone}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          categoryFilter={categoryFilter}
          setCategoryFilter={setCategoryFilter}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          filteredMetrics={filteredMetrics}
          revision={revision}
        />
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
        <KpiAnalyticsCharts trends={dashboard.trends} metrics={dashboard.metrics} inputs={inputs} />
      )}

      {/* TAB 3: KPI TARGET MANAGEMENT (Governed by Central Operations Admin / Audit) */}
      {activeTab === 'targets' && <KpiTargetsTable dashboard={dashboard} revision={revision} />}

      {/* TAB 4: SMART ALERTS & REPORTS */}
      {activeTab === 'alerts' && (
        <div className="wm-two-col">
          <KpiAlertList
            acknowledgedIds={acknowledgedIds}
            setAcknowledgedIds={setAcknowledgedIds}
            activeAlerts={activeAlerts}
            onNavigate={onNavigate}
          />

          <KpiReportDownloads
            availableReports={availableReports}
            dashboard={dashboard}
            inputs={inputs}
          />
        </div>
      )}

      {/* KPI Audit Specification Modal (Read-Only for Warehouse Manager; Target edits restricted to Admin / Audit) */}
      {revision.kpi && <KpiTargetAuditModal revision={revision} />}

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
