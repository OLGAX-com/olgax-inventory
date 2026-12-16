import type { WarehouseProduct } from './warehouseStaffStore'

export function identifyProduct(products: WarehouseProduct[], query: string) {
  const value = query.trim()
  if (!value) return undefined
  const matches = products.filter(item => item.sku.toLowerCase() === value.toLowerCase() || item.barcode === value)
  return matches.length === 1 ? matches[0] : undefined
}
