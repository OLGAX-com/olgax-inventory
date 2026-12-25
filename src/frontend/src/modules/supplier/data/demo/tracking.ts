export const sampleShipments = [
  {
    id: 'DEL-202',
    po: 'PO-2402',
    name: 'Rice 5kg',
    qty: 120,
    status: 'In Transit',
    received: 'Not yet received',
    sub: 'Supplier reports progress',
    tone: 'orange',
  },
  {
    id: 'DEL-188',
    po: 'PO-2388',
    name: 'Yogurt Cups',
    qty: 90,
    status: 'Received · 8 damaged',
    received: '90 received · 82 accepted',
    sub: 'Warehouse verified',
    tone: 'orange',
  },
  {
    id: 'DEL-185',
    po: 'PO-2384',
    name: 'White Rice 5kg',
    qty: 150,
    status: 'Received · Accepted',
    received: '150 received · 150 accepted',
    sub: 'Warehouse verified',
    tone: 'green',
  },
  {
    id: 'DEL-182',
    po: 'PO-2391',
    name: 'Fruit Juice 1L',
    qty: 64,
    status: 'Received · 5 expired',
    received: '64 received · 59 accepted',
    sub: 'Warehouse verified',
    tone: 'red',
  },
] as const
export const sampleInvoices = [
  [
    'INV-718',
    'PO-2384 · DEL-185',
    'White Rice 5kg',
    '150 units',
    'LKR 1,250.00',
    '187,500.00',
    'Ready to send',
    'green',
  ],
  [
    'INV-717',
    'PO-2388 · DEL-188',
    'Yogurt Cups',
    '90 units · 8 returned',
    'LKR 240.00',
    'Pending credit',
    'Adjustment needed',
    'orange',
  ],
] as const

export type SampleShipment = (typeof sampleShipments)[number]

/** The only sample shipment that is still on its way, so only its status can change. */
export const ACTIVE_SHIPMENT_ID = 'DEL-202'

export type DeliveryStatus =
  'In Transit' | 'Out for Delivery' | 'Delivery Attempted' | 'Delayed' | 'Arrived at Warehouse'

export const nextStatuses: DeliveryStatus[] = [
  'Out for Delivery',
  'Delivery Attempted',
  'Delayed',
  'Arrived at Warehouse',
]

export function shipmentTone(status: string) {
  if (status.includes('Accepted') || status === 'Arrived at Warehouse') return 'green'
  if (status.includes('expired')) return 'red'
  if (status === 'In Transit' || status === 'Delayed' || status.includes('damaged')) return 'orange'
  return 'blue'
}
