import type { WarehouseProduct } from './warehouseStaffStore'

export const WAREHOUSE_DEPARTMENTS = [
  'Vegetable & Fresh Foods',
  'Dry department',
  'Meat & Seafood',
  'Hot Kitchen',
] as const

export type WarehouseDepartment = (typeof WAREHOUSE_DEPARTMENTS)[number]

export type ParsedScanPayload = {
  lookupCode: string
  barcode: string
  sku?: string
  name?: string
  category?: string
  supplier?: string
  zoneCode?: string
  stockQty?: number
  batchNumber?: string
  expiryDate?: string
  unitPriceLkr?: number
}

export type ScannedProductMetadata = {
  barcode: string
  sku: string
  name: string
  brandName: string
  manufacturer: string
  netWeight: string
  variant: string
  countryOfRegistration: string
  unitPriceLkr: string
  category: string
  supplier: string
  department: WarehouseDepartment
  zoneCode: string
}

type BrandCatalogEntry = {
  keywords: string[]
  brandName: string
  manufacturer: string
  country: string
}

const KNOWN_BRAND_CATALOG: BrandCatalogEntry[] = [
  { keywords: ['kotmale'], brandName: 'Kotmale', manufacturer: 'Kotmale Dairy Products Ltd', country: 'Sri Lanka' },
  { keywords: ['highland', 'kalkiri'], brandName: 'Highland', manufacturer: 'Milco (Pvt) Ltd', country: 'Sri Lanka' },
  { keywords: ['rich life'], brandName: 'Rich Life', manufacturer: 'Rich Life Dairies Ltd', country: 'Sri Lanka' },
  { keywords: ['elephant house'], brandName: 'Elephant House', manufacturer: 'Ceylon Cold Stores PLC', country: 'Sri Lanka' },
  { keywords: ['maliban'], brandName: 'Maliban', manufacturer: 'Maliban Biscuit Manufactories (Pvt) Ltd', country: 'Sri Lanka' },
  { keywords: ['prima'], brandName: 'Prima', manufacturer: 'Prima Ceylon (Pvt) Ltd', country: 'Sri Lanka' },
  { keywords: ['zesta', 'watawala'], brandName: 'Zesta', manufacturer: 'Watawala Tea Ceylon Ltd', country: 'Sri Lanka' },
  { keywords: ['signal'], brandName: 'Signal', manufacturer: 'Unilever Sri Lanka Ltd', country: 'Sri Lanka' },
  { keywords: ['sunlight'], brandName: 'Sunlight', manufacturer: 'Unilever Sri Lanka Ltd', country: 'Sri Lanka' },
  { keywords: ['vim'], brandName: 'Vim', manufacturer: 'Unilever Sri Lanka Ltd', country: 'Sri Lanka' },
  { keywords: ['kumarika'], brandName: 'Kumarika', manufacturer: 'Hemas Manufacturing (Pvt) Ltd', country: 'Sri Lanka' },
  { keywords: ['fortune'], brandName: 'Fortune', manufacturer: 'Pyramid Wilmar (Pvt) Ltd', country: 'Sri Lanka' },
  { keywords: ['keeri samba', 'araliya', 'samba'], brandName: 'Araliya / Central Harvest', manufacturer: 'Araliya Rice Mills', country: 'Sri Lanka' },
  { keywords: ['watalappan', 'ceylon classic'], brandName: 'Ceylon Classic', manufacturer: 'Ceylon Gourmet Kitchen (Pvt) Ltd', country: 'Sri Lanka' },
  { keywords: ['munchee'], brandName: 'Munchee', manufacturer: 'Ceylon Biscuits Ltd (CBL)', country: 'Sri Lanka' },
  { keywords: ['anchor'], brandName: 'Anchor', manufacturer: 'Fonterra Brands Lanka (Pvt) Ltd', country: 'New Zealand / Sri Lanka' },
]

