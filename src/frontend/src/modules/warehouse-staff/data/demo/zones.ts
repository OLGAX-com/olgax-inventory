export const demoZones: Record<string, { name: string; category: string; emoji: string }> = {
  'ZONE-A': {
    name: 'Zone A · Fruits & Vegetables',
    category: 'Fruits & Vegetables',
    emoji: '🍎',
  },
  'ZONE-B': { name: 'Zone B · Meat & Seafood', category: 'Meat & Seafood', emoji: '🥩' },
  'ZONE-C': {
    name: 'Zone C · Grocery & Dry Products',
    category: 'Grocery & Dry Products',
    emoji: '🌾',
  },
  'ZONE-D': {
    name: 'Zone D · Dairy & Chilled Products',
    category: 'Dairy & Chilled Products',
    emoji: '🥛',
  },
  'ZONE-E': { name: 'Zone E · Frozen Products', category: 'Frozen Products', emoji: '🧊' },
  'ZONE-F': {
    name: 'Zone F · Bakery & Prepared Food',
    category: 'Bakery & Prepared Food',
    emoji: '🥖',
  },
  'ZONE-G': { name: 'Zone G · Beverages', category: 'Beverages', emoji: '🧃' },
  'ZONE-H': {
    name: 'Zone H · Personal Care & Health',
    category: 'Personal Care & Health',
    emoji: '🧼',
  },
  'ZONE-I': {
    name: 'Zone I · Household Products',
    category: 'Household Products',
    emoji: '🧹',
  },
  'ZONE-J': { name: 'Zone J · Other Products', category: 'Other Products', emoji: '📦' },
}

/** The ten standard zones, used when the warehouse has no recorded zones yet. */
export const standardZones = Object.entries(demoZones).map(([code, { name, category }]) => ({
  code,
  name,
  category,
}))

/** Zones offered in the zone window in Demo mode. */
export const demoZoneChoices = [
  {
    id: 'All',
    name: 'All Warehouse Zones',
    desc: 'Display all storage locations and bins across 10 departments',
    emoji: '🏢',
    bins: '60 Bins',
  },
  {
    id: 'Zone A',
    name: 'Zone A · Fruits & Vegetables',
    desc: 'Fresh Produce (Aisle 01–02)',
    emoji: '🍎',
    bins: '6 Bins',
  },
  {
    id: 'Zone B',
    name: 'Zone B · Meat & Seafood',
    desc: 'Cold Storage (Aisle 03–04)',
    emoji: '🥩',
    bins: '6 Bins',
  },
  {
    id: 'Zone C',
    name: 'Zone C · Grocery & Dry Products',
    desc: 'Dry Storage (Aisle 05–07)',
    emoji: '🌾',
    bins: '8 Bins',
  },
  {
    id: 'Zone D',
    name: 'Zone D · Dairy & Chilled Products',
    desc: 'Chilled Storage (Aisle 08–09)',
    emoji: '🥛',
    bins: '6 Bins',
  },
  {
    id: 'Zone E',
    name: 'Zone E · Frozen Products',
    desc: 'Freezer (-18°C) (Aisle 10)',
    emoji: '🧊',
    bins: '6 Bins',
  },
  {
    id: 'Zone F',
    name: 'Zone F · Bakery & Prepared Food',
    desc: 'Bakery Storage (Aisle 11)',
    emoji: '🥖',
    bins: '6 Bins',
  },
  {
    id: 'Zone G',
    name: 'Zone G · Beverages',
    desc: 'Dry / Chilled Beverages (Aisle 12–13)',
    emoji: '🧃',
    bins: '6 Bins',
  },
  {
    id: 'Zone H',
    name: 'Zone H · Personal Care & Health',
    desc: 'General Storage (Aisle 14)',
    emoji: '🧴',
    bins: '6 Bins',
  },
  {
    id: 'Zone I',
    name: 'Zone I · Household Products',
    desc: 'General Storage (Aisle 15)',
    emoji: '🧼',
    bins: '6 Bins',
  },
  {
    id: 'Zone J',
    name: 'Zone J · Other Products',
    desc: 'General Storage (Aisle 16)',
    emoji: '📦',
    bins: '4 Bins',
  },
]

/** Zone descriptions shown on the Locations page in Demo mode. */
export const demoZoneCards = [
  {
    colour: 'green',
    emoji: '🍎',
    name: 'Zone A · Fruits & Vegetables',
    detail: 'Fresh Produce, fruits, greens and roots. Temperature-controlled ambient/cool.',
    bins: 'Aisle 01–02 · 6 Bins',
  },
  {
    colour: 'red',
    emoji: '🥩',
    name: 'Zone B · Meat & Seafood',
    detail: 'Cold Storage (0°C – 4°C), poultry, meat and seafood holding.',
    bins: 'Aisle 03–04 · 6 Bins',
  },
  {
    colour: 'blue',
    emoji: '🌾',
    name: 'Zone C · Grocery & Dry Products',
    detail: 'Dry Storage, grains, flours, pulses, spices, sugars and cooking oils.',
    bins: 'Aisle 05–07 · 8 Bins',
  },
  {
    colour: 'blue',
    emoji: '🥛',
    name: 'Zone D · Dairy & Chilled Products',
    detail: 'Chilled Storage (2°C – 6°C), fresh milk, cheeses, yoghurts and butter.',
    bins: 'Aisle 08–09 · 6 Bins',
  },
  {
    colour: 'blue',
    emoji: '🧊',
    name: 'Zone E · Frozen Products',
    detail: 'Freezer (-18°C), frozen meals, frozen veggies, meats and ice cream.',
    bins: 'Aisle 10 · 6 Bins',
  },
  {
    colour: 'amber',
    emoji: '🥖',
    name: 'Zone F · Bakery & Prepared Food',
    detail: 'Bakery Storage, artisan breads, pastries, prepared food and bakery ingredients.',
    bins: 'Aisle 11 · 6 Bins',
  },
  {
    colour: 'blue',
    emoji: '🧃',
    name: 'Zone G · Beverages',
    detail: 'Dry / Chilled, soft drinks, teas, coffees, fruit juices and mineral water.',
    bins: 'Aisle 12–13 · 6 Bins',
  },
  {
    colour: 'blue',
    emoji: '🧴',
    name: 'Zone H · Personal Care & Health',
    detail: 'General Storage, toiletries, skincare, soaps, hygiene and health care.',
    bins: 'Aisle 14 · 6 Bins',
  },
  {
    colour: 'blue',
    emoji: '🧼',
    name: 'Zone I · Household Products',
    detail: 'General Storage, cleaning supplies, detergents, disinfectants and paper goods.',
    bins: 'Aisle 15 · 6 Bins',
  },
  {
    colour: 'blue',
    emoji: '📦',
    name: 'Zone J · Other Products',
    detail: 'General Storage, general merchandise, seasonal goods, crates and packaging.',
    bins: 'Aisle 16 · 4 Bins',
  },
] as const
