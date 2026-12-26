import assert from 'node:assert/strict'
import test from 'node:test'
import {
  checkScannedBarcode,
  filterPickingTasks,
  isValidPickedQuantity,
  isWithinLastTwoDays,
} from '../src/modules/warehouse/components/fulfillment/pickingRules.ts'
import { buildPackingSlipPdfBytes } from '../src/modules/warehouse/utils/warehouseExport.ts'
import type { PickingTask } from '../src/modules/warehouse/types/warehouseTypes.ts'

const task = {
  id: 'PKL-1',
  requestId: 'BREQ-1',
  branchName: 'Kandy',
  productName: 'Red Rice',
  sku: 'SKU-1',
  barcode: '890123',
  batchNumber: 'B-7',
  assignedStaff: 'Nimal',
  department: 'Zone C · Grocery & Dry Products',
  expiryDate: '2026-12-31',
  approvedQty: 10,
  remainingQty: 4,
  status: 'Pending',
} as PickingTask
const everything = { tab: 'picking', department: 'All', status: 'All', search: '' } as const
const beforeExpiry = new Date('2026-12-01T00:00:00Z')

test('each tab shows only the tasks of its own stage', () => {
  const ready = { ...task, id: 'PKL-2', status: 'Ready for Dispatch' as const }
  const completed = { ...task, id: 'PKL-3', status: 'Completed' as const }
  const ids = (tab: 'picking' | 'dispatch' | 'completed') =>
    filterPickingTasks([task, ready, completed], { ...everything, tab }).map((item) => item.id)
  assert.deepEqual(ids('picking'), ['PKL-1'])
  assert.deepEqual(ids('dispatch'), ['PKL-2'])
  assert.deepEqual(ids('completed'), ['PKL-3'])
})

test('a task is found by barcode, batch, staff and zone', () => {
  for (const search of ['890123', 'b-7', 'NIMAL', 'kandy']) {
    assert.equal(filterPickingTasks([task], { ...everything, search }).length, 1, search)
  }
  const department = 'Zone C · Grocery & Dry Products'
  assert.equal(filterPickingTasks([task], { ...everything, department }).length, 1)
  assert.equal(filterPickingTasks([task], { ...everything, department: 'Zone A' }).length, 0)
})

test('the scanned barcode must match and the batch must not be expired', () => {
  assert.equal(checkScannedBarcode(task, '890123', beforeExpiry).tone, 'green')
  assert.match(checkScannedBarcode(task, '000', beforeExpiry).text, /mismatch/)
  const later = new Date('2027-01-02T00:00:00Z')
  assert.match(checkScannedBarcode(task, '890123', later).text, /expired/)
})

test('the picked quantity is a whole number up to the remaining quantity', () => {
  assert.equal(isValidPickedQuantity(4, task), true)
  assert.equal(isValidPickedQuantity(5, task), false)
  assert.equal(isValidPickedQuantity(0, task), false)
  assert.equal(isValidPickedQuantity(1.5, task), false)
})

test('packing slip PDF includes product, quantity, branch, staff and packing timeline without batch ID', () => {
  const bytes = buildPackingSlipPdfBytes({
    slipId: 'PSL-1004',
    requestId: 'BREQ-1058',
    branchName: 'Matara Branch',
    productName: 'Fortune Cooking Oil 1L Bottle',
    sku: 'SKU-OIL',
    quantity: 20,
    pickedQty: 20,
    expiryDate: '2027-05-18',
    staffName: 'Kapila Gamage',
    startedAt: '2026-12-26 · 06:15:10 PM',
    completedAt: '2026-12-26 · 06:42:30 PM',
    status: 'Ready for Dispatch',
  })
  const text = new TextDecoder().decode(bytes)
  assert.ok(text.startsWith('%PDF-1.4\n'))
  assert.ok(text.includes('xref\n'))
  assert.ok(text.includes('%%EOF'))
  assert.match(text, /Fortune Cooking Oil 1L Bottle/)
  assert.match(text, /20 units/)
  assert.match(text, /Matara Branch/)
  assert.match(text, /Kapila Gamage/)
  assert.match(text, /2026-12-26 - 06:42:30 PM/)
  assert.doesNotMatch(text, /Batch/i)
})

test('2-day operational window retains items within 48 hours and hides older records', () => {
  const now = Date.parse('2026-12-26T18:00:00Z')
  assert.equal(isWithinLastTwoDays('2026-12-25T10:00:00Z', now), true)
  assert.equal(isWithinLastTwoDays('2026-12-24T18:00:00Z', now), true)
  assert.equal(isWithinLastTwoDays('2026-12-24T17:59:59Z', now), false)
  assert.equal(isWithinLastTwoDays(undefined, now), true)
})
