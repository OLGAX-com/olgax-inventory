import type { PurchasingStockPosition } from '../types/domain.ts'
import { isWarehouseLowStock } from '../services/realStockPositionService.ts'

/** Shows low and empty stock together, because both need a purchase order. */
export const SHORTAGES = 'Shortages'
export const STOCK_STATUS_OPTIONS = [
  SHORTAGES,
  'Low Stock',
  'Out of Stock',
  'In Stock',
  'Quarantined',
]
export const STOCK_SORT_OPTIONS = ['Updated', 'Quantity']

/** Applies the status filter and the sort choice. Without a choice the server order (name) stays. */
export function visibleStockPositions(
  positions: PurchasingStockPosition[],
  status: string,
  sort: string,
): PurchasingStockPosition[] {
  const visible = positions.filter(
    (item) =>
      !status || (status === SHORTAGES ? isWarehouseLowStock(item) : item.status === status),
  )
  if (sort === 'Updated')
    visible.sort((a, b) => Date.parse(b.updatedAtUtc) - Date.parse(a.updatedAtUtc))
  if (sort === 'Quantity') visible.sort((a, b) => a.physicalQuantity - b.physicalQuantity)
  return visible
}

/** Returns the request for the server, or null when a value is missing or the quantity is wrong. */
export function checkSharedRequirement(
  productSkuId: string | null | undefined,
  supplierId: string,
  quantityText: string,
) {
  const requiredQuantity = Number(quantityText)
  if (!productSkuId || !supplierId) return null
  if (!Number.isSafeInteger(requiredQuantity) || requiredQuantity <= 0) return null
  return { productSkuId, supplierId, requiredQuantity }
}
