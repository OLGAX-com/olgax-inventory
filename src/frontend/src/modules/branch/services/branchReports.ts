import type { Entry, Workspace } from '../real/branchApi.ts'
import { isException, isLowStock } from './branchRules.ts'

// The API accepts only these report names (BranchEntryRules.cs).
export const reportTypes = ['Inventory', 'Low stock', 'Movement', 'Exceptions'] as const
export type ReportType = (typeof reportTypes)[number]

/** An export is saved with a note such as "Low stock · CSV". */
export const reportFromNote = (note: string): ReportType =>
  reportTypes.find((report) => note.includes(report)) ?? 'Inventory'

export const isStockReport = (report: ReportType) =>
  report === 'Inventory' || report === 'Low stock'

/** The columns and rows of one report. The screen and the CSV file use the same table. */
export function branchReport(
  report: ReportType,
  { catalog, stocks }: Pick<Workspace, 'catalog' | 'stocks'>,
  entries: Entry[],
) {
  const products = new Map(catalog.map((product) => [product.id, product]))
  if (isStockReport(report))
    return {
      columns: ['SKU', 'Product', 'Category', 'Quantity', 'Threshold'],
      rows: stocks
        .filter((stock) => report === 'Inventory' || isLowStock(stock))
        .map((stock) => {
          const product = products.get(stock.skuId)
          return [
            product?.sku ?? '',
            product?.name ?? '',
            product?.category ?? '',
            stock.quantity,
            stock.threshold,
          ]
        }),
    }
  return {
    columns: ['Date', 'SKU', 'Activity', 'Quantity', 'Status'],
    rows: entries
      .filter((entry) => entry.productSkuId)
      .filter((entry) => (report === 'Movement' ? entry.kind === 'Count' : isException(entry)))
      .map((entry) => [
        new Date(entry.createdUtc).toLocaleString(),
        products.get(entry.productSkuId!)?.sku ?? '',
        entry.kind,
        entry.quantity,
        entry.status,
      ]),
  }
}
