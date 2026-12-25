import assert from 'node:assert/strict'
import test from 'node:test'
import {
  checkScannedBarcode,
  filterPickingTasks,
  isValidPickedQuantity,
} from '../src/modules/warehouse/components/fulfillment/pickingRules.ts'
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
