import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatThreshold,
  isValidKpiTarget,
  kpiDateRangeError,
} from '../src/modules/warehouse/kpi/kpiCalculator.ts'
import { deriveDepartmentKpiInputs } from '../src/modules/warehouse/kpi/kpiDataAdapters.ts'
import { initialExceptions } from '../src/modules/warehouse/data/demo/stockChecks.ts'
import { initialProducts } from '../src/modules/warehouse/data/demo/products.ts'
import { initialZones } from '../src/modules/warehouse/data/demo/zones.ts'

test('a threshold shows the correct direction for each KPI type', () => {
  assert.equal(formatThreshold(95, { unit: '%', direction: 'higher_is_better' }), '≥ 95.0%')
  assert.equal(formatThreshold(2, { unit: '%', direction: 'lower_is_better' }), '≤ 2.0%')
})

test('a KPI target must be a number, not negative, and at most 100 for percentages', () => {
  assert.equal(isValidKpiTarget('98.5', '%'), true)
  assert.equal(isValidKpiTarget('120', '%'), false)
  assert.equal(isValidKpiTarget('120', 'x'), true)
  assert.equal(isValidKpiTarget('-1', 'x'), false)
  assert.equal(isValidKpiTarget(' ', 'x'), false)
  assert.equal(isValidKpiTarget('abc', 'x'), false)
})

test('a department KPI counts the exceptions stored in that zone', () => {
  const source = initialExceptions[0]
  const zone = initialZones.find((item) =>
    source.zone.toLowerCase().startsWith(item.name.split('·')[0].trim().toLowerCase()),
  )
  assert.ok(zone)

  const withException = deriveDepartmentKpiInputs(zone, initialProducts, [], [], [source])
  const withoutException = deriveDepartmentKpiInputs(zone, initialProducts, [], [], [])

  assert.ok(
    withException.inputs.wastedInventoryValueLkr > withoutException.inputs.wastedInventoryValueLkr,
  )
})

test('a custom KPI period cannot start after it ends', () => {
  const custom = { preset: 'custom', customFrom: '2026-11-20', customTo: '2026-11-10' } as const
  assert.match(kpiDateRangeError(custom), /start date/i)
  assert.equal(kpiDateRangeError({ ...custom, customTo: '2026-11-20' }), '')
  assert.equal(kpiDateRangeError({ ...custom, customTo: '' }), '')
  assert.equal(kpiDateRangeError({ ...custom, preset: 'daily' }), '')
})
