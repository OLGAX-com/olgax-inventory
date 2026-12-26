import { useMemo, useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehousePage, type WarehouseProduct } from '../data/warehouseStore'
import {
  aggregateRequestBasedStockMovement,
  formatIsoDay,
  type MovementPeriodKey,
} from '../data/stockMovementAggregator'

/**
 * Warehouse Manager Home dashboard summarizing stock KPIs, request-driven movement charts, and live alerts.
 */
export function HomePage({ onNavigate }: { onNavigate: (p: WarehousePage) => void }) {
  const {
    products,
    requests,
    adjustments,
    exceptions,
    logs,
    replenishments = [],
    goodsReceipts = [],
    inboundPurchaseOrders = [],
    regularPurchases = [],
    zones,
    isRealMode,
    realSummary,
  } = useWarehouse()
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
  const lowStockCount = products.filter((p) => p.status === 'Low Stock').length
  const outOfStockCount = products.filter((p) => p.stock === 0).length

  const realAlerts = useMemo(() => {
    if (!isRealMode) return []
    const items: Array<{ key: string; icon: string; title: string; meta: string; page: WarehousePage }> = []
    if (inboundPurchaseOrders.length > 0 || replenishments.length > 0) {
      items.push({
        key: 'inbound',
        icon: '/figma-assets/warehouse/alert-po.svg',
        title: inboundPurchaseOrders.length > 0
          ? `Inbound POs Tracked (${inboundPurchaseOrders.length})`
          : `Replenishments Queued (${replenishments.length})`,
        meta: replenishments[0]?.date || 'Accepted purchase orders',
        page: 'requests',
      })
    }
    const openExc = exceptions.filter((e) => e.status !== 'Resolved')
    items.push({
      key: 'exceptions',
      icon: '/figma-assets/warehouse/alert-fragile.svg',
      title: openExc.length > 0 ? `${openExc.length} Open Exceptions` : 'No Open Exceptions',
      meta: openExc[0]?.reportedDate || 'All resolved',
      page: 'exceptions',
    })
    const pendingAdj = adjustments.filter((a) => a.status === 'Pending Review')
    items.push({
      key: 'adjustments',
      icon: '/figma-assets/warehouse/alert-adj.svg',
      title: pendingAdj.length > 0 ? `${pendingAdj.length} Stock Adjustments Pending` : 'No pending counts',
      meta: pendingAdj[0]?.date || 'No pending adjustments',
      page: 'adjustments',
    })
    items.push({
      key: 'requests',
      icon: '/figma-assets/warehouse/alert-variance.svg',
      title: pendingRequestsCount > 0 ? `${pendingRequestsCount} Branch Requests Awaiting Review` : 'All Branch Requests Reviewed',
      meta: requests[0]?.requestedDate || 'Up to date',
      page: 'requests',
    })
    return items
  }, [isRealMode, inboundPurchaseOrders.length, replenishments, exceptions, adjustments, pendingRequestsCount, requests])

  const reviewedCounts = adjustments.filter(a => a.status === 'Approved')
  const liveAccuracyPct = reviewedCounts.length
    ? `${(reviewedCounts.filter(a => a.variance === 0).length * 100 / reviewedCounts.length).toFixed(1)}%`
    : '—'
  const liveBranchesCount = new Set(requests.map((r) => r.branchCode).filter(Boolean)).size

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

  const pendingRequestsDisplay = selectedZone
    ? requests.filter(
        (r) =>
          r.status === 'Pending' &&
          r.items.some((item) => deptFilteredProducts.some((p: WarehouseProduct) => p.sku === item.sku))
      ).length
    : isRealMode
    ? pendingRequestsCount
    : pendingRequestsCount > 0
    ? pendingRequestsCount
    : 8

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

      {/* 2. Top Summary KPI Metrics (Figma 572:2590 / 670:2598) */}
      <div className="wm-metrics-grid">
        <button
          type="button"
          className="wm-metric-card wm-home-kpi wm-metric-card--blue wm-metric-card--clickable"
          onClick={() => onNavigate('inventory')}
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
            <span className="wm-metric-val">{totalSkusDisplay}</span>
            {!isRealMode && <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--good">↑ 11%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>}
          </div>
          <span className="wm-metric-foot">
            {selectedZone ? `Active items in ${selectedZone.category}` : 'Product variants in stock'}
          </span>
        </button>

        <button
          type="button"
          className="wm-metric-card wm-home-kpi wm-metric-card--amber wm-metric-card--clickable"
          onClick={() => onNavigate('inventory')}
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
            <span className="wm-metric-val">{String(lowStockDisplay)}</span>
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
          onClick={() => onNavigate('inventory')}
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
            {selectedZone ? `Zero inventory in ${selectedZone.category}` : 'Product variants in stock'}
          </span>
        </button>

        <button
          type="button"
          className="wm-metric-card wm-home-kpi wm-metric-card--purple wm-metric-card--clickable"
          onClick={() => onNavigate('requests')}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">
              {selectedZone ? `${selectedZone.name.split('·')[0].trim()} Orders` : 'Pending Branch Requests'}
            </span>
            <img
              src="/figma-assets/warehouse/kpi-pending-req.svg"
              alt=""
              className="wm-metric-figma-icon"
            />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {String(pendingRequestsDisplay).padStart(2, '0')}
            </span>
            {!isRealMode && <div className="wm-metric-trend-block">
              <span className="wm-metric-trend-pct wm-metric-trend-pct--good">↓ 12%</span>
              <span className="wm-metric-trend-sub">vs last month</span>
            </div>}
          </div>
          <span className="wm-metric-foot">
            {selectedZone ? `Orders awaiting ${selectedZone.name.split('·')[0].trim()} picking` : 'Awaiting warehouse dispatch'}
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

        <section className="wm-card" aria-label="Warehouse Alerts & Approvals">
          <div>
            <h3 style={{ fontSize: '19px', fontWeight: 600 }}>Warehouse Alerts & Approvals</h3>
            <button
              type="button"
              className="wm-link-btn"
              style={{ marginTop: '4px', fontSize: '11px' }}
              onClick={() => onNavigate('exceptions')}
            >
              View All
            </button>
          </div>

          <div className="wm-alerts-stack">
            {isRealMode ? (
              realAlerts.map((alert) => (
                <button
                  key={alert.key}
                  type="button"
                  className="wm-alert-tile"
                  onClick={() => onNavigate(alert.page)}
                >
                  <img src={alert.icon} alt="" className="wm-alert-tile-icon" />
                  <div className="wm-alert-tile-body">
                    <strong>{alert.title}</strong>
                    <small>
                      <WarehouseIcon name="clock" size={11} /> {alert.meta}
                    </small>
                  </div>
                  <span className="wm-alert-review-tag">Review</span>
                </button>
              ))
            ) : (
              <>
                <button
                  type="button"
                  className="wm-alert-tile"
                  onClick={() => onNavigate('requests')}
                >
                  <img
                    src="/figma-assets/warehouse/alert-po.svg"
                    alt=""
                    className="wm-alert-tile-icon"
                  />
                  <div className="wm-alert-tile-body">
                    <strong>Purchase Order Confirmed</strong>
                    <small>
                      <WarehouseIcon name="clock" size={11} /> 5 min ago
                    </small>
                  </div>
                  <span className="wm-alert-review-tag">Review</span>
                </button>

                <button
                  type="button"
                  className="wm-alert-tile"
                  onClick={() => onNavigate('exceptions')}
                >
                  <img
                    src="/figma-assets/warehouse/alert-fragile.svg"
                    alt=""
                    className="wm-alert-tile-icon"
                  />
                  <div className="wm-alert-tile-body">
                    <strong>Damaged Goods Reported</strong>
                    <small>
                      <WarehouseIcon name="clock" size={11} /> 18 min ago
                    </small>
                  </div>
                  <span className="wm-alert-review-tag">Review</span>
                </button>

                <button
                  type="button"
                  className="wm-alert-tile"
                  onClick={() => onNavigate('adjustments')}
                >
                  <img
                    src="/figma-assets/warehouse/alert-adj.svg"
                    alt=""
                    className="wm-alert-tile-icon"
                  />
                  <div className="wm-alert-tile-body">
                    <strong>Warehouse Adjustments</strong>
                    <small>
                      <WarehouseIcon name="clock" size={11} /> 45 min ago
                    </small>
                  </div>
                  <span className="wm-alert-review-tag">Review</span>
                </button>

                <button
                  type="button"
                  className="wm-alert-tile"
                  onClick={() => onNavigate('adjustments')}
                >
                  <img
                    src="/figma-assets/warehouse/alert-variance.svg"
                    alt=""
                    className="wm-alert-tile-icon"
                  />
                  <div className="wm-alert-tile-body">
                    <strong>Stock Count Variances</strong>
                    <small>
                      <WarehouseIcon name="clock" size={11} /> 1 h ago
                    </small>
                  </div>
                  <span className="wm-alert-review-tag">Review</span>
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--full"
            onClick={() => onNavigate('exceptions')}
          >
            <WarehouseIcon name="arrowUpRight" size={17} />
            <span>View All Alerts</span>
          </button>
        </section>
      </div>

      {/* 4. Bottom Supporting Metrics (Figma 572:2489) */}
      <div className="wm-supporting-grid">
        <div
          className="wm-supporting-card"
          onClick={() => onNavigate('history')}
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
              <span className="wm-supporting-val wm-supporting-val--olive">{isRealMode ? logs.length : 87}</span>
              <div className="wm-supporting-delta">
                <strong>{isRealMode ? 'Live' : '↑ 10%'}</strong>
                <small>{isRealMode ? 'logged events' : 'than yesterday'}</small>
              </div>
            </div>
          </div>
        </div>

        <div
          className="wm-supporting-card"
          onClick={() => onNavigate('reports')}
          role="button"
          tabIndex={0}
        >
          <img
            src="/figma-assets/warehouse/metric-accuracy.svg"
            alt=""
            className="wm-supporting-icon"
          />
          <div className="wm-supporting-body">
            <h4>Stock Accuracy</h4>
            <div className="wm-supporting-val-row">
              <span className="wm-supporting-val wm-supporting-val--teal">{isRealMode ? liveAccuracyPct : '98.4%'}</span>
              <div className="wm-supporting-delta">
                <strong>{isRealMode ? 'Approved counts' : '↑ 22%'}</strong>
                <small>{isRealMode ? 'without variance' : 'within 7 days'}</small>
              </div>
            </div>
          </div>
        </div>

        <div
          className="wm-supporting-card"
          onClick={() => onNavigate('requests')}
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
                {isRealMode ? String(liveBranchesCount).padStart(2, '0') : '06'}
              </span>
              <div className="wm-supporting-delta">
                <strong>{isRealMode ? 'Active' : '↑ 20%'}</strong>
                <small>{isRealMode ? 'branch hubs' : 'new branches'}</small>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
