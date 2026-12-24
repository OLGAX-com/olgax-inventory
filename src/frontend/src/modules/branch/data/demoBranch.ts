// UI-only data taken from the Branch Manager Figma Home design (sample content).
// Never use this file as live inventory, authorization, or stock management logic.
export const demoBranch = {
  name: 'Moratuwa Branch', code: 'BR_001', status: 'Active',
  address: '123 Galle Road, Moratuwa, Colombo',
  phone: '+94 11 234 5698',
  manager: 'Sandeepa Dilmina',
  staff: '12 members',
  openingHours: '8:00 AM – 10:00 PM',
  metrics: [
    { id: 'total', label: 'Total Products', count: '438', change: '12%', direction: 'up', tone: 'blue', icon: 'products', note: 'vs last month' },
    { id: 'low', label: 'LOW STOCK ITEMS', count: '24', change: '6%', direction: 'up', tone: 'amber', icon: 'low-stock', note: 'vs last month' },
    { id: 'empty', label: 'Out of stock', count: '06', change: '8%', direction: 'down', tone: 'red', icon: 'out-stock', note: 'vs last month' },
    { id: 'pending', label: 'Pending requests', count: '07', change: '14%', direction: 'down', tone: 'purple', icon: 'pending', note: 'vs last month' },
  ] as const,
}

// Figma's visible Oct 13–22 series, reconstructed for a responsive, interactive chart.
// Values are illustrative rather than operational stock totals.
export const tenDayTrend = [
  { day: 'OCT 13', received: 860, issued: 1880 },
  { day: 'OCT 14', received: 1340, issued: 2190 },
  { day: 'OCT 15', received: 1120, issued: 860 },
  { day: 'OCT 16', received: 1870, issued: 1580 },
  { day: 'OCT 17', received: 1590, issued: 1970 },
  { day: 'OCT 18', received: 2170, issued: 1880 },
  { day: 'OCT 19', received: 1960, issued: 1100 },
  { day: 'OCT 20', received: 2530, issued: 2180 },
  { day: 'OCT 21', received: 2280, issued: 1860 },
  { day: 'OCT 22', received: 2730, issued: 2180 },
]

// Dates preceding the Figma chart are illustrative to support the 30-day demo filter.
export const thirtyDayTrend = [
  ...Array.from({length:20}, (_,index)=>({
    day: index < 8 ? `SEP ${String(index+23).padStart(2,'0')}` : `OCT ${String(index-7).padStart(2,'0')}`,
    received: 900 + ((index * 317) % 1050),
    issued: 1200 + ((index * 239) % 1020),
  })),
  ...tenDayTrend,
]

// The original demo records do not include barcodes or reorder levels.
export const demoInventory = ([
  { name: 'Milk', category: 'Dairy', sku: 'SKU-001', stockStatus: 'Low Stock', quantity: 2 },
  { name: 'Rice', category: 'Grains', sku: 'SKU-002', stockStatus: 'In Stock', quantity: 48 },
  { name: 'Sugar', category: 'Pantry', sku: 'SKU-003', stockStatus: 'Out of Stock', quantity: 0 },
  { name: 'Tea', category: 'Beverages', sku: 'SKU-004', stockStatus: 'In Stock', quantity: 12 },
  { name: 'Flour', category: 'Baking', sku: 'SKU-005', stockStatus: 'Low Stock', quantity: 6 },
  { name: 'Eggs', category: 'Dairy', sku: 'SKU-006', stockStatus: 'In Stock', quantity: 24 },
  { name: 'Oil', category: 'Pantry', sku: 'SKU-007', stockStatus: 'Out of Stock', quantity: 0 },
] as const).map(item => ({ ...item, id: item.sku, barcode: null, threshold: null }))
