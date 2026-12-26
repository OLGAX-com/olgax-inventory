import { useContext, useMemo, useState, type KeyboardEvent } from 'react'
import { ChatUnreadContext } from '../../shared/chat/chatSessionContext'
import { parsePageAndSectionTarget } from '../../shared/navigation/sectionFocus'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehousePage, type WarehouseProduct } from '../data/warehouseStore'
import {
  aggregateRequestBasedStockMovement,
  formatIsoDay,
  type MovementPeriodKey,
} from '../data/stockMovementAggregator'

import {
  buildWarehousePriorities,
  countTodayMovementLogRows,
  type WarehousePriorityItem,
} from '../components/home/warehouseAlerts'
import {
  buildExceptionRegisterRows,
  loadExceptionDispositions,
  loadNearExpiryRules,
  type NearExpiryRuleConfig,
} from '../data/expiryRulesAndSpecs'

/**
 * Warehouse Manager Home dashboard summarizing stock KPIs, request-driven movement charts, and live priorities.
 */
export function HomePage({
  onNavigate,
  onOpenNotifications,
}: {
  onNavigate: (p: WarehousePage, options?: { section?: string; statusFilter?: string }) => void
  onOpenNotifications?: () => void
}) {
  const {
    products,
    requests,
    exceptions,
    logs,
    replenishments = [],
    goodsReceipts = [],
    inboundPurchaseOrders = [],
    regularPurchases = [],
    expiryRules: backendExpiryRules = [],
    exceptionDispositions: backendDispositions = [],
    homePriorities: backendHomePriorities = [],
    homeSupportingMetrics,
    homeKpiCards = [],
    conversations,
    zones,
    isRealMode,
    realSummary,
  } = useWarehouse()
  const sharedChatUnreadCount = useContext(ChatUnreadContext)
  const [period, setPeriod] = useState<MovementPeriodKey>('10d')
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date()
    d.setDate(d.getDate() - 13)
    return formatIsoDay(d)
  })
  const [customEndDate, setCustomEndDate] = useState<string>(() => formatIsoDay(new Date()))
  const [selectedDepartment, setSelectedDepartment] = useState<string>('All')
  const [hoveredBar, setHoveredBar] = useState<{
    day: string
    received: number
    issued: number
  } | null>(null)

  const pendingRequestsCount = requests.filter((r) => r.status === 'Pending').length
  const inStockCount = products.filter((p) => p.status === 'In Stock').length
  const lowStockCount = products.filter((p) => p.status === 'Low Stock').length
  const outOfStockCount = products.filter((p) => p.stock === 0).length

  const effectiveExpiryRules = useMemo<NearExpiryRuleConfig>(() => {
    const base = loadNearExpiryRules()
    if (!isRealMode) return base
    const mergedDays = { ...base.productDays }
    for (const r of backendExpiryRules) {
      mergedDays[r.sku] = r.thresholdDays
    }
    return { ...base, productDays: mergedDays }
  }, [isRealMode, backendExpiryRules])

  const effectiveDispositionRefs = useMemo(() => {
    if (!isRealMode) {
      const local = loadExceptionDispositions()
      return [...local.quickDeals, ...local.disposals, ...local.returns, ...local.charities]
    }
    return backendDispositions.map((d) => ({
      exceptionId: d.exceptionId,
      sku: d.sku,
      expiryDate: d.expiryDate,
      createdAtUtc: d.createdAtUtc,
    }))
  }, [isRealMode, backendDispositions])

  const exceptionRegisterCount = useMemo(
    () =>
      buildExceptionRegisterRows(products, exceptions, effectiveExpiryRules, effectiveDispositionRefs)
        .length,
    [products, exceptions, effectiveExpiryRules, effectiveDispositionRefs]
  )

  const priorityItems = useMemo<WarehousePriorityItem[]>(() => {
    const lowStockPriorityCount = isRealMode
      ? (realSummary?.lowStockCount ?? lowStockCount)
      : lowStockCount
    const pendingInboundPoCount = inboundPurchaseOrders.filter(
      (po) => po.status !== 'Received'
    ).length
    const built = buildWarehousePriorities({
      lowStockCount: lowStockPriorityCount,
      pendingBranchRequestsCount: pendingRequestsCount,
      inboundPoCount: inboundPurchaseOrders.length,
      pendingInboundPoCount,
      goodsReceiptsCount: goodsReceipts.length,
      exceptionRegisterCount,
    })
    if (!isRealMode || backendHomePriorities.length === 0) return built
    const byKey = new Map(backendHomePriorities.map((p) => [p.key, p]))
    return built.map((item) => {
      const remote = byKey.get(item.key)
      if (!remote) return item
      return {
        ...item,
        page: (remote.targetPage as WarehousePage) || item.page,
        section: remote.targetSection || item.section,
        statusFilter: remote.targetFilter ?? item.statusFilter,
      }
    })
  }, [
    isRealMode,
    realSummary?.lowStockCount,
    lowStockCount,
    pendingRequestsCount,
    inboundPurchaseOrders,
    goodsReceipts.length,
    exceptionRegisterCount,
    backendHomePriorities,
  ])

  const clientTodayMovementsCount = useMemo(
    () => countTodayMovementLogRows(logs, isRealMode),
    [logs, isRealMode]
  )
  const todayMovementsCount = isRealMode
    ? (homeSupportingMetrics?.todayMovementsCount ?? clientTodayMovementsCount)
    : clientTodayMovementsCount
  const liveBranchesCount =
    isRealMode && homeSupportingMetrics
      ? homeSupportingMetrics.branchesServedCount
      : new Set(requests.map((r) => r.branchCode || r.branchName).filter(Boolean)).size
  const unreadChatCount = isRealMode
    ? Math.max(sharedChatUnreadCount, homeSupportingMetrics?.unreadChatMessagesCount ?? 0)
    : conversations.filter((c) => c.online).length
  const activeChatCount = isRealMode
    ? (homeSupportingMetrics?.activeChatsCount ?? 0)
    : conversations.length

  const navigateTarget = (rawTarget: string | undefined, fallbackPage: WarehousePage, fallbackSection: string) => {
    const parsed = rawTarget
      ? parsePageAndSectionTarget(rawTarget, ['history', 'chat', 'requests'] as const, fallbackPage)
      : { page: fallbackPage, section: fallbackSection }
    onNavigate(parsed.page, { section: parsed.section || fallbackSection })
  }

  const handleCardKeyDown = (e: KeyboardEvent, action: () => void) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      action()
    }
  }

  const selectedZone =
    selectedDepartment === 'All' ? null : zones.find((z) => z.id === selectedDepartment)

  const deptFilteredProducts = useMemo(() => {
    if (!selectedZone) return products
    const zonePrefix = selectedZone.name.split('·')[0].trim().toLowerCase()
    return products.filter(
      (p: WarehouseProduct) =>
        p.zone.toLowerCase().includes(zonePrefix) ||
        p.category.toLowerCase().includes(selectedZone.category.toLowerCase())
    )
  }, [products, selectedZone])

  const movementSummary = useMemo(() => {
    const scopedSkus = selectedZone
      ? new Set(deptFilteredProducts.map((p) => p.sku))
      : null
    const scopedProductNames = selectedZone
      ? new Set(deptFilteredProducts.map((p) => p.name.toLowerCase()))
      : null

    return aggregateRequestBasedStockMovement({
      period,
      customStartDate,
      customEndDate,
      requests,
      goodsReceipts,
      inboundPurchaseOrders,
      regularPurchases,
      replenishments,
      scopedSkus,
      scopedProductNames,
      isRealMode,
    })
  }, [
    selectedZone,
    deptFilteredProducts,
    period,
    customStartDate,
    customEndDate,
    requests,
    goodsReceipts,
    inboundPurchaseOrders,
    regularPurchases,
    replenishments,
    isRealMode,
  ])

  const bars = movementSummary.bars
  const rawMaxBar = Math.max(0, ...bars.flatMap((b) => [b.received, b.issued]))
  const chartScaleMax = Math.max(150, Math.ceil(rawMaxBar / 50) * 50)

  const totalSkusDisplay = selectedZone
    ? deptFilteredProducts.length
    : isRealMode
    ? (realSummary?.totalSkus ?? products.length)
    : 442

  const inStockDisplay = selectedZone
    ? deptFilteredProducts.filter((p: WarehouseProduct) => p.status === 'In Stock').length
    : isRealMode
    ? (realSummary?.inStockCount ?? inStockCount)
    : inStockCount > 0
    ? inStockCount
    : 411

  const lowStockDisplay = selectedZone
    ? deptFilteredProducts.filter((p: WarehouseProduct) => p.status === 'Low Stock').length
    : isRealMode
    ? (realSummary?.lowStockCount ?? lowStockCount)
    : lowStockCount > 5
    ? lowStockCount
    : 26

  const outOfStockDisplay = selectedZone
    ? deptFilteredProducts.filter((p: WarehouseProduct) => p.stock === 0).length
    : isRealMode
    ? (realSummary?.outOfStockCount ?? outOfStockCount)
    : outOfStockCount > 1
    ? outOfStockCount
    : 5

  const kpiCardTargetMap = new Map(homeKpiCards.map((c) => [c.key, c]))
  const navigateInventoryKpi = (key: string, defaultFilter: string) => {
    const remote = kpiCardTargetMap.get(key)
    onNavigate((remote?.targetPage as WarehousePage) || 'inventory', {
      section: remote?.targetSection || 'inventory-table',
      statusFilter: remote?.targetFilter || defaultFilter,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      {/* 1. Central Warehouse Facility Banner */}
      <WarehouseBanner />

      {/* Department-wise KPI Filter Bar */}
      <div className="wm-dept-kpi-filter-card">
        <div className="wm-dept-kpi-filter-head">
          <div className="wm-dept-kpi-filter-title">
            <WarehouseIcon name="locations" size={16} />
            <strong>Department-wise KPI Performance</strong>
            <span className="wm-badge-pill">{isRealMode ? `${zones.length} Departments` : '10 Departments'}</span>
          </div>
          <span className="wm-dept-kpi-hint">
            Filter key performance indicators across individual warehouse departments or Central Warehouse overall.
          </span>
        </div>

        <div className="wm-dept-kpi-pills-row">
          <button
            type="button"
            className={`wm-dept-pill ${selectedDepartment === 'All' ? 'active' : ''}`}
            onClick={() => setSelectedDepartment('All')}
          >
            All Departments (Warehouse Overall)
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
          <div className="wm-dept-active-strip wm-fade-in">
            <div className="wm-dept-active-head">
              <div className="wm-dept-active-main">
                <span className="wm-dept-zone-badge">{selectedZone.code}</span>
                <div className="wm-dept-active-copy">
                  <strong>{selectedZone.emoji ? `${selectedZone.emoji} ` : ''}{selectedZone.name}</strong>
                  <small>{selectedZone.description}</small>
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
                  {selectedZone.occupiedPallets} / {selectedZone.totalCapacity} pallets ({selectedZone.capacityPercent}%)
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
              {selectedZone.totalShelves !== undefined && (
                <div className="wm-dept-stat-item">
                  <span>Shelves</span>
                  <strong>
                    {selectedZone.occupiedShelves ?? 0} / {selectedZone.totalShelves} occupied
                  </strong>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. Top Summary KPI Metrics (Total SKUs -> In Stock -> Low Stock -> Out of Stock) */}
      <div className="wm-metrics-grid">
        <button
          type="button"
          className="wm-metric-card wm-home-kpi wm-metric-card--blue wm-metric-card--clickable"
          onClick={() => navigateInventoryKpi('total-skus', 'All')}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">
              {selectedZone ? `${selectedZone.name.split('·')[0].trim()} SKUs` : 'Total Stock SKUs'}
            </span>
            <img
              src="/figma-assets/warehouse/kpi-total-skus.svg"
              alt=""
              className="wm-metric-figma-icon"
            />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String(totalSkusDisplay).padStart(2, '0')}</span>
            {!isRealMode && <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--good">↑ 11%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>}
          </div>
          <span className="wm-metric-foot">
            {selectedZone ? `Active items in ${selectedZone.category}` : 'Product variants recorded'}
          </span>
        </button>

        <button
          type="button"
          className="wm-metric-card wm-home-kpi wm-metric-card--green wm-metric-card--clickable"
          onClick={() => navigateInventoryKpi('in-stock', 'In Stock')}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">
              {selectedZone ? `${selectedZone.name.split('·')[0].trim()} In Stock` : 'In Stock'}
            </span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="box" size={24} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String(inStockDisplay).padStart(2, '0')}</span>
            {!isRealMode && <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--good">↑ 6%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>}
          </div>
          <span className="wm-metric-foot">
            {selectedZone ? `Adequate stock in ${selectedZone.category}` : 'SKUs with adequate stock'}
          </span>
        </button>

        <button
          type="button"
          className="wm-metric-card wm-home-kpi wm-metric-card--amber wm-metric-card--clickable"
          onClick={() => navigateInventoryKpi('low-stock', 'Low Stock')}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">
              {selectedZone ? `${selectedZone.name.split('·')[0].trim()} LOW STOCK` : 'LOW STOCK ITEMS'}
            </span>
            <img
              src="/figma-assets/warehouse/kpi-low-stock.svg"
              alt=""
              className="wm-metric-figma-icon"
            />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String(lowStockDisplay).padStart(2, '0')}</span>
            {!isRealMode && <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--bad">↑ 8%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>}
          </div>
          <span className="wm-metric-foot">
            {selectedZone ? `Below reorder threshold in ${selectedZone.name.split('·')[0].trim()}` : 'Below reorder level'}
          </span>
        </button>

        <button
          type="button"
          className="wm-metric-card wm-home-kpi wm-metric-card--red wm-metric-card--clickable"
          onClick={() => navigateInventoryKpi('out-of-stock', 'Out of Stock')}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">
              {selectedZone ? `${selectedZone.name.split('·')[0].trim()} Out of Stock` : 'Out of stock'}
            </span>
            <img
              src="/figma-assets/warehouse/kpi-out-stock.svg"
              alt=""
              className="wm-metric-figma-icon"
            />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {String(outOfStockDisplay).padStart(2, '0')}
            </span>
            {!isRealMode && <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--good">↓ 7%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>}
          </div>
          <span className="wm-metric-foot">
            {selectedZone ? `Zero inventory in ${selectedZone.category}` : 'Zero available stock'}
          </span>
        </button>
      </div>

      {/* 3. Warehouse Stock Movement & Alerts (Figma 572:2528 + 572:2509) */}
      <div className="wm-home-main-grid">
        <section className="wm-card" aria-label="Warehouse Stock Movement">
          <div className="wm-card-head">
            <div>
              <h3>Warehouse Stock Movement</h3>
              <p style={{ marginTop: '4px', fontSize: '12px' }}>
                Received from <strong>Received Inventory &amp; Inbound POs</strong> ({movementSummary.totalReceived.toLocaleString()} units) · Issued from <strong>Branch Incoming Requests</strong> ({movementSummary.totalIssued.toLocaleString()} units)
              </p>
            </div>
            <div className="wm-chart-controls">
              <div className="wm-period-select-wrap">
                <WarehouseIcon name="calendar" size={20} className="wm-td-muted" />
                <select
                  className="wm-period-select"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as MovementPeriodKey)}
                  aria-label="Select movement timeframe"
                >
                  <option value="7d">Last 7 Days</option>
                  <option value="10d">Last 10 Days</option>
                  <option value="14d">Last 14 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="6m">Last 6 Months</option>
                  <option value="1y">Last Year</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              {period === 'custom' && (
                <div className="wm-custom-date-row">
                  <label>
                    <span>From</span>
                    <input
                      type="date"
                      className="wm-input"
                      value={customStartDate}
                      max={customEndDate || undefined}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      aria-label="Movement start date"
                    />
                  </label>
                  <label>
                    <span>To</span>
                    <input
                      type="date"
                      className="wm-input"
                      value={customEndDate}
                      min={customStartDate || undefined}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      aria-label="Movement end date"
                    />
                  </label>
                </div>
              )}
              <div className="wm-chart-legend-stack">
                <div className="wm-legend-dot-row">
                  <span className="wm-legend-dot wm-legend-dot--received" />
                  <span>Stock Received</span>
                </div>
                <div className="wm-legend-dot-row">
                  <span className="wm-legend-dot wm-legend-dot--issued" />
                  <span>Stock Issued</span>
                </div>
              </div>
            </div>
          </div>

          <div className="wm-bar-chart-area">
            {hoveredBar && (
              <div className="wm-chart-tooltip">
                <strong>{hoveredBar.day}</strong>
                <span>Received (Inbound PO / GRN): {hoveredBar.received.toLocaleString()} units</span>
                <span>Issued (Branch Requests): {hoveredBar.issued.toLocaleString()} units</span>
              </div>
            )}

            <div className="wm-y-gridlines" aria-hidden="true">
              <div className="wm-y-gridline">
                <span>{chartScaleMax}</span>
              </div>
              <div className="wm-y-gridline">
                <span>{Math.round((chartScaleMax * 2) / 3)}</span>
              </div>
              <div className="wm-y-gridline">
                <span>{Math.round(chartScaleMax / 3)}</span>
              </div>
              <div className="wm-y-gridline" />
            </div>

            <div className="wm-bars-scroll">
              <div
                className="wm-bars-row"
                style={bars.length > 14 ? { minWidth: `${bars.length * 42}px` } : undefined}
              >
                {bars.map((item) => (
                  <div
                    key={item.key}
                    className="wm-bar-col"
                    onMouseEnter={() => setHoveredBar(item)}
                    onMouseLeave={() => setHoveredBar(null)}
                  >
                    <div className="wm-bar-pair">
                      <div
                        className="wm-bar-seg wm-bar-seg--received"
                        style={{ height: `${Math.max(item.received > 0 ? 6 : 0, Math.min(198, Math.round((item.received / chartScaleMax) * 198)))}px` }}
                      />
                      <div
                        className="wm-bar-seg wm-bar-seg--issued"
                        style={{ height: `${Math.max(item.issued > 0 ? 6 : 0, Math.min(198, Math.round((item.issued / chartScaleMax) * 198)))}px` }}
                      />
                    </div>
                    <span className="wm-bar-day-label">{item.day}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="wm-chart-source-footer">
            <span className="wm-td-muted">
              Showing <strong>{movementSummary.rangeLabel}</strong> · linked directly with Request Page records.
            </span>
            <button
              type="button"
              className="wm-link-btn"
              style={{ fontSize: '12px' }}
              onClick={() => onNavigate('requests')}
            >
              View Request Page Details →
            </button>
          </div>
        </section>

        <section className="wm-card" aria-label="Warehouse Priorities">
          <div>
            <h3 style={{ fontSize: '19px', fontWeight: 600 }}>Warehouse Priorities</h3>
          </div>

          <div className="wm-alerts-stack">
            {priorityItems.map((item) => (
              <button
                key={item.key}
                type="button"
                className="wm-alert-tile"
                onClick={() =>
                  onNavigate(item.page, {
                    section: item.section,
                    statusFilter: item.statusFilter,
                  })
                }
              >
                <img src={item.icon} alt="" className="wm-alert-tile-icon" />
                <div className="wm-alert-tile-body">
                  <strong>{item.title}</strong>
                  <small>
                    <WarehouseIcon name="clock" size={11} /> {item.subtitle}
                  </small>
                </div>
                <span className="wm-alert-review-tag">{item.actionLabel}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--full"
            onClick={() => onOpenNotifications?.()}
          >
            <WarehouseIcon name="bell" size={17} />
            <span>View All Notifications</span>
          </button>
        </section>
      </div>

      {/* 4. Bottom Supporting Metrics */}
      <div className="wm-supporting-grid">
        <div
          className="wm-supporting-card"
          onClick={() => navigateTarget(homeSupportingMetrics?.movementsTarget, 'history', 'history-movements')}
          onKeyDown={(e) =>
            handleCardKeyDown(e, () =>
              navigateTarget(homeSupportingMetrics?.movementsTarget, 'history', 'history-movements')
            )
          }
          role="button"
          tabIndex={0}
        >
          <img
            src="/figma-assets/warehouse/metric-movements.svg"
            alt=""
            className="wm-supporting-icon"
          />
          <div className="wm-supporting-body">
            <h4>Today&apos;s Movements</h4>
            <div className="wm-supporting-val-row">
              <span className="wm-supporting-val wm-supporting-val--olive">
                {String(todayMovementsCount).padStart(2, '0')}
              </span>
              <div className="wm-supporting-delta">
                <strong>{isRealMode ? (homeSupportingMetrics?.todayDateLabel || 'Today') : 'Today'}</strong>
                <small>movement table rows</small>
              </div>
            </div>
          </div>
        </div>

        <div
          className="wm-supporting-card"
          onClick={() => navigateTarget(homeSupportingMetrics?.quickChatTarget, 'chat', 'private-chat')}
          onKeyDown={(e) =>
            handleCardKeyDown(e, () =>
              navigateTarget(homeSupportingMetrics?.quickChatTarget, 'chat', 'private-chat')
            )
          }
          role="button"
          tabIndex={0}
        >
          <span className="wm-supporting-icon-badge" aria-hidden="true">
            <WarehouseIcon name="chat" size={20} />
          </span>
          <div className="wm-supporting-body">
            <h4>Quick Chat</h4>
            <div className="wm-supporting-val-row">
              <span className="wm-supporting-val wm-supporting-val--teal">
                {String(unreadChatCount > 0 ? unreadChatCount : activeChatCount).padStart(2, '0')}
              </span>
              <div className="wm-supporting-delta">
                <strong>{unreadChatCount > 0 ? 'Unread' : 'Private Chat'}</strong>
                <small>{unreadChatCount > 0 ? 'new private messages' : 'open direct chat'}</small>
              </div>
            </div>
          </div>
        </div>

        <div
          className="wm-supporting-card"
          onClick={() => navigateTarget(homeSupportingMetrics?.branchesServedTarget, 'requests', 'requests-dispatched')}
          onKeyDown={(e) =>
            handleCardKeyDown(e, () =>
              navigateTarget(homeSupportingMetrics?.branchesServedTarget, 'requests', 'requests-dispatched')
            )
          }
          role="button"
          tabIndex={0}
        >
          <img
            src="/figma-assets/warehouse/metric-branches.svg"
            alt=""
            className="wm-supporting-icon"
          />
          <div className="wm-supporting-body">
            <h4>Branches Served</h4>
            <div className="wm-supporting-val-row">
              <span className="wm-supporting-val wm-supporting-val--teal">
                {String(liveBranchesCount).padStart(2, '0')}
              </span>
              <div className="wm-supporting-delta">
                <strong>Active</strong>
                <small>stock sent to branches</small>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
