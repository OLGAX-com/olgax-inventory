import { PurchasingApiError } from './realPurchasingService.ts'
import type {
  LowStockOpportunity,
  LowStockSupplierChoice,
  PurchasingStockPosition,
} from '../types/domain.ts'

/** Purchasing-side seam for a Warehouse-approved, read-only stock feed. */
export type RealStockPositionReader = {
  getStockPositions?: () => Promise<PurchasingStockPosition[]>
  getEligibleLowStockSuppliers?: (productSkuId: string) => Promise<LowStockSupplierChoice[]>
  getLowStockOpportunities?: () => Promise<LowStockOpportunity[]>
  shareLowStockOpportunity?: (input: {
    productSkuId: string
    supplierId: string
    requiredQuantity: number
  }) => Promise<LowStockOpportunity>
  withdrawLowStockOpportunity?: (id: string) => Promise<void>
}

export type StockPositionLoadFailure =
  | { status: 'unavailable'; message: string }
  | { status: 'unauthorized'; code: 401 | 403; message: string }
  | { status: 'error'; message: string }

export function classifyStockPositionFailure(error: unknown): StockPositionLoadFailure {
  if (error instanceof PurchasingApiError && error.status === 401)
    return {
      status: 'unauthorized',
      code: 401,
      message: 'Your session may have expired. Sign in again to view stock positions.',
    }
  if (error instanceof PurchasingApiError && error.status === 403)
    return {
      status: 'unauthorized',
      code: 403,
      message: 'Your account is not authorized to view Warehouse stock positions.',
    }
  return {
    status: 'error',
    message: 'Could not load stock positions. No demo data was substituted.',
  }
}

export function filterStockPositions(
  positions: PurchasingStockPosition[],
  search: string,
  warehouseId: string,
): PurchasingStockPosition[] {
  const query = search.trim().toLocaleLowerCase()
  return positions.filter(
    (position) =>
      (!warehouseId || (position.warehouseId ?? position.warehouseName) === warehouseId) &&
      (!query ||
        `${position.productName} ${position.sku} ${position.warehouseName}`
          .toLocaleLowerCase()
          .includes(query)),
  )
}

/** The Warehouse status is authoritative; Purchasing does not calculate a replenishment amount. */
export function isWarehouseLowStock(position: PurchasingStockPosition): boolean {
  return position.status === 'Low Stock' || position.status === 'Out of Stock'
}
