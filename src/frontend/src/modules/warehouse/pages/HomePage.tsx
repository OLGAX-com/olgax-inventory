import { useEffect, useMemo, useState } from 'react'
import type { WarehouseReportsApi } from '../../../services/api/warehouseApiTypes'
import { HomeActivity } from '../components/home/HomeActivity'
import { HomeAlerts } from '../components/home/HomeAlerts'
import { HomeDepartmentFilter } from '../components/home/HomeDepartmentFilter'
import { HomeMetrics } from '../components/home/HomeMetrics'
import { StockMovementChart } from '../components/home/StockMovementChart'
import { buildWarehouseAlerts } from '../components/home/warehouseAlerts'
import { WarehouseBanner } from '../components/WarehouseBanner'
import type { MovementBar, MovementPeriod } from '../data/demo/movement'
import { movementDataByPeriod } from '../data/demo/movement'
import { useWarehouse } from '../data/warehouseStore'
import type { WarehousePage, WarehouseProduct } from '../types/warehouseTypes'

export function HomePage({ onNavigate }: { onNavigate: (p: WarehousePage) => void }) {
  const {
    products,
    requests,
    adjustments,
    exceptions,
    replenishments,
    inboundPurchaseOrders,
    zones,
    isRealMode,
    realSummary,
    fetchReports,
  } = useWarehouse()
  const [period, setPeriod] = useState<MovementPeriod>('10d')
  const [selectedDepartment, setSelectedDepartment] = useState<string>('All')
  const [reportError, setReportError] = useState('')
  const [retry, setRetry] = useState(0)
  const [loadedPeriod, setLoadedPeriod] = useState('')
  const [realReport, setRealReport] = useState<WarehouseReportsApi | null>(null)
  const [hoveredBar, setHoveredBar] = useState<MovementBar | null>(null)

  useEffect(() => {
    if (!isRealMode) return
    let active = true
    const periodParam =
      period === '7d' ? 'Last 7 days' : period === '30d' ? 'Last 30 days' : 'Last 10 days'
    void fetchReports({ period: periodParam })
      .then((data) => {
        if (active && data) {
          setRealReport(data)
          setLoadedPeriod(period)
          setReportError('')
        }
      })
      .catch((reason) => {
        if (active)
          setReportError(
            reason instanceof Error ? reason.message : 'Could not load stock movement.',
          )
      })
    return () => {
      active = false
    }
  }, [isRealMode, period, fetchReports, retry])

  const pendingRequestsCount = requests.filter((r) => r.status === 'Pending').length
  const lowStockCount = products.filter((p) => p.status === 'Low Stock').length
  const outOfStockCount = products.filter((p) => p.stock === 0).length
  const bars =
    isRealMode && realReport && loadedPeriod === period && !reportError
      ? realReport.movementSeries.map((m) => ({
          day: m.day.toUpperCase(),
          received: m.received,
          issued: m.dispatched,
        }))
      : isRealMode
        ? []
        : movementDataByPeriod[period]
  const chartScaleMax =
    isRealMode && realReport ? Math.max(300, ...bars.flatMap((b) => [b.received, b.issued])) : 3000

  const realAlerts = isRealMode
    ? buildWarehouseAlerts({
        requests,
        adjustments,
        exceptions,
        replenishments,
        openOrderCount: inboundPurchaseOrders.length,
      })
    : []

  const reviewedCounts = adjustments.filter((a) => a.status === 'Approved')
  const liveAccuracyPct = reviewedCounts.length
    ? `${((reviewedCounts.filter((a) => a.variance === 0).length * 100) / reviewedCounts.length).toFixed(1)}%`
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
        p.category.toLowerCase().includes(selectedZone.category.toLowerCase()),
    )
  }, [products, selectedZone])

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
          r.items.some((item) =>
            deptFilteredProducts.some((p: WarehouseProduct) => p.sku === item.sku),
          ),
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
      <HomeDepartmentFilter
        selectedDepartment={selectedDepartment}
        setSelectedDepartment={setSelectedDepartment}
        selectedZone={selectedZone}
      />

      <HomeMetrics
        onNavigate={onNavigate}
        selectedZone={selectedZone}
        totalSkusDisplay={totalSkusDisplay}
        lowStockDisplay={lowStockDisplay}
        outOfStockDisplay={outOfStockDisplay}
        pendingRequestsDisplay={pendingRequestsDisplay}
      />

      {isRealMode &&
        !bars.length &&
        (reportError ? (
          <div role="alert" className="wm-notice-strip">
            {reportError}
            <button type="button" onClick={() => setRetry((n) => n + 1)}>
              Retry
            </button>
          </div>
        ) : (
          <p role="status">
            {loadedPeriod === period ? 'No movements recorded.' : 'Loading stock movements…'}
          </p>
        ))}
      <div className="wm-home-main-grid">
        <StockMovementChart
          period={period}
          setPeriod={setPeriod}
          hoveredBar={hoveredBar}
          chartScaleMax={chartScaleMax}
          bars={bars}
          setHoveredBar={setHoveredBar}
        />

        <HomeAlerts onNavigate={onNavigate} realAlerts={realAlerts} />
      </div>

      <HomeActivity
        onNavigate={onNavigate}
        liveAccuracyPct={liveAccuracyPct}
        liveBranchesCount={liveBranchesCount}
      />
    </div>
  )
}
