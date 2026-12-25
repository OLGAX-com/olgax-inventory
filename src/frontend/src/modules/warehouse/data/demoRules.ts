import type {
  BranchRequest,
  PickingTask,
  StorageZone,
  WarehouseProduct,
} from '../types/warehouseTypes'

// Rules for Demo mode only. In Real mode the API applies the same rules and saves the result.

export function stockStatus(quantity: number, reorderLevel: number): WarehouseProduct['status'] {
  if (quantity === 0) return 'Out of Stock'
  return quantity <= reorderLevel ? 'Low Stock' : 'In Stock'
}

export function withStock(product: WarehouseProduct, quantity: number): WarehouseProduct {
  return { ...product, stock: quantity, status: stockStatus(quantity, product.reorder) }
}

export function takeRequestedStock(products: WarehouseProduct[], request: BranchRequest) {
  return products.map((product) => {
    const line = request.items.find((item) => item.sku === product.sku)
    return line ? withStock(product, Math.max(0, product.stock - line.qty)) : product
  })
}

/** Creates one picking task per requested product. The caller decides who picks it. */
export function buildPickingTasks(
  request: BranchRequest,
  products: WarehouseProduct[],
  chooseStaff: (product: WarehouseProduct | undefined, lineIndex: number) => string,
): PickingTask[] {
  return request.items.map((item, index) => {
    const product = products.find((candidate) => candidate.sku === item.sku)
    return {
      id: `PKL-${request.id.replace('BREQ-', '')}-${String(index + 1).padStart(2, '0')}`,
      requestId: request.id,
      branchName: request.branchName,
      branchCode: request.branchCode,
      department: product ? product.zone : 'Zone C · Grocery & Dry Products',
      assignedStaff: chooseStaff(product, index),
      productName: item.name,
      sku: item.sku,
      barcode: `8901030${Math.floor(100000 + Math.random() * 900000)}`,
      batchNumber: product?.batch || `BATCH-2026-11-${index + 1}`,
      expiryDate: product?.expiry || '2027-04-15',
      storageLocation: product ? product.zone : 'Zone C · Rack 05',
      rackShelf: product ? `${product.rack} · ${product.bin}` : 'Rack C01 · Shelf 1',
      approvedQty: item.qty,
      pickedQty: 0,
      remainingQty: item.qty,
      status: 'Pending',
      progress: 0,
      fefoCompliant: true,
    }
  })
}

export function recordPickedQty(task: PickingTask, quantity: number): PickingTask {
  const pickedQty = Math.min(task.approvedQty, quantity)
  const remainingQty = Math.max(0, task.approvedQty - pickedQty)
  return {
    ...task,
    pickedQty,
    remainingQty,
    progress: Math.round((pickedQty / task.approvedQty) * 100),
    status: remainingQty === 0 ? 'Picked' : 'In Progress',
  }
}

export function addNote(existing: string, note: string) {
  return note === existing ? existing : `${existing} | ${note}`
}

/** Records name a zone either by its code or by text such as "Zone A · Bin A01". */
export function belongsToZone(location: string, zone: StorageZone) {
  const zoneName = zone.name.split('·')[0].trim().toLowerCase()
  return location === zone.code || location.trim().toLowerCase().startsWith(zoneName)
}
