import type { Workspace } from '../types/portal.ts'
import { dateLabel, product, quantity } from './presentation.ts'

export type OrderRecord = {
  id: string
  product: string
  quantity: number
  due: string
  status: string
  warehouse?: string
}

export type DeliveryRecord = {
  id: string
  po: string
  product: string
  shipped: number
  received: number
  note: string
  tone: 'orange' | 'green' | 'red'
}

export type ReturnRecord = {
  id: string
  po: string
  product: string
  context: string
  reason: 'Damaged' | 'Expired'
  quantity: number
  reportedOn: string
}

type Orders = Pick<Workspace, 'orders'>

export const orderRecords = ({ orders }: Orders): OrderRecord[] =>
  orders.map((order) => ({
    id: order.reference,
    product: product(order),
    quantity: quantity(order),
    due: dateLabel(order.due),
    status: order.response,
    warehouse: order.warehouse,
  }))

export const deliveryRecords = ({ orders }: Orders): DeliveryRecord[] =>
  orders.flatMap((order) =>
    order.receipts.map((receipt, index) => ({
      // One receipt can list the same SKU twice, so the position keeps the row ID unique.
      id: `${receipt.reference} / ${receipt.sku} · ${index + 1}`,
      po: order.reference,
      product: receipt.product,
      shipped:
        order.lines.find((line) => line.sku.toUpperCase() === receipt.sku.toUpperCase())
          ?.quantity ?? 0,
      received: receipt.received,
      note: dateLabel(receipt.date) + ' · ' + receipt.status,
      tone: 'green' as const,
    })),
  )

export const returnRecords = ({ orders }: Orders): ReturnRecord[] =>
  orders.flatMap((order) =>
    order.returns.map((item) => ({
      id: item.id,
      po: order.reference,
      product: item.product,
      context: item.receipt + ' · ' + item.note,
      reason: item.reason,
      quantity: item.quantity,
      reportedOn: dateLabel(item.date),
    })),
  )

export function statusTone(status: string) {
  if (status === 'Accepted') return 'green'
  if (['Awaiting reply', 'Needs review', 'Needs clarification', 'On hold'].includes(status))
    return 'orange'
  return status === 'Unable to fulfil' ? 'red' : 'blue'
}
