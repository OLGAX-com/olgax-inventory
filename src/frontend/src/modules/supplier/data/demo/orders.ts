import type { DeliveryRecord, OrderRecord, ReturnRecord } from '../../services/orderRecords'

export const sampleOrders: OrderRecord[] = [
  {
    id: 'PO-2401',
    product: 'Fresh Milk 1L',
    quantity: 240,
    due: '24 Oct 2026',
    status: 'Awaiting reply',
  },
  { id: 'PO-2402', product: 'Rice 5kg', quantity: 120, due: '22 Oct 2026', status: 'Accepted' },
  {
    id: 'PO-2403',
    product: 'Cleaning Liquid',
    quantity: 80,
    due: '26 Oct 2026',
    status: 'Needs review',
  },
  {
    id: 'PO-2404',
    product: 'Bottled Juice 1L',
    quantity: 160,
    due: '28 Oct 2026',
    status: 'Preparing',
  },
]
export const sampleDeliveries: DeliveryRecord[] = [
  {
    id: 'DEL-188',
    po: 'PO-2388',
    product: 'Yogurt Cups',
    shipped: 90,
    received: 90,
    note: '8 marked damaged',
    tone: 'orange',
  },
  {
    id: 'DEL-185',
    po: 'PO-2384',
    product: 'White Rice 5kg',
    shipped: 150,
    received: 150,
    note: 'Accepted in full',
    tone: 'green',
  },
  {
    id: 'DEL-182',
    po: 'PO-2391',
    product: 'Fruit Juice 1L',
    shipped: 64,
    received: 64,
    note: '5 expired on inspection',
    tone: 'red',
  },
]
export const sampleReturns: ReturnRecord[] = [
  {
    id: 'RET-033',
    po: 'PO-2388',
    product: 'Yogurt Cups',
    context: 'Seal damage / leakage',
    reason: 'Damaged',
    quantity: 8,
    reportedOn: '21 Oct 2026',
  },
  {
    id: 'RET-031',
    po: 'PO-2391',
    product: 'Fruit Juice 1L',
    context: 'Expiry date flagged',
    reason: 'Expired',
    quantity: 5,
    reportedOn: '17 Oct 2026',
  },
]
