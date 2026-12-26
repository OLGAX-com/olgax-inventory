import { useEffect, useState } from 'react'
import type { PurchasingData, PurchasingRoute, PurchasingWorkspaceService } from '../types/domain'
import { ActionBar, Metrics } from '../components/WorkspaceUI'
import { DashboardOrders } from '../dashboard/DashboardOrders'
import { RecentQuotations, SavedDrafts } from '../dashboard/SavedRecords'
import { WorkQueue } from '../dashboard/WorkQueue'
import type { Workspace } from '../../supplier/types/portal'
import type { OrderFilters as Filters } from '../types/types'
import { OrderFilters } from '../components/OrderFilters'
import { isWarehouseLowStock } from '../services/realStockPositionService'
import {
  countLabel,
  filterDashboardRows,
  filterRealDrafts,
  getDashboardRows,
  getRealDraftMetrics,
  getWorkspaceCounts,
} from '../utils/realDashboard'
import {
  filterQuotationActivity,
  getQuotationActivityReport,
  monthChoices,
  quotationSupplierOptions,
} from '../utils/quotationActivity'
import { useRealQuotations } from '../hooks/useRealQuotations'

const recentQuotationCount = 5

export function RealDraftDashboard({
  data,
  filters,
  onFiltersChange,
  navigate,
  service,
  workspace,
  error,
  refresh,
}: {
  data: PurchasingData
  filters: Filters
  onFiltersChange: (filters: Filters) => void
  workspace?: Workspace
  error?: string
  refresh: () => void
  navigate: (route: PurchasingRoute) => void
  service: PurchasingWorkspaceService
}) {
  const { month, search, supplierId } = filters
  const [lowStock, setLowStock] = useState<number>()
  const [pendingReplenishments, setPendingReplenishments] = useState<number>()
  const [regularSchedulesCount, setRegularSchedulesCount] = useState<number>()
  useEffect(() => {
    let active = true
    service
      .getStockPositions?.()
      .then((positions) => {
        if (active) setLowStock(positions.filter(isWarehouseLowStock).length)
      })
      .catch(() => {
        if (active) setLowStock(undefined)
      })
    service
      .getReplenishmentRequests?.()
      .then((rows) => {
        if (active)
          setPendingReplenishments(
            rows.filter((r) => r.status === 'Pending' || r.status === 'In Progress').length,
          )
      })
      .catch(() => {
        if (active) setPendingReplenishments(undefined)
      })
    service
      .getRegularPurchases?.()
      .then((rows) => {
        if (active) setRegularSchedulesCount(rows.length)
      })
      .catch(() => {
        if (active) setRegularSchedulesCount(undefined)
      })
    return () => {
      active = false
    }
  }, [service])
  const counts = getWorkspaceCounts(workspace)
  const { state: quotationState, retry } = useRealQuotations(service)
  const metrics = getRealDraftMetrics(data)
  const drafts = filterRealDrafts(data, search, supplierId).filter(
    (order) => !month || order.createdOn.startsWith(month),
  )
  const quotations = quotationState.status === 'ready' ? quotationState.quotations : []
  const recentQuotes = filterQuotationActivity(quotations, filters).slice(0, recentQuotationCount)
  const quotationMetrics = getQuotationActivityReport(quotations)
  const suppliers = new Map(quotationSupplierOptions(quotations, data))
  const rows = getDashboardRows(data, workspace?.orders ?? [])
  for (const row of rows)
    if (row.supplierName && !suppliers.has(row.supplierId))
      suppliers.set(row.supplierId, row.supplierName)
  const visible = filterDashboardRows(rows, filters, suppliers)
  const months = monthChoices([
    ...rows.map((row) => row.date),
    ...quotations.map((quotation) => quotation.createdAtUtc),
  ])
  return (
    <>
      <div className="p01-demo-notice" role={error ? 'alert' : 'status'}>
        <strong>REAL MODE</strong> ·{' '}
        {error ??
          (workspace
            ? 'Saved drafts and issued orders from your purchasing account.'
            : 'Loading issued purchase orders...')}
        <button type="button" onClick={refresh}>
          {error ? 'Retry' : 'Refresh orders'}
        </button>
      </div>
      <Metrics
        items={[
          {
            label: 'Open purchase orders',
            value: countLabel(counts.openOrders),
            note: 'Outstanding issued orders',
          },
          {
            label: 'Awaiting action',
            value: countLabel(counts.pendingProposals),
            note: 'Supplier proposals requiring review',
          },
          {
            label: 'Partially received',
            value: countLabel(counts.partlyReceived),
            note: 'Warehouse receipts pending',
          },
        ]}
      />
      <div className="p01-filters">
        <OrderFilters
          filters={filters}
          onChange={onFiltersChange}
          prefix="desktop"
          months={months}
          statuses={[...new Set(rows.map((row) => row.status))]}
          suppliers={Array.from(suppliers, ([id, name]) => ({ id, name }))}
        />
      </div>
      <div className="p01-columns">
        <DashboardOrders
          rows={visible}
          hasOrders={rows.length > 0}
          supplierNames={suppliers}
          filters={filters}
          onFiltersChange={onFiltersChange}
          navigate={navigate}
        />
        <WorkQueue
          counts={counts}
          lowStock={lowStock}
          pendingReplenishments={pendingReplenishments}
          regularSchedulesCount={regularSchedulesCount}
          navigate={navigate}
        />
      </div>
      <ActionBar
        title="Purchase order monitoring"
        note="Review stock alerts and prepare orders for your suppliers."
      >
        <button onClick={() => navigate({ screen: 'P02' })}>View low-stock alerts</button>
        <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>
          Create new PO
        </button>
      </ActionBar>
      <details className="p01-activity">
        <summary>Drafts and quotations</summary>
        <div className="p-history-heading">
          <p className="p01-muted">
            {metrics.draftCount} drafts · {metrics.lineCount} lines
            {quotationState.status === 'ready' &&
              ` · ${quotationMetrics.quotationCount} quotations · ${quotationMetrics.lineCount} quoted lines`}
          </p>
        </div>
        <SavedDrafts data={data} drafts={drafts} navigate={navigate} />
        <RecentQuotations
          state={quotationState}
          quotations={recentQuotes}
          retry={retry}
          navigate={navigate}
        />
        <ActionBar
          title="Purchasing workspace"
          note="Review saved activity or prepare a new order."
        >
          <button type="button" onClick={() => navigate({ screen: 'P03' })}>
            Open reports
          </button>
          <button type="button" onClick={() => navigate({ screen: 'P08' })}>
            Open history
          </button>
          <button type="button" onClick={() => navigate({ screen: 'P06' })}>
            Compare quotations
          </button>
          <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>
            Create a Draft
          </button>
        </ActionBar>
      </details>
    </>
  )
}
