import type { StorageZone, WarehouseException, WarehouseProduct } from '../../types/warehouseTypes'

export const allCategories = 'All categories'

/** A product belongs to a category directly or through the zone that stores it. */
export function productsInCategory(
  products: WarehouseProduct[],
  zones: StorageZone[],
  category: string,
) {
  return products.filter(
    (product) =>
      category === allCategories ||
      product.category === category ||
      zones.some((zone) => zone.name === product.zone && zone.category === category),
  )
}

/** Headers and rows of the CSV and PDF export. Each report type has its own columns. */
export function buildReportTable({
  type,
  isRealMode,
  movement,
  exceptions,
  products,
  allCategories: showAll,
}: {
  type: string
  isRealMode: boolean
  movement: { day: string; received: number; dispatched: number }[]
  exceptions: WarehouseException[]
  products: WarehouseProduct[]
  allCategories: boolean
}) {
  if (isRealMode && type === 'Movement') {
    return {
      headers: ['Day (UTC)', 'Received', 'Issued by request date'],
      rows: movement.map((day) => [day.day, day.received, day.dispatched]),
    }
  }
  if (isRealMode && type === 'Exceptions') {
    return {
      headers: ['Reference', 'SKU', 'Product', 'Quantity', 'Issue', 'Status'],
      rows: exceptions
        .filter((item) => showAll || products.some((product) => product.sku === item.sku))
        .map((item) => [item.id, item.sku, item.product, item.qty, item.type, item.status]),
    }
  }
  const lowStockOnly = isRealMode && type === 'Alerts'
  return {
    headers: [
      'SKU',
      'Product',
      'Category',
      'Zone',
      'Rack',
      'Bin',
      'Stock Qty',
      'Reorder Level',
      'Unit Price',
      'Status',
    ],
    rows: products
      .filter((product) => !lowStockOnly || product.stock <= product.reorder)
      .map((product) => [
        product.sku,
        product.name,
        product.category,
        product.zone,
        product.rack,
        product.bin,
        product.stock,
        product.reorder,
        product.unitPrice,
        product.status,
      ]),
  }
}
