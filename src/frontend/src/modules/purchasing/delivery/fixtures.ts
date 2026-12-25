// Fictional, read-only evidence. IDs link existing POs; no order or stock mutations.
export const deliveryFixtures = [
  {
    id: 'DEL-202',
    orderId: 'demo-po-2395',
    kind: 'transit',
    damaged: 0,
    expired: 0,
    invoice: null,
  },
  {
    id: 'DEL-188',
    orderId: 'demo-po-2398',
    kind: 'damaged',
    damaged: 2,
    expired: 0,
    invoice: 'INV-717',
  },
  {
    id: 'DEL-185',
    orderId: 'demo-po-2391',
    kind: 'accepted',
    damaged: 0,
    expired: 0,
    invoice: 'INV-718',
  },
  {
    id: 'DEL-182',
    orderId: 'demo-po-2351',
    kind: 'expired',
    damaged: 0,
    expired: 1,
    invoice: null,
  },
] as const
export const trackingWorkflow = [
  ['Purchasing Manager issues order', 'Only through an authorized purchasing workflow'],
  ['Supplier prepares & dispatches', 'Supplier manually reports shipment status'],
  ['Purchasing Manager notified', 'Supplier updates are read-only here'],
  ['Warehouse verifies receipt', 'Receiving staff accepts or flags goods'],
] as const
export const supplierMilestones = [
  'Out for Delivery',
  'Delivery Attempted',
  'Delayed',
  'Arrived / Awaiting Receipt',
]
