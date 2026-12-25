import type { InboundPurchaseOrderApi } from '../../../../services/api/warehouseApiTypes'
import { outstandingQuantity } from '../../../warehouse/components/requests/goodsReceiptRules.ts'
import type { WarehouseProduct } from '../../types/warehouseStaffTypes'

type OrderLine = InboundPurchaseOrderApi['lines'][number]

/** The part of FormData that is needed here, so a Map can be used in tests. */
type FormValues = { get: (name: string) => unknown }

export const openLines = (order?: InboundPurchaseOrderApi) =>
  order?.lines.filter((line) => outstandingQuantity(line) > 0) ?? []

/** Reads the received quantity of every order line. Lines without a quantity are left out. */
export function readOrderLines(form: FormValues, lines: OrderLine[]) {
  return lines
    .map((line) => ({
      sku: line.productCode,
      productName: line.productName,
      orderedQty: line.orderedQty,
      receivedQty: Number(form.get('qty-' + line.productCode)),
      batchNumber: String(form.get('batch-' + line.productCode) ?? ''),
    }))
    .filter((line) => line.receivedQty > 0)
}

/** A replenishment request has no product lines, so staff choose the product themselves. */
export function readRequestLine(form: FormValues, products: WarehouseProduct[]) {
  const product = products.find((item) => item.sku === form.get('sku'))
  if (!product) return []
  return [
    {
      sku: product.sku,
      productName: product.name,
      orderedQty: Number(form.get('ordered')),
      receivedQty: Number(form.get('received')),
      batchNumber: String(form.get('batch') ?? ''),
    },
  ]
}
