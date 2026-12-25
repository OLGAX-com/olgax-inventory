import type { StaffMessage } from '../../types/branchTypes'

type DemoBatch = {
  name: string
  sku: string
  amount: string
  expiry: string
  reported: string
  staff?: string
  status: string
}

export const nearExpiryBatches: DemoBatch[] = [
  {
    name: 'Fresh milk · 1 L',
    sku: 'SKU-001',
    amount: '24 units',
    expiry: '22 Oct 2026',
    reported: '20 Oct · 08:00',
    staff: 'Diluni',
    status: 'Draft · not sent',
  },
  {
    name: 'Strawberry yogurt · 80 g',
    sku: 'SKU-009',
    amount: '18 units',
    expiry: '23 Oct 2026',
    reported: '19 Oct · 11:40',
    staff: 'Amaya',
    status: 'Not sent',
  },
  {
    name: 'Sandwich bread · 450 g',
    sku: 'SKU-010',
    amount: '12 units',
    expiry: '21 Oct 2026',
    reported: '18 Oct · 08:00',
    staff: 'Nimal',
    status: 'Sent · 20 Oct',
  },
]

export const expiredBatches: DemoBatch[] = [
  {
    name: 'Fresh cream · 200 ml',
    sku: 'SKU-011',
    amount: '8 units',
    expiry: '19 Oct 2026',
    reported: '20 Oct · 09:00',
    status: 'Draft · not sent',
  },
  {
    name: 'Orange juice · 1 L',
    sku: 'SKU-012',
    amount: '6 units',
    expiry: '18 Oct 2026',
    reported: '19 Oct · 08:00',
    status: 'Sent · 18 Oct',
  },
]

export const staffMessageTemplates = [
  {
    type: 'Offer at sell-first',
    popup: 'staff-offer',
    product: 'FRESH MILK · 24 units · Expires 22 Oct 2026',
    recipient: 'Sales & Cashiers',
    body: 'Team, our Fresh Milk (SKU-001), batch LOT-2712, expires soon. Please prioritize selling these units today and keep the batch isolated if expiry arrives.',
  },
  {
    type: 'Stop sale & remove',
    popup: 'staff-removal',
    product: 'FRESH CREAM · 8 expired units · Expired 19 Oct 2026',
    recipient: 'Stock team',
    body: 'Team, 8 units of Fresh Cream have expired. Stop sale immediately, isolate the items, and start the approved removal process.',
  },
] as const

export const staffTeams = ['Sales & Cashiers', 'Stock team', 'All branch staff']

export const seedStaffMessages: StaffMessage[] = [
  {
    id: 'SM-001',
    type: 'Offer at sell-first',
    subject: 'Offer at sell-first · 8–12%',
    recipient: 'Sales & Cashiers',
    body: 'Please prioritize the short-expiry items today.',
    date: '20 Oct 2026 · 09:45',
  },
  {
    id: 'SM-002',
    type: 'Stop sale & remove',
    subject: 'Stop sale & remove · 14 units',
    recipient: 'Stock team',
    body: 'Keep expired units isolated until removal is approved.',
    date: '19 Oct 2026 · 08:30',
  },
]