const KNOWN_BARCODE_PRESETS: Record<string, Partial<ScannedProductMetadata>> = {
  '4790123456901': {
    name: 'Fresh Organic Carrots 1kg',
    brandName: 'Highland Fresh Farms',
    manufacturer: 'Highland Agro Growers Co-op',
    netWeight: '1kg',
    variant: 'Upcountry Organic Root',
    countryOfRegistration: 'Sri Lanka',
    unitPriceLkr: '380',
    category: 'Fruits & Vegetables',
  },
  '4790123456902': {
    name: 'Crisp Royal Gala Apples 1kg',
    brandName: 'Royal Gala',
    manufacturer: 'Lanka Agro Fresh Imports',
    netWeight: '1kg',
    variant: 'Sweet Crisp Red Apple',
    countryOfRegistration: 'Sri Lanka',
    unitPriceLkr: '890',
    category: 'Fruits & Vegetables',
  },
  '4790123456796': {
    name: 'Keeri Samba Rice 5kg',
    brandName: 'Lanka Foods',
    manufacturer: 'Araliya Rice Mills',
    netWeight: '5kg',
    variant: 'Keeri Samba · Short Aromatic Grain',
    countryOfRegistration: 'Sri Lanka',
    unitPriceLkr: '1450',
    category: 'Grocery & Dry Products',
  },
  '4790123456801': {
    name: 'Rich Life Fresh Milk 1L',
    brandName: 'Rich Life',
    manufacturer: 'Rich Life Dairies Ltd',
    netWeight: '1L',
    variant: 'Full Cream UHT Milk',
    countryOfRegistration: 'Sri Lanka',
    unitPriceLkr: '520',
    category: 'Dairy & Chilled Products',
  },
  '4790123456803': {
    name: 'Kotmale Set Yoghurt 80ml (8-pack)',
    brandName: 'Kotmale',
    manufacturer: 'Kotmale Dairy Products Ltd',
    netWeight: '80ml × 8 (640ml)',
    variant: 'Plain Set Yoghurt',
    countryOfRegistration: 'Sri Lanka',
    unitPriceLkr: '560',
    category: 'Dairy & Chilled Products',
  },
  '4790999111222': {
    name: 'Highland Kalkiri Flavoured Milk 180ml',
    brandName: 'Highland',
    manufacturer: 'Milco (Pvt) Ltd',
    netWeight: '180ml',
    variant: 'Traditional Vanilla Kalkiri',
    countryOfRegistration: 'Sri Lanka',
    unitPriceLkr: '190',
    category: 'Dairy & Chilled Products',
  },
  '4790999111333': {
    name: 'Ceylon Classic Watalappan 500g',
    brandName: 'Ceylon Classic',
    manufacturer: 'Ceylon Gourmet Kitchen (Pvt) Ltd',
    netWeight: '500g',
    variant: 'Jaggery & Cardamom Coconut Custard',
    countryOfRegistration: 'Sri Lanka',
    unitPriceLkr: '750',
    category: 'Bakery & Prepared Food',
  },
}

/** Parses scanned GS1/JSON/delimited barcode payloads into normalized SKU, batch, quantity, and expiry fields. */
export function parseScannedPayload(raw: string): ParsedScanPayload {
  const trimmed = raw.trim()
  if (!trimmed) return { lookupCode: '', barcode: '' }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const data = JSON.parse(trimmed) as Record<string, unknown>
      const barcode = typeof data.barcode === 'string' ? data.barcode.trim() : ''
      const sku = typeof data.sku === 'string' ? data.sku.trim().toUpperCase() : undefined
      const lookupCode = barcode || sku || trimmed
      return {
        lookupCode,
        barcode: barcode || sku || trimmed,
        sku,
        name: typeof data.name === 'string' ? data.name.trim() : undefined,
        category: typeof data.category === 'string' ? data.category.trim() : undefined,
        supplier: typeof data.supplier === 'string' ? data.supplier.trim() : undefined,
        zoneCode: typeof data.zoneCode === 'string' ? data.zoneCode.trim().toUpperCase() : undefined,
        stockQty: typeof data.stockQty === 'number' && Number.isInteger(data.stockQty) && data.stockQty >= 0
          ? data.stockQty
          : undefined,
        batchNumber: typeof data.batchNumber === 'string' ? data.batchNumber.trim() : undefined,
        expiryDate: typeof data.expiryDate === 'string' ? data.expiryDate.trim() : undefined,
        unitPriceLkr: typeof data.unitPriceLkr === 'number' && Number.isFinite(data.unitPriceLkr) && data.unitPriceLkr >= 0
          ? data.unitPriceLkr
          : undefined,
      }
    } catch {
      // Fall through to plain barcode text when JSON is malformed.
    }
  }

  return { lookupCode: trimmed, barcode: trimmed }
}

