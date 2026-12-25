import type { KpiStatus, KpiReportType } from './kpiTypes'

export const statusBadgeMap: Record<KpiStatus, { cls: string; dot: string; label: string }> = {
  target_achieved: { cls: 'wm-kpi-badge--green', dot: '#16a34a', label: 'Target Achieved' },
  good: { cls: 'wm-kpi-badge--blue', dot: '#2563eb', label: 'Good' },
  needs_improvement: { cls: 'wm-kpi-badge--orange', dot: '#d97706', label: 'Needs Improvement' },
  critical: { cls: 'wm-kpi-badge--red', dot: '#dc2626', label: 'Critical' },
  no_data: { cls: 'wm-kpi-badge--muted', dot: '#94a3b8', label: 'No Source Data' },
}

export const reportOptions: { value: KpiReportType; label: string }[] = [
  { value: 'warehouse_kpi_performance', label: 'Warehouse KPI Performance' },
  { value: 'inventory_accuracy', label: 'Inventory Accuracy' },
  { value: 'stock_movement', label: 'Stock Movement' },
  { value: 'warehouse_productivity', label: 'Warehouse Productivity' },
  { value: 'wastage_and_shrinkage', label: 'Wastage & Shrinkage' },
  { value: 'supplier_delivery_performance', label: 'Supplier Delivery Performance' },
  { value: 'order_fulfillment', label: 'Order Fulfillment' },
  { value: 'warehouse_capacity_utilization', label: 'Warehouse Capacity Utilization' },
]
