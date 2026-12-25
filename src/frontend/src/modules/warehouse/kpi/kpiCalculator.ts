import type {
  KpiAlert,
  KpiCode,
  KpiComputedMetric,
  KpiDateFilter,
  KpiDefinition,
  KpiOperationalInputs,
  KpiStatus,
} from './kpiTypes'

export function safeDivide(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
): number | null {
  if (
    numerator === null ||
    numerator === undefined ||
    denominator === null ||
    denominator === undefined
  ) {
    return null
  }
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null
  }
  return numerator / denominator
}

export function round2(val: number): number {
  return Math.round(val * 100) / 100
}

export function formatLkr(amount: number): string {
  return `LKR ${Math.round(amount).toLocaleString('en-LK')}`
}

export function formatKpiValue(value: number | null, unit: KpiDefinition['unit']): string {
  if (value === null || !Number.isFinite(value)) return '—'
  if (unit === '%') return `${value.toFixed(1)}%`
  if (unit === 'x') return `${value.toFixed(2)}x`
  if (unit === 'orders/hr') return `${value.toFixed(1)}/hr`
  return `${value.toFixed(2)} hrs`
}

/** Lower is better for some KPIs, so their limit is a maximum instead of a minimum. */
export function formatThreshold(
  value: number,
  { unit, direction }: Pick<KpiDefinition, 'unit' | 'direction'>,
): string {
  return `${direction === 'higher_is_better' ? '≥' : '≤'} ${formatKpiValue(value, unit)}`
}

/** Checks the target typed in a revision request. The API applies the same limits. */
export function isValidKpiTarget(input: string, unit: KpiDefinition['unit']): boolean {
  const target = Number(input)
  return (
    input.trim() !== '' && Number.isFinite(target) && target >= 0 && (unit !== '%' || target <= 100)
  )
}

/** Explains why a custom period cannot be loaded, or returns an empty text. */
export function kpiDateRangeError({
  preset,
  customFrom,
  customTo,
}: Pick<KpiDateFilter, 'preset' | 'customFrom' | 'customTo'>): string {
  const reversed = preset === 'custom' && customFrom && customTo && customFrom > customTo
  return reversed ? 'The start date must be on or before the end date.' : ''
}

export function calculateRawKpiValue(code: KpiCode, inputs: KpiOperationalInputs): number | null {
  const pct = (n: number, d: number) => {
    const ratio = safeDivide(n, d)
    return ratio === null ? null : round2(ratio * 100)
  }

  switch (code) {
    case 'inventory_accuracy':
      return pct(inputs.accuratelyCountedItems, inputs.totalCountedItems)
    case 'stock_availability':
      return pct(inputs.availableActiveSkus, inputs.requiredActiveSkus)
    case 'inventory_turnover': {
      const ratio = safeDivide(inputs.costOfGoodsSoldLkr, inputs.averageInventoryValueLkr)
      return ratio === null ? null : round2(ratio)
    }
    case 'stockout_rate':
      return pct(inputs.unfulfilledDemandLines, inputs.totalDemandLines)
    case 'order_fulfillment':
      return pct(inputs.fullyFulfilledOrders, inputs.totalEligibleOrders)
    case 'picking_accuracy':
      return pct(inputs.correctlyPickedLines, inputs.totalPickedLines)
    case 'space_utilization':
      return pct(inputs.occupiedCapacityUnits, inputs.totalUsableCapacityUnits)
    case 'wastage_rate':
      return pct(inputs.wastedInventoryValueLkr, inputs.totalHandledInventoryValueLkr)
    case 'shrinkage_rate':
      return pct(inputs.unexplainedLossValueLkr, inputs.expectedInventoryValueLkr)
    case 'receiving_accuracy':
      return pct(inputs.accuratelyReceivedPoLines, inputs.totalReceivedPoLines)
    case 'ontime_dispatch':
      return pct(inputs.onTimeDispatches, inputs.totalDueDispatches)
    case 'supplier_ontime':
      return pct(inputs.onTimeSupplierDeliveries, inputs.totalSupplierDeliveries)
    case 'dead_stock':
      return pct(inputs.deadStockValueLkr, inputs.totalInventoryValueLkr)
    case 'warehouse_productivity': {
      const ratio = safeDivide(inputs.totalProcessedOrders, inputs.totalLaborHours)
      return ratio === null ? null : round2(ratio)
    }
    case 'order_processing_time': {
      const ratio = safeDivide(inputs.totalProcessingHours, inputs.totalProcessedOrders)
      return ratio === null ? null : round2(ratio)
    }
    case 'expiry_rate':
      return pct(inputs.expiredInventoryValueLkr, inputs.totalHandledInventoryValueLkr)
  }
}

export function evaluateKpiStatus(value: number | null, def: KpiDefinition): KpiStatus {
  if (value === null || !Number.isFinite(value)) return 'no_data'
  if (def.direction === 'higher_is_better') {
    if (value >= def.targetValue) return 'target_achieved'
    if (value >= def.thresholds.good) return 'good'
    if (value >= def.thresholds.warning) return 'needs_improvement'
    return 'critical'
  }
  // lower_is_better: lower value is better performance
  if (value <= def.targetValue) return 'target_achieved'
  if (value <= def.thresholds.good) return 'good'
  if (value <= def.thresholds.warning) return 'needs_improvement'
  return 'critical'
}