export function suggestSkuFromBarcode(barcode: string): string {
  const clean = barcode.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  if (!clean) return ''
  return `SKU-${clean.slice(-6)}`
}

export function identifyProduct(products: WarehouseProduct[], query: string) {
  const value = query.trim()
  if (!value) return undefined
  const matches = products.filter(item => item.sku.toLowerCase() === value.toLowerCase() || item.barcode === value)
  return matches.length === 1 ? matches[0] : undefined
}

/** Infers the product country of registration from standard GS1 barcode prefix digits. */
export function inferCountryFromBarcode(barcode: string): string {
  const digits = barcode.replace(/\D/g, '')
  if (!digits) return 'Sri Lanka'
  if (digits.startsWith('479')) return 'Sri Lanka'
  if (digits.startsWith('890')) return 'India'
  if (digits.startsWith('885')) return 'Thailand'
  if (digits.startsWith('880')) return 'South Korea'
  if (digits.startsWith('955')) return 'Malaysia'
  if (digits.startsWith('93')) return 'Australia'
  if (/^69[0-5]/.test(digits)) return 'China'
  if (/^(45|49)/.test(digits)) return 'Japan'
  if (digits.startsWith('50')) return 'United Kingdom'
  if (/^(0\d|1[0-3])/.test(digits)) return 'United States'
  return 'Sri Lanka'
}

/** Auto-classifies a product's likely department and storage zone from its product name and category. */
export function classifyProductDepartmentAndZone(
  name: string,
  category = ''
): { department: WarehouseDepartment; zoneCode: string; category: string } {
  const text = `${name} ${category}`.toLowerCase()

  if (/(frozen|ice cream|sailfish|nugget|freezer|gelato|sorbet|popsicle)/.test(text)) {
    return { department: 'Meat & Seafood', zoneCode: 'ZONE-E', category: 'Frozen Products' }
  }
  if (/(chicken|beef|mutton|pork|prawn|fish|tuna|meat|seafood|sausage|bacon)/.test(text)) {
    return { department: 'Meat & Seafood', zoneCode: 'ZONE-B', category: 'Meat & Seafood' }
  }
  if (/(bread|croissant|bakery|cake|bun|pastry|watalappan|cookie|muffin|sandwich|prepared)/.test(text)) {
    return { department: 'Hot Kitchen', zoneCode: 'ZONE-F', category: 'Bakery & Prepared Food' }
  }
  if (/(milk|yoghurt|yogurt|butter|cheese|egg|dairy|chilled|kalkiri|curd|paneer|cream cheese)/.test(text)) {
    return { department: 'Vegetable & Fresh Foods', zoneCode: 'ZONE-D', category: 'Dairy & Chilled Products' }
  }
  if (/(apple|carrot|tomato|banana|mango|onion|potato|vegetable|fruit|greens|spinach|chili|produce|leek|cabbage)/.test(text)) {
    return { department: 'Vegetable & Fresh Foods', zoneCode: 'ZONE-A', category: 'Fruits & Vegetables' }
  }
  if (/(tea|coffee|soda|juice|water|drink|cola|nescafe|milo|beverage|nectar)/.test(text)) {
    return { department: 'Dry department', zoneCode: 'ZONE-G', category: 'Beverages' }
  }
  if (/(toothpaste|shampoo|soap|lotion|sanit|deodorant|personal care|health|vitamin|cream)/.test(text)) {
    return { department: 'Dry department', zoneCode: 'ZONE-H', category: 'Personal Care & Health' }
  }
  if (/(detergent|dishwash|vim|sunlight|cleaner|bleach|household|tissue|mop|disinfect)/.test(text)) {
    return { department: 'Dry department', zoneCode: 'ZONE-I', category: 'Household Products' }
  }
  if (/(rice|sugar|flour|oil|dhal|lentil|biscuit|noodle|spice|curry|cinnamon|pepper|turmeric|chili|salt|dry|grocery|samba)/.test(text)) {
    return { department: 'Dry department', zoneCode: 'ZONE-C', category: 'Grocery & Dry Products' }
  }

  return { department: 'Dry department', zoneCode: 'ZONE-J', category: category.trim() || 'Other Products' }
}

