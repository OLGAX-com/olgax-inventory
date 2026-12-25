import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addNote,
  belongsToZone,
  buildPickingTasks,
  recordPickedQty,
  stockStatus,
  takeRequestedStock,
} from '../src/modules/warehouse/data/demoRules.ts'
import { initialProducts } from '../src/modules/warehouse/data/demo/products.ts'
import { initialRequests } from '../src/modules/warehouse/data/demo/requests.ts'
import { initialZones } from '../src/modules/warehouse/data/demo/zones.ts'

const product = { ...initialProducts[0], sku: 'SKU-1', stock: 50, reorder: 20 }
const request = { ...initialRequests[0], items: [{ sku: 'SKU-1', name: 'Rice', qty: 30 }] }

test('stock status follows the quantity and the reorder level', () => {
  assert.equal(stockStatus(0, 20), 'Out of Stock')
  assert.equal(stockStatus(20, 20), 'Low Stock')
  assert.equal(stockStatus(21, 20), 'In Stock')
})

test('approving a request takes stock only for its products and never below zero', () => {
  const other = { ...product, sku: 'SKU-2' }
  const [taken, untouched] = takeRequestedStock([product, other], request)
  assert.equal(taken.stock, 20)
  assert.equal(taken.status, 'Low Stock')
  assert.equal(untouched, other)

  const tooMuch = { ...request, items: [{ sku: 'SKU-1', name: 'Rice', qty: 80 }] }
  assert.equal(takeRequestedStock([product], tooMuch)[0].stock, 0)
})

test('one picking task is created for each requested product', () => {
  const tasks = buildPickingTasks(request, [product], () => 'Kapila Gamage')
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].id, `PKL-${request.id.replace('BREQ-', '')}-01`)
  assert.equal(tasks[0].approvedQty, 30)
  assert.equal(tasks[0].remainingQty, 30)
  assert.equal(tasks[0].status, 'Pending')
  assert.equal(tasks[0].assignedStaff, 'Kapila Gamage')
  assert.equal(tasks[0].batchNumber, product.batch)
})

test('picked quantity updates progress and cannot exceed the approved quantity', () => {
  const [task] = buildPickingTasks(request, [product], () => 'Kapila Gamage')
  const half = recordPickedQty(task, 15)
  assert.deepEqual([half.pickedQty, half.remainingQty, half.progress], [15, 15, 50])
  assert.equal(half.status, 'In Progress')
  const all = recordPickedQty(task, 99)
  assert.deepEqual([all.pickedQty, all.remainingQty, all.progress], [30, 0, 100])
  assert.equal(all.status, 'Picked')
})

test('saving a case without a new note does not repeat the existing notes', () => {
  assert.equal(addNote('Seal broken.', 'Moved to holding.'), 'Seal broken. | Moved to holding.')
  assert.equal(addNote('Seal broken.', 'Seal broken.'), 'Seal broken.')
})

test('a record belongs to a zone when its location starts with that zone name', () => {
  const zone = initialZones[0]
  assert.equal(belongsToZone(zone.name, zone), true)
  assert.equal(belongsToZone(zone.code, zone), true)
  assert.equal(belongsToZone(initialZones[1].name, zone), false)
})
