// Sample figures of the Reports page. Real mode loads them from the API.

export const movementChartDays = [
  { day: '14 Oct', received: 145, dispatched: 108 },
  { day: '15 Oct', received: 175, dispatched: 125 },
  { day: '16 Oct', received: 160, dispatched: 142 },
  { day: '17 Oct', received: 205, dispatched: 135 },
  { day: '18 Oct', received: 192, dispatched: 162 },
  { day: '19 Oct', received: 215, dispatched: 158 },
  { day: '20 Oct', received: 208, dispatched: 185 },
]

export const categoryBreakdown = [
  { label: 'Dry products', pct: 42, color: '#2563eb' },
  { label: 'Fruits & vegetables', pct: 27, color: '#0d9488' },
  { label: 'Meat & fish', pct: 18, color: '#d97706' },
  { label: 'Medicine & other', pct: 13, color: '#94a3b8' },
]

export const reportDownloads = [
  {
    name: 'Central warehouse inventory summary',
    period: 'Oct 2026',
    type: 'Stock level',
    updated: '20 Oct, 10:00',
    status: 'Ready',
  },
  {
    name: 'Inbound & branch dispatch analysis',
    period: '14–20 Oct',
    type: 'Movement',
    updated: '20 Oct, 09:30',
    status: 'Ready',
  },
  {
    name: 'Exceptions & expiry report',
    period: 'Oct 2026',
    type: 'Exceptions',
    updated: '20 Oct, 08:00',
    status: 'Ready',
  },
  {
    name: 'Low-stock replenishment alerts',
    period: 'Oct 2026',
    type: 'Alerts',
    updated: '19 Oct, 18:20',
    status: 'Ready',
  },
]