/** Picks the first unoccupied shelf bin matching the target storage zone code. */
export function pickAvailableShelfForZone<
  T extends { locationCode: string; zoneCode: string; bin?: string; status: string }
>(
  shelves: readonly T[],
  zoneCode: string,
  preferredCodeOrBin?: string
): { locationCode: string; status: string; autoSelected: boolean } {
  const usable = shelves
    .filter((s) => s.zoneCode === zoneCode && s.status !== 'Unavailable / Maintenance')
    .sort((a, b) => a.locationCode.localeCompare(b.locationCode))

  if (usable.length === 0) {
    return { locationCode: '', status: 'Receiving', autoSelected: false }
  }

  const firstAvailable = usable.find((s) => s.status === 'Available')
  if (firstAvailable) {
    return { locationCode: firstAvailable.locationCode, status: firstAvailable.status, autoSelected: true }
  }

  if (preferredCodeOrBin) {
    const existingMatch = usable.find(
      (s) =>
        s.locationCode.toLowerCase() === preferredCodeOrBin.toLowerCase() ||
        (s.bin ?? '').toLowerCase() === preferredCodeOrBin.toLowerCase()
    )
    if (existingMatch) {
      return { locationCode: existingMatch.locationCode, status: existingMatch.status, autoSelected: false }
    }
  }

  return { locationCode: usable[0].locationCode, status: usable[0].status, autoSelected: false }
}

function extractNetWeight(text: string): string {
  const match = text.match(/(\d+(?:\.\d+)?\s?(?:kg|g|ml|mL|l|L))(?:\s*\((\d+[-\s]?pack)\))?/i)
  if (match) return match[0].trim()
  const packMatch = text.match(/(\d+[-\s]?pack|\d+\s?pcs|\d+\s?m)/i)
  return packMatch ? packMatch[0].trim() : 'Standard Pack'
}

function extractVariant(name: string, category?: string): string {
  const lower = name.toLowerCase()
  if (lower.includes('set yoghurt')) return 'Set Yoghurt · Natural Creamy'
  if (lower.includes('chocolate cream')) return 'Chocolate Cream'
  if (lower.includes('vanilla')) return 'Vanilla Flavour'
  if (lower.includes('kalkiri')) return 'Traditional Vanilla Flavoured Milk'
  if (lower.includes('watalappan')) return 'Jaggery & Cardamom Coconut Custard'
  if (lower.includes('keeri samba')) return 'Keeri Samba · Short Grain'
  if (lower.includes('salted butter')) return 'Salted Dairy Butter'
  if (lower.includes('whole wheat')) return 'Whole Wheat · High Fibre'
  if (lower.includes('bopf')) return 'Ceylon BOPF Black Tea'
  if (lower.includes('cream soda')) return 'Cream Soda Carbonated'
  if (lower.includes('herbal')) return 'Herbal Formula'
  if (lower.includes('organic')) return 'Upcountry Organic Grade A'
  if (lower.includes('red split')) return 'Mysore Split Lentils'
  if (lower.includes('jumbo prawns')) return 'Fresh Sea Harvest · Deveined'
  if (lower.includes('fresh milk')) return 'Full Cream Fresh Dairy'
  return category?.trim() || 'Standard Grade'
}

