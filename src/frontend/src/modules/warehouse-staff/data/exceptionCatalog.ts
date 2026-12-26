import type { WarehouseDepartment } from './stockLookup'

export type ExceptionSourceChoice = 'By Supplier' | 'Within the Warehouse'

export type QuantityScaleOption =
  | 'units'
  | 'kg'
  | 'g'
  | 'liters'
  | 'ml'
  | 'packs'
  | 'boxes'
  | 'bottles'
  | 'crates'

export const QUANTITY_SCALE_OPTIONS: readonly QuantityScaleOption[] = [
  'units',
  'kg',
  'g',
  'liters',
  'ml',
  'packs',
  'boxes',
  'bottles',
  'crates',
]

export type ExceptionZoneSpec = {
  zoneCode: string
  zoneLabel: string
  department: WarehouseDepartment
  damageReasons: readonly [string, string, string, string, string]
}

export const EXCEPTION_ZONE_CATALOG: readonly ExceptionZoneSpec[] = [
  {
    zoneCode: 'ZONE-A',
    zoneLabel: 'Zone A · Fruits & Vegetables',
    department: 'Vegetable & Fresh Foods',
    damageReasons: ['Rotten', 'Overripe', 'Physical Damage', 'Pest Damage', 'Fungal Growth'],
  },
  {
    zoneCode: 'ZONE-B',
    zoneLabel: 'Zone B · Meat & Seafood',
    department: 'Meat & Seafood',
    damageReasons: ['Spoilage', 'Temperature Failure', 'Contamination', 'Discoloration', 'Packaging Damage'],
  },
  {
    zoneCode: 'ZONE-C',
    zoneLabel: 'Zone C · Grocery & Dry Products',
    department: 'Dry department',
    damageReasons: ['Packaging Damage', 'Leakage', 'Pest Infestation', 'Moisture Damage', 'Broken Product'],
  },
  {
    zoneCode: 'ZONE-D',
    zoneLabel: 'Zone D · Dairy & Chilled Products',
    department: 'Vegetable & Fresh Foods',
    damageReasons: ['Spoilage', 'Swollen Packaging', 'Temperature Failure', 'Leakage', 'Contamination'],
  },
  {
    zoneCode: 'ZONE-E',
    zoneLabel: 'Zone E · Frozen Products',
    department: 'Meat & Seafood',
    damageReasons: ['Defrosting', 'Freezer Failure', 'Freezer Burn', 'Packaging Damage', 'Spoilage'],
  },
  {
    zoneCode: 'ZONE-F',
    zoneLabel: 'Zone F · Bakery & Prepared Food',
    department: 'Hot Kitchen',
    damageReasons: ['Fungal Growth', 'Overbaking', 'Stale Product', 'Physical Damage', 'Unsold Product'],
  },
  {
    zoneCode: 'ZONE-G',
    zoneLabel: 'Zone G · Beverages',
    department: 'Dry department',
    damageReasons: ['Bottle Damage', 'Can Damage', 'Leakage', 'Seal Damage', 'Packaging Damage'],
  },
  {
    zoneCode: 'ZONE-H',
    zoneLabel: 'Zone H · Personal Care & Health',
    department: 'Dry department',
    damageReasons: ['Leakage', 'Packaging Damage', 'Seal Damage', 'Manufacturing Defect', 'Broken Product'],
  },
  {
    zoneCode: 'ZONE-I',
    zoneLabel: 'Zone I · Household Products',
    department: 'Dry department',
    damageReasons: ['Broken Product', 'Leakage', 'Rust Damage', 'Packaging Damage', 'Manufacturing Defect'],
  },
  {
    zoneCode: 'ZONE-J',
    zoneLabel: 'Zone J · Other Products',
    department: 'Dry department',
    damageReasons: ['Physical Damage', 'Missing Parts', 'Manufacturing Defect', 'Packaging Damage', 'Broken Product'],
  },
]

