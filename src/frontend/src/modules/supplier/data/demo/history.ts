export const sampleActivity = [
  [
    '21 Oct 2026',
    'PROP-203',
    'PRODUCT PROPOSAL',
    'Highland Arabica Coffee 250g submitted for review',
    'Pending review',
    'orange',
  ],
  [
    '20 Oct 2026',
    'RET-033',
    'WAREHOUSE RETURN',
    '8 Yogurt Cups reported damaged after inspection',
    'Review pending',
    'red',
  ],
  [
    '19 Oct 2026',
    'DEL-188',
    'WAREHOUSE DELIVERY',
    '90 Yogurt Cups received; 8 damaged on inspection',
    'Inspected',
    'blue',
  ],
  [
    '17 Oct 2026',
    'PROP-202',
    'PRODUCT PROPOSAL',
    'Organic Coconut Oil 500ml approved by buyer',
    'Approved',
    'green',
  ],
  [
    '16 Oct 2026',
    'PO-2402',
    'PURCHASE ORDER',
    'Rice 5kg · 120 units accepted for supply',
    'Accepted',
    'green',
  ],
  [
    '15 Oct 2026',
    'RET-031',
    'WAREHOUSE RETURN',
    '5 Fruit Juice 1L units flagged as expired',
    'Awaiting pickup',
    'orange',
  ],
  [
    '14 Oct 2026',
    'DEL-185',
    'WAREHOUSE DELIVERY',
    'White Rice 5kg · 150 units accepted at warehouse',
    'Accepted in full',
    'green',
  ],
] as const
export const orderHistory = [
  ['PO-2401', 'Fresh Milk 1L · 240 units', '24 Oct 2026', 'Awaiting reply', 'orange'],
  ['PO-2402', 'Rice 5kg · 120 units', '22 Oct 2026', 'Accepted', 'green'],
  ['PO-2403', 'Cleaning Liquid · 80 units', '26 Oct 2026', 'Needs review', 'orange'],
] as const

export const deliveryHistory = [
  ['DEL-188', 'Yogurt Cups', '90 units', '8 damaged', 'orange'],
  ['DEL-185', 'White Rice 5kg', '150 units', 'All accepted', 'green'],
  ['DEL-182', 'Fruit Juice 1L', '64 units', '5 expired', 'red'],
] as const
