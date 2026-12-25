export const demoMovement = [
  { day: '14 Oct', inbound: 1560, outbound: 1150 },
  { day: '15 Oct', inbound: 1840, outbound: 1390 },
  { day: '16 Oct', inbound: 1760, outbound: 1520 },
  { day: '17 Oct', inbound: 2200, outbound: 1290 },
  { day: '18 Oct', inbound: 2070, outbound: 1830 },
  { day: '19 Oct', inbound: 2370, outbound: 1650 },
  { day: '20 Oct', inbound: 2250, outbound: 1980 },
]
/** Units at the top of the movement chart. */
export const demoMovementScale = 2600

export const demoReportTypes = ['Stock level', 'Movement', 'Exceptions', 'Alerts']
export const demoReportCategories = ['Inventory', 'Stock', 'Expiry', 'Low-stock']
export const demoPeriods = ['01 Oct – 20 Oct 2026', 'Last 7 Days', 'Last 30 Days']

export const demoReports = [
  {
    name: 'Inventory stock summary',
    period: 'Oct 2026',
    type: 'Stock level',
    updated: '20 Oct, 10:00',
  },
  {
    name: 'Stock movement analysis',
    period: '14–20 Oct',
    type: 'Movement',
    updated: '20 Oct, 09:30',
  },
  {
    name: 'Expiry & wastage report',
    period: 'Oct 2026',
    type: 'Exceptions',
    updated: '20 Oct, 08:00',
  },
  {
    name: 'Low-stock replenishment',
    period: 'Oct 2026',
    type: 'Alerts',
    updated: '19 Oct, 16:20',
  },
]

export const demoReportCards = [
  { label: 'TOTAL STOCK UNITS', value: '18,420', note: '+8.2% vs last month', tone: 'blue' },
  { label: 'INVENTORY VALUE', value: 'LKR 4.82M', note: '+5.4% vs last month', tone: 'green' },
  { label: 'LOW-STOCK ITEMS', value: '24 SKUs', note: '7 need urgent review', tone: 'orange' },
  { label: 'EXPIRED UNITS', value: '14 units', note: '2 affected batches', tone: 'red' },
]

export const demoCategoryShares = [
  { name: 'Grocery & daily essentials', share: 42, tone: 'blue' },
  { name: 'Dairy & chilled', share: 27, tone: 'green' },
  { name: 'Household goods', share: 18, tone: 'orange' },
  { name: 'Other categories', share: 13, tone: 'slate' },
]

export const demoHighlights = [
  {
    label: 'Stock availability',
    value: '98.4%',
    note: 'Core products are consistently available',
    tone: 'blue',
  },
  {
    label: 'Stock movement',
    value: '+12.6%',
    note: 'Higher movement compared with last period',
    tone: 'green',
  },
  {
    label: 'Expiry exposure',
    value: 'LKR 16,800',
    note: 'Estimated value of near-expiry stock',
    tone: 'orange',
  },
]
