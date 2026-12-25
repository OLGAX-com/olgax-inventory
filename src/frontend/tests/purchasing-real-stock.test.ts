import test from 'node:test'
import assert from 'node:assert/strict'
import {
  classifyStockPositionFailure,
  filterStockPositions,
  isWarehouseLowStock,
} from '../src/modules/purchasing/services/realStockPositionService.ts'
import { PurchasingApiError } from '../src/modules/purchasing/services/realPurchasingService.ts'
import type { PurchasingStockPosition } from '../src/modules/purchasing/types/domain.ts'

const positions: PurchasingStockPosition[] = [
  {
    id: 'stock-1',
    productId: 'product-1',
    productName: 'Ceylon Tea',
    sku: 'TEA-01',
    warehouseId: 'warehouse-1',
    warehouseName: 'Colombo',
    physicalQuantity: 4,
    reorderLevel: 6,
    unit: 'box',
    status: 'Low Stock',
    updatedAtUtc: '2026-12-14T10:00:00Z',
  },
  {
    id: 'stock-2',
    productId: 'product-2',
    productName: 'Rice',
    sku: 'RICE-02',
    warehouseId: 'warehouse-2',
    warehouseName: 'Kandy',
    physicalQuantity: 1,
    reorderLevel: 10,
    unit: 'kg',
    status: 'Out of Stock',
    updatedAtUtc: '2026-12-14T11:00:00Z',
  },
  {
    id: 'stock-3',
    productId: 'product-3',
    productName: 'Coconut Oil',
    sku: 'OIL-03',
    warehouseId: 'warehouse-1',
    warehouseName: 'Colombo',
    physicalQuantity: 20,
    reorderLevel: 5,
    unit: 'bottle',
    status: 'In Stock',
    updatedAtUtc: '2026-12-14T12:00:00Z',
  },
]

test('P02 REAL search matches product, SKU and warehouse and warehouse filter uses canonical IDs', () => {
  assert.deepEqual(filterStockPositions(positions, 'tea-01', ''), [positions[0]])
  assert.deepEqual(filterStockPositions(positions, 'Kandy', ''), [positions[1]])
  assert.deepEqual(filterStockPositions(positions, '', 'warehouse-1'), [positions[0], positions[2]])
  assert.deepEqual(filterStockPositions(positions, 'rice', 'warehouse-1'), [])
})

test('P02 REAL uses Warehouse status classification and does not derive replenishment math', () => {
  assert.equal(isWarehouseLowStock(positions[0]), true)
  assert.equal(isWarehouseLowStock(positions[1]), true)
  assert.equal(isWarehouseLowStock(positions[2]), false)
  const backendClassificationDisagreesWithQuantities = {
    ...positions[0],
    physicalQuantity: 80,
    status: 'Low Stock' as const,
  }
  assert.equal(isWarehouseLowStock(backendClassificationDisagreesWithQuantities), true)
})

test('P02 REAL distinguishes unauthorized access from other read failures', () => {
  assert.deepEqual(classifyStockPositionFailure(new PurchasingApiError('expired', 401)), {
    status: 'unauthorized',
    code: 401,
    message: 'Your session may have expired. Sign in again to view stock positions.',
  })
  assert.deepEqual(classifyStockPositionFailure(new PurchasingApiError('forbidden', 403)), {
    status: 'unauthorized',
    code: 403,
    message: 'Your account is not authorized to view Warehouse stock positions.',
  })
  assert.equal(classifyStockPositionFailure(new PurchasingApiError('offline', 0)).status, 'error')
})

test('unlinked warehouse stock remains searchable without inventing catalog IDs', () => {
  const position = { ...positions[0], productId: null, warehouseId: null, warehouseName: 'WH_001' }
  assert.deepEqual(filterStockPositions([position], 'tea', 'WH_001'), [position])
  assert.deepEqual(filterStockPositions([position], '', 'warehouse-1'), [])
})