/** Resolves full product specifications, unit price, and recommended bin placement for scanned input. */
export function resolveScannedProductMetadata(
  rawValue: string,
  matchedProduct?: WarehouseProduct
): ScannedProductMetadata {
  const trimmed = rawValue.trim()
  let extra: Record<string, unknown> = {}
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      extra = JSON.parse(trimmed) as Record<string, unknown>
    } catch {
      extra = {}
    }
  }

  const parsed = parseScannedPayload(rawValue)
  const barcode = matchedProduct?.barcode || parsed.barcode || trimmed
  const preset = KNOWN_BARCODE_PRESETS[barcode] ?? {}

  const name =
    matchedProduct?.name ||
    parsed.name ||
    preset.name ||
    ''

  const combinedText = `${name} ${matchedProduct?.supplier ?? ''} ${parsed.supplier ?? ''}`.toLowerCase()
  const knownBrand = KNOWN_BRAND_CATALOG.find((b) => b.keywords.some((kw) => combinedText.includes(kw)))

  const brandName =
    (typeof extra.brandName === 'string' && extra.brandName.trim()) ||
    (typeof extra.brand === 'string' && extra.brand.trim()) ||
    preset.brandName ||
    knownBrand?.brandName ||
    (matchedProduct?.supplier && matchedProduct.supplier !== 'Scanned Inbound' ? matchedProduct.supplier : '') ||
    parsed.supplier ||
    'OLGAX Partner Brand'

  const manufacturer =
    (typeof extra.manufacturer === 'string' && extra.manufacturer.trim()) ||
    preset.manufacturer ||
    knownBrand?.manufacturer ||
    matchedProduct?.supplier ||
    parsed.supplier ||
    'Certified FMCG Producer'

  const netWeight =
    (typeof extra.netWeight === 'string' && extra.netWeight.trim()) ||
    (typeof extra.weight === 'string' && extra.weight.trim()) ||
    preset.netWeight ||
    extractNetWeight(name || '')

  const category =
    matchedProduct?.category ||
    parsed.category ||
    preset.category ||
    ''

  const variant =
    (typeof extra.variant === 'string' && extra.variant.trim()) ||
    (typeof extra.flavor === 'string' && extra.flavor.trim()) ||
    preset.variant ||
    extractVariant(name || '', category)

  const countryOfRegistration =
    (typeof extra.countryOfRegistration === 'string' && extra.countryOfRegistration.trim()) ||
    (typeof extra.country === 'string' && extra.country.trim()) ||
    preset.countryOfRegistration ||
    knownBrand?.country ||
    inferCountryFromBarcode(barcode)

  const numericPrice = matchedProduct?.price
    ? matchedProduct.price.replace(/[^\d.]/g, '')
    : undefined

  const unitPriceLkr =
    (typeof extra.unitPriceLkr === 'number' && String(extra.unitPriceLkr)) ||
    (typeof extra.price === 'number' && String(extra.price)) ||
    numericPrice ||
    preset.unitPriceLkr ||
    '0'

  const placement = classifyProductDepartmentAndZone(name, category)
  const resolvedDepartment =
    typeof extra.department === 'string' &&
    WAREHOUSE_DEPARTMENTS.includes(extra.department.trim() as WarehouseDepartment)
      ? (extra.department.trim() as WarehouseDepartment)
      : placement.department

  const resolvedZone =
    matchedProduct?.zoneCode ||
    parsed.zoneCode ||
    placement.zoneCode

  return {
    barcode,
    sku: matchedProduct?.sku || parsed.sku || suggestSkuFromBarcode(barcode),
    name,
    brandName,
    manufacturer,
    netWeight,
    variant,
    countryOfRegistration,
    unitPriceLkr,
    category: category || placement.category,
    supplier: manufacturer || brandName,
    department: resolvedDepartment,
    zoneCode: resolvedZone,
  }
}

export type ProductNameSuggestion = {
  name: string
  sku: string
  barcode: string
  category: string
  zoneCode: string
  source: 'inventory' | 'catalog'
  stock?: number
}

