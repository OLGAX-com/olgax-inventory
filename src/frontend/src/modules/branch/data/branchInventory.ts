import type { CatalogItem, Stock, Workspace } from '../real/branchApi'

export const statuses = ['In Stock', 'Low Stock', 'Out of Stock'] as const
export type StockStatus = typeof statuses[number]
export type InventoryItem = Pick<CatalogItem, 'id' | 'name' | 'sku' | 'category' | 'barcode'> & {
  quantity: number
  threshold: number | null
  stockStatus: StockStatus
}

export function stockStatus({ quantity, threshold }: Pick<Stock, 'quantity' | 'threshold'>): StockStatus {
  if (quantity === 0) return 'Out of Stock'
  return quantity <= threshold ? 'Low Stock' : 'In Stock'
}

export function branchInventory({ catalog, stocks }: Pick<Workspace, 'catalog' | 'stocks'>): InventoryItem[] {
  // The catalog also contains active products that have never been counted at this branch.
  const byId = new Map(catalog.map(product => [product.id, product]))
  return stocks.flatMap(stock => {
    const product = byId.get(stock.skuId)
    if (!product) return []
    return [{
      ...product,
      quantity: stock.quantity,
      threshold: stock.threshold,
      stockStatus: stockStatus(stock),
    }]
  })
}

export function stockCounts(items: InventoryItem[]) {
  const counts: Record<StockStatus, number> = { 'In Stock': 0, 'Low Stock': 0, 'Out of Stock': 0 }
  for (const item of items) counts[item.stockStatus]++
  return counts
}

export type InventoryFilters = { search: string; category: string; status: StockStatus | '' }

export function filterInventory(items: InventoryItem[], { search, category, status }: InventoryFilters) {
  const query = search.trim().toLowerCase()
  return items.filter(item =>
    (!category || item.category === category) &&
    (!status || item.stockStatus === status) &&
    (!query || [item.name, item.sku, item.category].some(field => field.toLowerCase().includes(query)))
  )
}

export function inventoryPage(items: InventoryItem[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(page, pages)
  const offset = (current - 1) * size
  return { current, pages, offset, rows: items.slice(offset, offset + size) }
}

// saveCsv handles CSV quoting. Keep spreadsheet applications from evaluating product text.
function cell(text: string) {
  return /^\s*[=+@-]/.test(text) ? "'" + text : text
}

export function inventoryCsvRows(items: InventoryItem[]) {
  return [
    ['Product', 'Category', 'SKU', 'Available Stock', 'Reorder Level', 'Stock Status'],
    ...items.map(item => [
      cell(item.name), cell(item.category), cell(item.sku),
      item.quantity, item.threshold ?? '', item.stockStatus,
    ]),
  ]
}
