import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateRawKpiValue,
  computeKpiMetric,
  computeOverallScore,
  evaluateKpiStatus,
  generateKpiAlerts,
  safeDivide,
} from '../src/modules/warehouse/kpi/kpiCalculator.ts'
import type { KpiDefinition, KpiOperationalInputs } from '../src/modules/warehouse/kpi/kpiTypes.ts'

const sampleInputs: KpiOperationalInputs = {
  accuratelyCountedItems: 99,
  totalCountedItems: 100,
  availableActiveSkus: 48,
  requiredActiveSkus: 50,
  costOfGoodsSoldLkr: 13_000_000,
  averageInventoryValueLkr: 2_000_000,
  unfulfilledDemandLines: 2,
  totalDemandLines: 100,
  fullyFulfilledOrders: 95,
  totalEligibleOrders: 100,
  correctlyPickedLines: 198,
  totalPickedLines: 200,
  occupiedCapacityUnits: 850,
  totalUsableCapacityUnits: 1000,
  wastedInventoryValueLkr: 25_000,
  totalHandledInventoryValueLkr: 2_500_000,
  unexplainedLossValueLkr: 10_000,
  expectedInventoryValueLkr: 2_500_000,
  accuratelyReceivedPoLines: 98,
  totalReceivedPoLines: 100,
  onTimeDispatches: 94,
  totalDueDispatches: 100,
  onTimeSupplierDeliveries: 45,
  totalSupplierDeliveries: 50,
  deadStockValueLkr: 50_000,
  totalInventoryValueLkr: 2_500_000,
  totalProcessedOrders: 180,
  totalLaborHours: 10,
  totalProcessingHours: 270,
  expiredInventoryValueLkr: 15_000,
}

const makeDef = (
  partial: Partial<KpiDefinition> & Pick<KpiDefinition, 'code' | 'direction' | 'targetValue'>,
): KpiDefinition => ({
  id: `test-${partial.code}`,
  name: partial.code,
  description: 'Test KPI',
  category: 'Operations',
  unit: '%',
  formulaText: 'Test formula',
  previousValue: null,
  thresholds: { good: 90, warning: 80 },
  weight: 10,
  warehouseId: 'WH_001',
  active: true,
  staffRelevant: true,
  lastUpdated: '2026-11-28',
  ...partial,
})

test('safeDivide handles zero, negative, and null denominators gracefully', () => {
  assert.equal(safeDivide(100, 0), null)
  assert.equal(safeDivide(100, -5), null)
  assert.equal(safeDivide(100, null), null)
  assert.equal(safeDivide(50, 200), 0.25)
})

test('all 16 KPI formulas calculate exact expected values', () => {
  assert.equal(calculateRawKpiValue('inventory_accuracy', sampleInputs), 99)
  assert.equal(calculateRawKpiValue('stock_availability', sampleInputs), 96)
  assert.equal(calculateRawKpiValue('inventory_turnover', sampleInputs), 6.5)
  assert.equal(calculateRawKpiValue('stockout_rate', sampleInputs), 2)
  assert.equal(calculateRawKpiValue('order_fulfillment', sampleInputs), 95)
  assert.equal(calculateRawKpiValue('picking_accuracy', sampleInputs), 99)
  assert.equal(calculateRawKpiValue('space_utilization', sampleInputs), 85)
  assert.equal(calculateRawKpiValue('wastage_rate', sampleInputs), 1)
  assert.equal(calculateRawKpiValue('shrinkage_rate', sampleInputs), 0.4)
  assert.equal(calculateRawKpiValue('receiving_accuracy', sampleInputs), 98)
  assert.equal(calculateRawKpiValue('ontime_dispatch', sampleInputs), 94)
  assert.equal(calculateRawKpiValue('supplier_ontime', sampleInputs), 90)
  assert.equal(calculateRawKpiValue('dead_stock', sampleInputs), 2)
  assert.equal(calculateRawKpiValue('warehouse_productivity', sampleInputs), 18)
  assert.equal(calculateRawKpiValue('order_processing_time', sampleInputs), 1.5)
  assert.equal(calculateRawKpiValue('expiry_rate', sampleInputs), 0.6)
})

test('zero denominators return null currentValue and no_data status instead of NaN or Infinity', () => {
  const zeroInputs: KpiOperationalInputs = {
    ...sampleInputs,
    totalCountedItems: 0,
    totalLaborHours: 0,
    expectedInventoryValueLkr: 0,
  }
  assert.equal(calculateRawKpiValue('inventory_accuracy', zeroInputs), null)
  assert.equal(calculateRawKpiValue('warehouse_productivity', zeroInputs), null)
  assert.equal(calculateRawKpiValue('shrinkage_rate', zeroInputs), null)

  const def = makeDef({
    code: 'inventory_accuracy',
    direction: 'higher_is_better',
    targetValue: 99,
  })
  const computed = computeKpiMetric(def, zeroInputs)
  assert.equal(computed.currentValue, null)
  assert.equal(computed.status, 'no_data')
})

test('lower_is_better KPIs invert status thresholds correctly', () => {
  const wastageDef = makeDef({
    code: 'wastage_rate',
    direction: 'lower_is_better',
    targetValue: 1.0,
    thresholds: { good: 1.8, warning: 3.0 },
  })
  assert.equal(evaluateKpiStatus(0.9, wastageDef), 'target_achieved')
  assert.equal(evaluateKpiStatus(1.5, wastageDef), 'good')
  assert.equal(evaluateKpiStatus(2.4, wastageDef), 'needs_improvement')
  assert.equal(evaluateKpiStatus(3.8, wastageDef), 'critical')
})

test('weighted overall score ignores inactive KPIs and smart alerts trigger on expiry batches', () => {
  const m1 = computeKpiMetric(
    makeDef({
      code: 'inventory_accuracy',
      direction: 'higher_is_better',
      targetValue: 99,
      weight: 50,
    }),
    sampleInputs,
  )
  const m2 = computeKpiMetric(
    makeDef({
      code: 'wastage_rate',
      direction: 'lower_is_better',
      targetValue: 1.0,
      weight: 50,
      active: false,
    }),
    sampleInputs,
  )
  const score = computeOverallScore([m1, m2])
  assert.equal(score, 100)

  const alerts = generateKpiAlerts([m1, m2], score, 3)
  assert.ok(alerts.some((a) => a.kpiCode === 'expiry_rate'))
})