/** Returns the zone-specific damage reason options for Damaged exception logging. */
export function getDamageReasonsForZone(zoneCodeOrLabel: string): readonly string[] {
  const normalized = zoneCodeOrLabel.trim().toUpperCase()
  const match = EXCEPTION_ZONE_CATALOG.find(
    (z) =>
      z.zoneCode === normalized ||
      normalized.includes(z.zoneCode) ||
      z.zoneLabel.toUpperCase() === normalized ||
      normalized.includes(z.zoneLabel.toUpperCase().replace(' · ', ' - ')) ||
      normalized.includes(z.zoneLabel.split('·')[1]?.trim().toUpperCase() || '__NONE__')
  )
  return match ? match.damageReasons : EXCEPTION_ZONE_CATALOG[EXCEPTION_ZONE_CATALOG.length - 1].damageReasons
}

/** Resolves an ExceptionZoneSpec by short zone code (e.g. "ZONE-A") or display label. */
export function resolveExceptionZoneByCodeOrLabel(zoneCodeOrLabel?: string): ExceptionZoneSpec | undefined {
  if (!zoneCodeOrLabel) return undefined
  const raw = zoneCodeOrLabel.trim()
  const upper = raw.toUpperCase()
  const zoneLetterMatch = /\bZONE[\s-]*([A-J])\b/i.exec(raw)
  if (zoneLetterMatch) {
    const code = `ZONE-${zoneLetterMatch[1].toUpperCase()}`
    const byCode = EXCEPTION_ZONE_CATALOG.find((z) => z.zoneCode === code)
    if (byCode) return byCode
  }
  return EXCEPTION_ZONE_CATALOG.find(
    (z) =>
      z.zoneCode === upper ||
      z.zoneLabel.toUpperCase() === upper ||
      upper.includes(z.zoneLabel.split('·')[1]?.trim().toUpperCase() || '__NONE__')
  )
}

export function inferDefaultScaleForProduct(productName: string, netWeight = ''): QuantityScaleOption {
  const text = `${productName} ${netWeight}`.toLowerCase()
  if (/\b(kg|kilogram)\b|\d+\s*kg\b/.test(text)) return 'kg'
  if (/\b(ml|milliliter)\b|\d+\s*ml\b/.test(text)) return 'bottles'
  if (/\b(\d+\s*l|liter|litre)\b/.test(text)) return 'liters'
  if (/\b(pack|pouch|sachet)\b/.test(text)) return 'packs'
  if (/\b(box|carton)\b/.test(text)) return 'boxes'
  if (/\b(bottle|drink|juice|water|cola)\b/.test(text)) return 'bottles'
  return 'units'
}

/** Formats department, zone, reason, and scale metadata into a structured backend note prefix. */
export function buildStructuredExceptionNote(params: {
  reason?: string
  unit: string
  department?: string
  zoneLabel?: string
  userNote: string
}): string {
  const parts: string[] = []
  if (params.reason?.trim()) parts.push(`Reason: ${params.reason.trim()}`)
  if (params.unit.trim()) parts.push(`Scale: ${params.unit.trim()}`)
  if (params.department?.trim()) parts.push(`Dept: ${params.department.trim()}`)
  if (params.zoneLabel?.trim()) parts.push(`Zone: ${params.zoneLabel.trim()}`)
  const prefix = parts.length > 0 ? `[${parts.join(' | ')}] ` : ''
  return `${prefix}${params.userNote.trim()}`.trim()
}

/** Extracts structured reason, scale, department, and clean user notes from an exception record's note text. */
export function parseStructuredExceptionMeta(notes?: string): {
  reason?: string
  unit?: string
  department?: string
  zoneLabel?: string
  cleanNotes: string
} {
  if (!notes) return { cleanNotes: '' }
  const match = /^\s*\[([^\]]+)\]\s*(.*)$/s.exec(notes)
  if (!match) return { cleanNotes: notes }
  const metaBlock = match[1]
  const cleanNotes = match[2] ?? ''
  let reason: string | undefined
  let unit: string | undefined
  let department: string | undefined
  let zoneLabel: string | undefined
  for (const seg of metaBlock.split('|')) {
    const colonIdx = seg.indexOf(':')
    if (colonIdx === -1) continue
    const key = seg.slice(0, colonIdx).trim().toLowerCase()
    const val = seg.slice(colonIdx + 1).trim()
    if (!val) continue
    if (key === 'reason') reason = val
    else if (key === 'scale' || key === 'unit') unit = val
    else if (key === 'dept' || key === 'department') department = val
    else if (key === 'zone') zoneLabel = val
  }
  return { reason, unit, department, zoneLabel, cleanNotes }
}