export function statusDisplayLabel(status: KpiStatus): string {
  switch (status) {
    case 'target_achieved':
      return 'Target Achieved'
    case 'good':
      return 'Good'
    case 'needs_improvement':
      return 'Needs Improvement'
    case 'critical':
      return 'Critical'
    case 'no_data':
      return 'No Source Data'
  }
}

export function computeAchievementPct(value: number | null, def: KpiDefinition): number | null {
  if (value === null || !Number.isFinite(value)) return null
  if (def.direction === 'higher_is_better') {
    if (def.targetValue <= 0) return null
    return round2(Math.min(125, Math.max(0, (value / def.targetValue) * 100)))
  }
  // lower_is_better
  if (value <= def.targetValue) return 100
  if (def.targetValue <= 0) {
    return value === 0 ? 100 : Math.max(10, round2(100 - value * 10))
  }
  return round2(Math.min(100, Math.max(0, (def.targetValue / value) * 100)))
}

export function computeKpiMetric(
  def: KpiDefinition,
  inputs: KpiOperationalInputs | null,
  missingReason?: string,
): KpiComputedMetric {
  const currentValue = inputs ? calculateRawKpiValue(def.code, inputs) : null
  const status = evaluateKpiStatus(currentValue, def)
  const achievementPct = computeAchievementPct(currentValue, def)

  let deltaValue: number | null = null
  let deltaImproved: boolean | null = null
  if (currentValue !== null && def.previousValue !== null) {
    deltaValue = round2(currentValue - def.previousValue)
    deltaImproved = def.direction === 'higher_is_better' ? deltaValue >= 0 : deltaValue <= 0
  }

  return {
    definition: def,
    currentValue,
    achievementPct,
    deltaValue,
    deltaImproved,
    status,
    statusLabel: statusDisplayLabel(status),
    missingReason:
      currentValue === null
        ? missingReason || 'Source records unavailable for selected period'
        : undefined,
  }
}

export function computeOverallScore(metrics: KpiComputedMetric[]): number | null {
  const activeMeasured = metrics.filter((m) => m.definition.active && m.achievementPct !== null)
  if (activeMeasured.length === 0) return null

  const totalWeight = activeMeasured.reduce((acc, m) => acc + Math.max(0, m.definition.weight), 0)
  if (totalWeight <= 0) {
    const avg =
      activeMeasured.reduce((acc, m) => acc + Math.min(100, m.achievementPct || 0), 0) /
      activeMeasured.length
    return round2(avg)
  }

  const weighted = activeMeasured.reduce(
    (acc, m) => acc + Math.min(100, m.achievementPct || 0) * Math.max(0, m.definition.weight),
    0,
  )
  return round2(weighted / totalWeight)
}

export function generateKpiAlerts(
  metrics: KpiComputedMetric[],
  overallScore: number | null,
  nearExpiryBatchCount: number,
): KpiAlert[] {
  const alerts: KpiAlert[] = []
  const byCode = new Map(metrics.map((m) => [m.definition.code, m]))

  const checkMetric = (
    code: KpiCode,
    title: string,
    targetPage: KpiAlert['targetPage'],
    extraDetail?: string,
  ) => {
    const m = byCode.get(code)
    if (!m || !m.definition.active || m.currentValue === null) return
    if (m.status === 'critical' || m.status === 'needs_improvement') {
      alerts.push({
        id: `alert-${code}`,
        kpiCode: code,
        title,
        detail:
          extraDetail ||
          `Current ${formatKpiValue(m.currentValue, m.definition.unit)} vs target ${formatKpiValue(m.definition.targetValue, m.definition.unit)}.`,
        severity: m.status === 'critical' ? 'critical' : 'warning',
        triggeredAt: m.definition.lastUpdated,
        targetPage,
        acknowledged: false,
      })
    }
  }

  checkMetric('stock_availability', 'Stock availability below target', 'inventory')
  checkMetric('inventory_accuracy', 'Inventory accuracy decreased below threshold', 'adjustments')
  checkMetric('wastage_rate', 'Inventory wastage exceeds allowed limit', 'exceptions')
  checkMetric('space_utilization', 'Warehouse storage capacity approaching limit', 'locations')
  checkMetric('dead_stock', 'Dead stock exceeds configured threshold', 'inventory')
  checkMetric('ontime_dispatch', 'Order dispatches delayed vs SLA target', 'requests')
  checkMetric('supplier_ontime', 'Supplier deliveries delayed against schedule', 'requests')
  checkMetric('expiry_rate', 'Inventory expiry loss requires immediate rotation', 'exceptions')

  if (nearExpiryBatchCount > 0) {
    alerts.push({
      id: 'alert-near-expiry',
      kpiCode: 'expiry_rate',
      title: `${nearExpiryBatchCount} SKU batch(es) approaching expiry`,
      detail: 'FEFO markdown or priority branch transfer recommended before expiration.',
      severity: 'warning',
      triggeredAt: 'Today · Live',
      targetPage: 'exceptions',
      acknowledged: false,
    })
  }

  if (overallScore !== null && overallScore < 90) {
    alerts.push({
      id: 'alert-overall-perf',
      kpiCode: 'order_fulfillment',
      title: 'Overall warehouse performance below 90% target',
      detail: `Weighted Warehouse KPI Score is ${overallScore.toFixed(1)}%. Review critical & orange KPIs.`,
      severity: overallScore < 75 ? 'critical' : 'warning',
      triggeredAt: 'Today · Live',
      targetPage: 'sop',
      acknowledged: false,
    })
  }

  return alerts
}
