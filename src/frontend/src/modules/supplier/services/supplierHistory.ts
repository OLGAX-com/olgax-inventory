import type { Workspace } from '../types/portal.ts'
import { dateLabel, product, stage } from './presentation.ts'
import { proposalName, proposalPrice, proposalReference, proposalSku } from './proposalRules.ts'

export type HistorySection = { title: string; columns: string[]; rows: string[][] }

/** The four read-only tables of the History page. Each row is a list of texts, so it is easy to search. */
export function supplierHistory({
  orders,
  proposals,
}: Pick<Workspace, 'orders' | 'proposals'>): HistorySection[] {
  return [
    {
      title: 'Purchase Order History',
      columns: ['ORDER ID', 'PRODUCT / REQUEST', 'ISSUED', 'STATUS'],
      rows: orders.map((order) => [
        order.reference,
        product(order),
        dateLabel(order.issuedAt),
        stage(order),
      ]),
    },
    {
      title: 'Product Proposal History',
      columns: ['PROPOSAL ID', 'PRODUCT / SKU', 'UNIT PRICE', 'STATUS'],
      rows: proposals.map((proposal) => [
        proposalReference(proposal),
        proposalName(proposal) + ' ' + proposalSku(proposal),
        proposalPrice(proposal),
        proposal.status,
      ]),
    },
    {
      title: 'Warehouse Delivery History',
      columns: ['DELIVERY ID', 'PRODUCT / ORDER', 'RECEIVED', 'DATE'],
      rows: orders.flatMap((order) =>
        order.receipts.map((receipt) => [
          receipt.reference,
          receipt.product + ' · ' + order.reference,
          String(receipt.received),
          dateLabel(receipt.date),
        ]),
      ),
    },
    {
      title: 'Warehouse Return History',
      columns: ['RECEIPT', 'PRODUCT / ORDER', 'RETURNED', 'REASON'],
      rows: orders.flatMap((order) =>
        order.returns.map((item) => [
          item.receipt,
          item.product + ' · ' + order.reference,
          String(item.quantity),
          item.reason + ' · ' + item.note,
        ]),
      ),
    },
  ]
}

/** One delivery can have many receipt lines, so the lines are counted once per warehouse reference. */
export const countReceipts = (orders: Workspace['orders']) =>
  new Set(
    orders.flatMap((order) =>
      order.receipts.map((receipt) => order.warehouse + ' ' + receipt.reference),
    ),
  ).size
