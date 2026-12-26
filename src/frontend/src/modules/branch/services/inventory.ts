import { matchesSearch } from '../../../utils/search.ts'
import type { InventoryItem } from './branchViews.ts'

export const stockLabels = {
  Available: 'In Stock',
  'Low stock': 'Low Stock',
  'Out of stock': 'Out of Stock',
} as const
export type InventoryFilters = { search: string; category: string; status: string }

export function stockCounts(items: InventoryItem[]) {
  const counts = { Available: 0, 'Low stock': 0, 'Out of stock': 0 }
  for (const item of items) counts[item.status]++
  return counts
}

export function filterInventory(
  items: InventoryItem[],
  { search, category, status }: InventoryFilters,
) {
  return items.filter(
    (item) =>
      (!category || category === item.category) &&
      (!status || status === item.status) &&
      matchesSearch(search, [
        item.name,
        item.sku,
        item.category,
        item.status,
        stockLabels[item.status],
        item.notes,
      ]),
  )
}

export function inventoryPage(items: InventoryItem[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.max(1, Math.min(page, pages))
  const offset = (current - 1) * size
  return { current, pages, offset, rows: items.slice(offset, offset + size) }
}

export function inventoryCsvRows(items: InventoryItem[]) {
  return [
    ['Product', 'Category', 'SKU', 'Available Stock', 'Reorder Level', 'Stock Status', 'Notes'],
    ...items.map((item) => [
      item.name,
      item.category,
      item.sku,
      item.quantity,
      item.threshold,
      stockLabels[item.status],
      item.notes,
    ]),
  ]
}
