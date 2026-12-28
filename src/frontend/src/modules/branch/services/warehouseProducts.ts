import type { WarehouseProduct } from '../real/branchApi.ts'
import type { StockLine } from '../types/branchTypes.ts'
import { warehouseRequestError } from './branchRules.ts'

export type SelectedLine = StockLine & { stockItemId: string }

export function searchProducts(products: WarehouseProduct[], query: string) {
  const key = query.trim().toLowerCase()
  return products.filter((product) =>
    [product.name, product.sku, product.productCode, product.barcode].some((field) =>
      field?.toLowerCase().includes(key),
    ),
  )
}

export function selectable(product: WarehouseProduct) {
  return product.status === 'Active' && product.stockQty > 0
}

export function lineError(line: SelectedLine, product?: WarehouseProduct) {
  if (!product || product.sku !== line.sku || !selectable(product))
    return 'Unavailable. Remove this item or reload products.'
  if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > product.stockQty)
    return 'Enter a whole number from 1 to ' + product.stockQty + '.'
  return ''
}

export function selectionError(lines: SelectedLine[], products: WarehouseProduct[]) {
  const error = warehouseRequestError(lines)
  if (error) return error
  const seen = new Set<string>()
  for (const line of lines) {
    const product = products.find((p) => p.stockItemId === line.stockItemId)
    const issue = lineError(line, product)
    if (issue) return line.sku + ' · ' + issue
    const id = product?.skuId ?? line.stockItemId
    if (seen.has(id)) return 'Select each product only once.'
    seen.add(id)
  }
  return ''
}
