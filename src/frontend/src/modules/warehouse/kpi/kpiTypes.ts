export type KpiCode =
  | 'inventory_accuracy'
  | 'stock_availability'
  | 'inventory_turnover'
  | 'stockout_rate'
  | 'order_fulfillment'
  | 'picking_accuracy'
  | 'space_utilization'
  | 'wastage_rate'
  | 'shrinkage_rate'
  | 'receiving_accuracy'
  | 'ontime_dispatch'
  | 'supplier_ontime'
  | 'dead_stock'
  | 'warehouse_productivity'
  | 'order_processing_time'
  | 'expiry_rate'

export type KpiCategory =
  | 'Accuracy'
  | 'Availability'
  | 'Fulfillment'
  | 'Cost & Loss'
  | 'Operations'

export type KpiDirection = 'higher_is_better' | 'lower_is_better'

export type KpiStatus =
  | 'target_achieved'
  | 'good'
  | 'needs_improvement'
  | 'critical'
  | 'no_data'

export type KpiPeriodPreset =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'custom'

export interface KpiDateFilter {
  preset: KpiPeriodPreset
  customFrom: string
  customTo: string
  warehouseId: string
}

export interface KpiThresholds {
  /** Minimum value (higher_is_better) or maximum value (lower_is_better) for Blue (Good) */
  good: number
  /** Minimum value (higher_is_better) or maximum value (lower_is_better) for Orange (Needs Improvement). Beyond this is Red (Critical). */
  warning: number
}

export interface KpiDefinition {
  id: string
  code: KpiCode
  name: string
  description: string
  category: KpiCategory
  unit: '%' | 'x' | 'orders/hr' | 'hrs'
  direction: KpiDirection
  formulaText: string
  targetValue: number
  previousValue: number | null
  thresholds: KpiThresholds
  weight: number
  warehouseId: string
  active: boolean
  staffRelevant: boolean
  lastUpdated: string
}

export interface KpiOperationalInputs {
  accuratelyCountedItems: number
  totalCountedItems: number
  availableActiveSkus: number
  requiredActiveSkus: number
  costOfGoodsSoldLkr: number
  averageInventoryValueLkr: number
  unfulfilledDemandLines: number
  totalDemandLines: number
  fullyFulfilledOrders: number
  totalEligibleOrders: number
  correctlyPickedLines: number
  totalPickedLines: number
  occupiedCapacityUnits: number
  totalUsableCapacityUnits: number
  wastedInventoryValueLkr: number
  totalHandledInventoryValueLkr: number
  unexplainedLossValueLkr: number
  expectedInventoryValueLkr: number
  accuratelyReceivedPoLines: number
  totalReceivedPoLines: number
  onTimeDispatches: number
  totalDueDispatches: number
  onTimeSupplierDeliveries: number
  totalSupplierDeliveries: number
  deadStockValueLkr: number
  totalInventoryValueLkr: number
  totalProcessedOrders: number
  totalLaborHours: number
  totalProcessingHours: number
  expiredInventoryValueLkr: number
}

export interface KpiComputedMetric {
  definition: KpiDefinition
  currentValue: number | null
  achievementPct: number | null
  deltaValue: number | null
  deltaImproved: boolean | null
  status: KpiStatus
  statusLabel: string
  missingReason?: string
}

export interface KpiAlert {
  id: string
  kpiCode: KpiCode
  title: string
  detail: string
  severity: 'critical' | 'warning' | 'info'
  triggeredAt: string
  targetPage: 'inventory' | 'requests' | 'adjustments' | 'locations' | 'exceptions' | 'sop'
  acknowledged: boolean
}

export interface KpiTrendPoint {
  label: string
  overallScore: number
  targetScore: number
  inventoryAccuracy: number
  orderFulfillment: number
  pickingAccuracy: number
  productivity: number
  receivedUnits: number
  dispatchedUnits: number
  wastageLkr: number
  expiredLkr: number
  supplierOnTime: number
  spaceUtilization: number
}

export type KpiReportType =
  | 'warehouse_kpi_performance'
  | 'inventory_accuracy'
  | 'stock_movement'
  | 'warehouse_productivity'
  | 'wastage_and_shrinkage'
  | 'supplier_delivery_performance'
  | 'order_fulfillment'
  | 'warehouse_capacity_utilization'

export interface KpiDashboardResponse {
  mode: 'demo' | 'real'
  dataSourceAvailable: boolean
  missingSources: string[]
  warehouseName: string
  warehouseId: string
  generatedAt: string
  metrics: KpiComputedMetric[]
  overallScore: number | null
  alerts: KpiAlert[]
  trends: KpiTrendPoint[]
}
