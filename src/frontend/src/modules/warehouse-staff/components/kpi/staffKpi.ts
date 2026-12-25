import { matchesSearch } from '../../../../utils/search.ts'
import type {
  KpiCode,
  KpiComputedMetric,
  KpiReportType,
  KpiStatus,
} from '../../../warehouse/kpi/kpiTypes'
import type {
  WarehouseException,
  WarehouseProduct,
  WarehouseStaffPage,
} from '../../types/warehouseStaffTypes'
import type { PillColour } from '../statusColours'

export type KpiScope = 'shift_focus' | 'all_warehouse'
export type KpiFilter = { scope: KpiScope; status: KpiStatus | 'All'; search: string }

/** KPIs that floor staff can influence during a shift. */
export const staffFocusCodes = new Set<KpiCode>([
  'inventory_accuracy',
  'picking_accuracy',
  'receiving_accuracy',
  'space_utilization',
  'warehouse_productivity',
  'order_processing_time',
  'wastage_rate',
  'expiry_rate',
])

export const statusPillMeta: Record<
  KpiStatus,
  { colour: PillColour; label: string; barCls: string }
> = {
  target_achieved: {
    colour: 'green',
    label: 'Target Achieved',
    barCls: 'ws-kpi-fill--green',
  },
  good: { colour: 'blue', label: 'Good', barCls: 'ws-kpi-fill--blue' },
  needs_improvement: {
    colour: 'amber',
    label: 'Needs Improvement',
    barCls: 'ws-kpi-fill--orange',
  },
  critical: { colour: 'red', label: 'Critical', barCls: 'ws-kpi-fill--red' },
  no_data: { colour: 'amber', label: 'No Data', barCls: 'ws-kpi-fill--muted' },
}

export const reportOptions: { value: KpiReportType; label: string }[] = [
  { value: 'warehouse_kpi_performance', label: 'Shift KPI Performance' },
  { value: 'inventory_accuracy', label: 'Inventory Accuracy' },
  { value: 'stock_movement', label: 'Stock Movement' },
  { value: 'warehouse_productivity', label: 'Shift Productivity' },
  { value: 'wastage_and_shrinkage', label: 'Wastage & Shrinkage' },
  { value: 'supplier_delivery_performance', label: 'Supplier Delivery SLA' },
  { value: 'order_fulfillment', label: 'Order Fulfillment' },
  { value: 'warehouse_capacity_utilization', label: 'Space Utilization' },
]

/** The page where staff can work on the problem behind an alert. */
export function alertDestination(code: KpiCode): { page: WarehouseStaffPage; actionLabel: string } {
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

export function filterKpis(metrics: KpiComputedMetric[], { scope, status, search }: KpiFilter) {
  return metrics.filter(
    ({ definition, status: metricStatus }) =>
      (scope === 'all_warehouse' || staffFocusCodes.has(definition.code)) &&
      (status === 'All' || metricStatus === status) &&
      matchesSearch(search, [definition.name, definition.formulaText, definition.category]),
  )
}

export type ExpiryWatchItem = {
  key: string
  sku: string
  name: string
  batch: string
  status: string
  colour: PillColour
  quantity: number
}

/** Batches with a damage or expiry report, for the expiry monitor. */
export function reportedBatches(exceptions: WarehouseException[]): ExpiryWatchItem[] {
  return exceptions
    .filter(({ type }) => type === 'Expired' || type === 'Near Expiry' || type === 'Damaged')
    .map((item) => ({
      key: item.id,
      sku: item.sku,
      name: item.product,
      batch: item.batch || 'N/A',
      status: item.type,
      colour: item.type === 'Expired' ? 'red' : 'amber',
      quantity: item.qty,
    }))
}

/** Demo mode shows some stored batches when nothing was reported. */
export function storedBatches(products: WarehouseProduct[]): ExpiryWatchItem[] {
  return products.slice(0, 4).map((product) => ({
    key: product.sku,
    sku: product.sku,
    name: product.name,
    batch: product.batch,
    status: `Exp ${product.expiry}`,
    colour: 'blue',
    quantity: product.stock,
  }))
}
