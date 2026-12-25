export const sampleAccount = {
  name: 'Amaya Senadheera',
  email: 'supplier@example.com',
  phone: '+94 77 000 0000',
  company: 'AUREVIX Demo Supplier',
}

export const SAMPLE_COMPANY = 'LankaTrade Distributors'

export const sampleNotifications = [
  {
    id: 'purchase',
    title: 'Purchase order awaiting response',
    description: 'PO-2401 · Fresh Milk 1L · 240 units',
    label: 'ACTION REQUIRED',
    icon: 'clipboard',
  },
  {
    id: 'delivery',
    title: 'Delivery status updated',
    description: 'DEL-202 · Shipment is in transit',
    label: 'DELIVERY UPDATE',
    icon: 'tracking',
  },
]

/** Sample numbers and rows of the Home page. Real mode builds the same shape with dashboard(). */
export const sampleHome = {
  open: 7,
  awaiting: 3,
  proposals: 6,
  deliveries: 4,
  recent: [
    {
      id: 'PO-2401',
      desc: 'New order',
      item: 'Fresh Milk 1L',
      qty: '240 units',
      date: '24 Oct 2026',
      status: 'Awaiting reply',
      tone: 'amber',
    },
    {
      id: 'PO-2402',
      desc: 'Confirmed order',
      item: 'Rice 5kg',
      qty: '120 units',
      date: '22 Oct 2026',
      status: 'Accepted',
      tone: 'green',
    },
    {
      id: 'PO-2403',
      desc: 'Quantity query',
      item: 'Cleaning Liquid',
      qty: '80 units',
      date: '26 Oct 2026',
      status: 'Needs review',
      tone: 'amber',
    },
    {
      id: 'PO-2404',
      desc: 'Dispatch planning',
      item: 'Bottled Juice 1L',
      qty: '160 units',
      date: '28 Oct 2026',
      status: 'Preparing',
      tone: 'blue',
    },
  ],
  pipeline: [
    {
      id: 'DEL-201 · PO-2401',
      description: 'Goods dispatched to warehouse',
      status: 'Dispatched',
      tone: 'green',
      icon: 'tracking',
    },
    {
      id: 'DEL-202 · PO-2402',
      description: 'Shipment currently in transit',
      status: 'In transit',
      tone: 'blue',
      icon: 'tracking',
    },
    {
      id: 'INV-701 · PO-2401',
      description: 'Digital invoice has been issued',
      status: 'Invoice issued',
      tone: 'teal',
      icon: 'orders',
    },
  ],
}
