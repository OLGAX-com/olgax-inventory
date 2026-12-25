import { match, stage } from '../../supplier/services/presentation.ts'
import type { PortalOrder } from '../../supplier/types/portal.ts'

export type IssuedOrderFilters = { search: string; stage: string; sort: string }

/** Applies the filters of the issued-order list. The newest order is first unless "supplier" is chosen. */
export function filterIssuedOrders(
  orders: PortalOrder[],
  filters: IssuedOrderFilters,
): PortalOrder[] {
  return orders
    .filter((order) => !filters.stage || stage(order) === filters.stage)
    .filter((order) =>
      match(
        filters.search,
        order.reference,
        order.warehouse,
        order.supplier,
        stage(order),
        order.shipment,
        order.response,
        ...order.lines.flatMap((line) => [line.sku, line.product]),
        ...order.receipts.map((receipt) => receipt.reference),
      ),
    )
    .sort((left, right) =>
      filters.sort === 'supplier'
        ? left.supplier.localeCompare(right.supplier)
        : Date.parse(right.issuedAt) - Date.parse(left.issuedAt),
    )
}

type CsvColumn = { title: string; value: (order: PortalOrder) => string | number | null }

// To add a CSV column, add one entry here.
const csvColumns: CsvColumn[] = [
  { title: 'Order', value: (order) => order.reference },
  { title: 'Issued UTC', value: (order) => order.issuedAt },
  { title: 'Supplier', value: (order) => order.supplier },
  { title: 'Warehouse', value: (order) => order.warehouse },
  { title: 'Response', value: (order) => order.response },
  { title: 'Shipment', value: (order) => order.shipment },
  { title: 'Stage', value: (order) => stage(order) },
  { title: 'Invoice UTC', value: (order) => order.invoicedAt },
  { title: 'Order value LKR', value: (order) => order.total },
]

export function issuedOrderCsvRows(orders: PortalOrder[]): (string | number | null)[][] {
  return [
    csvColumns.map((column) => column.title),
    ...orders.map((order) => csvColumns.map((column) => column.value(order))),
  ]
}
