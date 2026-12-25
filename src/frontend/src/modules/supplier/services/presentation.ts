import type { PortalOrder, Workspace } from '../types/portal'
import type { SupplierOffer } from '../types/portal'

export const dateLabel = (value: string | null) =>
  !value
    ? 'Not provided'
    : new Date(value.length === 10 ? value + 'T00:00:00' : value).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
export const match = (query: string, ...fields: unknown[]) =>
  fields.join(' ').toLowerCase().includes(query.trim().toLowerCase())
export function filterSupplierOffers(
  offers: SupplierOffer[],
  query: string,
  status: 'All' | 'Active' | 'Withdrawn' | 'Expired',
) {
  const normalized = query.trim().toLocaleLowerCase()
  return offers.filter((offer) => {
    const matchesSearch =
      !normalized ||
      offer.productName.toLocaleLowerCase().includes(normalized) ||
      offer.sku.toLocaleLowerCase().includes(normalized)
    const matchesStatus =
      status === 'All' ||
      (status === 'Expired' && offer.status === 'Active' && offer.isExpired) ||
      (status === 'Active' && offer.status === 'Active' && !offer.isExpired) ||
      (status === 'Withdrawn' && offer.status === 'Withdrawn')
    return matchesSearch && matchesStatus
  })
}
export const product = (o: PortalOrder) => o.lines.map((l) => l.product).join(', ')
export const quantity = (o: PortalOrder) => o.lines.reduce((sum, l) => sum + l.quantity, 0)
export const stage = (o: PortalOrder) =>
  o.received ? 'Received' : o.receipts.length ? 'Partially received' : (o.shipment ?? o.response)
export const amount = (price: number) =>
  'LKR ' + price.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatCount = (value: number) => String(value).padStart(2, '0')
export function dashboard(data: Workspace, search: string) {
  const awaiting = data.orders.filter((o) => o.response === 'Awaiting reply').length
  const open = data.orders.filter((o) => !o.received && o.response !== 'Unable to fulfil').length
  const proposals = data.proposals.filter((p) =>
    ['Pending review', 'Revision asked'].includes(p.status),
  ).length
  const deliveries = data.orders.filter((o) => o.shipment || o.receipts.length).length
  const orders = data.orders.filter((o) =>
    match(search, o.reference, product(o), o.warehouse, stage(o), ...o.lines.map((l) => l.sku)),
  )
  return {
    awaiting,
    open,
    proposals,
    opportunities: (data.opportunities ?? []).filter((item) =>
      match(search, item.reference, item.productName, item.sku),
    ),
    deliveries,
    recent: orders.slice(0, 4).map((o) => ({
      id: o.reference,
      desc: o.warehouse,
      item: product(o),
      qty: quantity(o) + ' units',
      date: dateLabel(o.due),
      status: stage(o),
      tone: o.received || o.response === 'Accepted' ? 'green' : 'amber',
    })),
    pipeline: orders
      .filter((o) => o.shipment || o.receipts.length || o.invoicedAt)
      .slice(0, 4)
      .map((o) => ({
        id: o.reference,
        description: product(o),
        status: o.invoicedAt ? 'Invoice issued' : stage(o),
        tone: o.received ? 'green' : 'blue',
        icon: o.invoicedAt ? 'orders' : 'tracking',
      })),
    alerts: data.profile.notifications
      ? data.events
          .filter((e) => e.incoming && !e.dismissed)
          .map((e) => ({
            id: e.id,
            title: [e.kind, e.reference].join(' ').trim(),
            description: e.text,
            label: e.status,
            icon: e.kind === 'Chat' ? 'chat' : e.kind === 'Proposal' ? 'proposal' : 'clipboard',
          }))
      : [],
  }
}