function buildSyntheticBarcodeFromName(name: string): string {
  const normalized = name.trim().toLowerCase()
  let hash = 0
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) % 1000000000
  }
  const body = String(Math.abs(hash)).padStart(10, '0')
  return `479${body}`
}

export function getProductNameCatalogSuggestions(
  products: WarehouseProduct[],
  query: string,
  limit = 8
): ProductNameSuggestion[] {
  const needle = query.trim().toLowerCase()
  const seenNames = new Set<string>()
  const combined: ProductNameSuggestion[] = []

  for (const p of products) {
    const key = p.name.trim().toLowerCase()
    if (!key || seenNames.has(key)) continue
    seenNames.add(key)
    combined.push({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode || p.sku,
      category: p.category || classifyProductDepartmentAndZone(p.name).category,
      zoneCode: p.zoneCode || classifyProductDepartmentAndZone(p.name).zoneCode,
      source: 'inventory',
      stock: p.stock,
    })
  }

  for (const [barcode, preset] of Object.entries(KNOWN_BARCODE_PRESETS)) {
    const name = preset.name?.trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (seenNames.has(key)) continue
    seenNames.add(key)
    const placement = classifyProductDepartmentAndZone(name, preset.category)
    combined.push({
      name,
      sku: suggestSkuFromBarcode(barcode),
      barcode,
      category: preset.category || placement.category,
      zoneCode: placement.zoneCode,
      source: 'catalog',
    })
  }

  if (!needle) return combined.slice(0, limit)

  const startsWithMatches: ProductNameSuggestion[] = []
  const partialMatches: ProductNameSuggestion[] = []
  for (const item of combined) {
    const lowerName = item.name.toLowerCase()
    const lowerSku = item.sku.toLowerCase()
    if (lowerName.startsWith(needle) || lowerSku.startsWith(needle)) {
      startsWithMatches.push(item)
    } else if (lowerName.includes(needle) || lowerSku.includes(needle)) {
      partialMatches.push(item)
    }
  }

  return [...startsWithMatches, ...partialMatches].slice(0, limit)
}

export function resolveScannedProductByName(
  productName: string,
  products: WarehouseProduct[]
): { matched?: WarehouseProduct; payload: string; isExisting: boolean } {
  const trimmed = productName.trim()
  const lower = trimmed.toLowerCase()
  if (!lower) {
    return { payload: '', isExisting: false }
  }

  const exactInventory = products.find((p) => p.name.trim().toLowerCase() === lower)
  if (exactInventory) {
    return {
      matched: exactInventory,
      payload: exactInventory.barcode || exactInventory.sku,
      isExisting: true,
    }
  }

  const partialInventory = products.filter((p) => p.name.trim().toLowerCase().includes(lower))
  if (partialInventory.length === 1) {
    const single = partialInventory[0]
    return {
      matched: single,
      payload: single.barcode || single.sku,
      isExisting: true,
    }
  }

  const presetMatch = Object.entries(KNOWN_BARCODE_PRESETS).find(
    ([, preset]) => preset.name?.trim().toLowerCase() === lower
  )
  if (presetMatch) {
    return {
      payload: presetMatch[0],
      isExisting: false,
    }
  }

  const syntheticBarcode = buildSyntheticBarcodeFromName(trimmed)
  return {
    payload: JSON.stringify({
      barcode: syntheticBarcode,
      sku: suggestSkuFromBarcode(syntheticBarcode),
      name: trimmed,
    }),
    isExisting: false,
  }
}

/** Demo search: an exact code, or a part of the product name. */
export function identifyDemoProduct(products: WarehouseProduct[], query: string) {
  const value = query.trim().toLowerCase()
  if (!value) return undefined
  return products.find(
    (item) =>
      item.barcode === value ||
      item.sku.toLowerCase() === value ||
      item.name.toLowerCase().includes(value),
  )
}

/** A stock count is a whole number, zero or more. An empty field is not zero. */
export function isWholeNumber(text: string): boolean {
  const value = Number(text)
  return text.trim() !== '' && Number.isInteger(value) && value >= 0
}
