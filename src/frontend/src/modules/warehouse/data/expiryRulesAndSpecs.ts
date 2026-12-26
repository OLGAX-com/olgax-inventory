import {
  resolveScannedProductMetadata,
  type WarehouseDepartment,
} from '../../warehouse-staff/data/stockLookup'

export type SavedProductSpecs = {
  sku: string
  barcode: string
  name: string
  brandName: string
  manufacturer: string
  netWeight: string
  variant: string
  countryOfRegistration: string
  department: WarehouseDepartment
  category: string
  unitPriceLkr: number
  updatedAt: string
}

export type DemoScannedProductSyncRecord = SavedProductSpecs & {
  zoneCode: string
  zoneName: string
  rack: string
  bin: string
  stockQty: number
  reorderLevel: number
  batchNumber: string
  expiryDate: string
  mode: 'add' | 'update'
}

export type NearExpiryRuleConfig = {
  defaultDays: number
  productDays: Record<string, number>
  autoCaseOverrides: Record<
    string,
    {
      status?: 'Open' | 'Investigating' | 'Resolved'
      notes?: string
      actionRequired?: string
    }
  >
}

export type NearExpiryPresetOption = {
  value: string
  label: string
  days: number
}

export const NEAR_EXPIRY_PRESETS: NearExpiryPresetOption[] = [
  { value: '3', label: 'Before 3 days', days: 3 },
  { value: '7', label: 'Before 1 week (7 days)', days: 7 },
  { value: '14', label: 'Before 2 weeks (14 days)', days: 14 },
  { value: '30', label: 'Before 1 month (30 days)', days: 30 },
  { value: '60', label: 'Before 2 months (60 days)', days: 60 },
]

const PRODUCT_SPECS_KEY = 'olgax_warehouse_scanned_specs_v1'
const DEMO_INVENTORY_SYNC_KEY = 'olgax_warehouse_demo_inventory_sync_v1'
const DEMO_PRODUCT_HISTORY_KEY = 'olgax_warehouse_demo_product_history_v1'
const EXPIRY_RULES_KEY = 'olgax_warehouse_expiry_rules_v1'

const DEFAULT_EXPIRY_RULES: NearExpiryRuleConfig = {
  defaultDays: 30,
  productDays: {},
  autoCaseOverrides: {},
}

function readStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeStorageJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* optional storage */
  }
}

/** Persists scanned product specifications locally for demo fallback display. */
export function saveScannedProductSpecs(entry: SavedProductSpecs): void {
  const current = readStorageJson<Record<string, SavedProductSpecs>>(PRODUCT_SPECS_KEY, {})
  const skuKey = entry.sku.trim().toUpperCase()
  const barcodeKey = entry.barcode.trim()
  if (skuKey) current[`sku:${skuKey}`] = entry
  if (barcodeKey) current[`bar:${barcodeKey}`] = entry
  writeStorageJson(PRODUCT_SPECS_KEY, current)
}

export function getSavedProductSpecs(sku?: string, barcode?: string): SavedProductSpecs | null {
  const current = readStorageJson<Record<string, SavedProductSpecs>>(PRODUCT_SPECS_KEY, {})
  const skuKey = sku?.trim().toUpperCase()
  const barcodeKey = barcode?.trim()
  if (skuKey && current[`sku:${skuKey}`]) return current[`sku:${skuKey}`]
  if (barcodeKey && current[`bar:${barcodeKey}`]) return current[`bar:${barcodeKey}`]
  return null
}

export function pushDemoScannedInventorySync(record: DemoScannedProductSyncRecord): void {
  const current = readStorageJson<Record<string, DemoScannedProductSyncRecord>>(
    DEMO_INVENTORY_SYNC_KEY,
    {}
  )
  current[record.sku.trim().toUpperCase()] = record
  writeStorageJson(DEMO_INVENTORY_SYNC_KEY, current)
}

export function notifyWarehouseInventoryUpdated(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem('olgax_warehouse_live_sync_pulse', String(Date.now()))
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('olgax_warehouse_sync')
      channel.postMessage({ type: 'inventory-updated', at: Date.now() })
      channel.close()
    }
  } catch {
    /* optional cross-tab sync */
  }
}

export function loadDemoScannedInventorySync(): DemoScannedProductSyncRecord[] {
  const current = readStorageJson<Record<string, DemoScannedProductSyncRecord>>(
    DEMO_INVENTORY_SYNC_KEY,
    {}
  )
  return Object.values(current)
}

export type DemoProductHistoryEntry = {
  id: string
  sku: string
  barcode: string
  productName: string
  entryType: string
  addedQty: number
  stockBefore: number
  stockAfter: number
  unitPriceLkr: number
  unitPriceFormatted: string
  totalPriceLkr: number
  totalPriceFormatted: string
  expiryDate: string
  zoneCode: string
  locationSummary: string
  actor: string
  notes: string
  recordedAtUtc: string
}

export function pushDemoProductHistoryEntry(entry: Omit<DemoProductHistoryEntry, 'id' | 'unitPriceFormatted' | 'totalPriceFormatted'>): void {
  const all = readStorageJson<Record<string, DemoProductHistoryEntry[]>>(DEMO_PRODUCT_HISTORY_KEY, {})
  const key = entry.sku.trim().toUpperCase()
  const existing = all[key] ?? []
  const formatted: DemoProductHistoryEntry = {
    ...entry,
    sku: key,
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    unitPriceFormatted: `LKR ${entry.unitPriceLkr.toLocaleString()}`,
    totalPriceFormatted: `LKR ${entry.totalPriceLkr.toLocaleString()}`,
  }
  all[key] = [formatted, ...existing]
  writeStorageJson(DEMO_PRODUCT_HISTORY_KEY, all)
}

export function loadDemoProductHistoryEntries(
  sku: string,
  fallback?: {
    barcode?: string
    name: string
    stock: number
    unitPriceLkr: number
    expiry: string
    zone: string
    bin: string
    addedAt?: string
  }
): DemoProductHistoryEntry[] {
  const all = readStorageJson<Record<string, DemoProductHistoryEntry[]>>(DEMO_PRODUCT_HISTORY_KEY, {})
  const key = sku.trim().toUpperCase()
  const rows = all[key] ?? []
  if (rows.length > 0) return rows
  if (!fallback) return []
  const total = Math.max(0, fallback.stock) * Math.max(0, fallback.unitPriceLkr)
  return [
    {
      id: `baseline-${key}`,
      sku: key,
      barcode: fallback.barcode || key,
      productName: fallback.name,
      entryType: 'Initial Stock Record',
      addedQty: fallback.stock,
      stockBefore: 0,
      stockAfter: fallback.stock,
      unitPriceLkr: fallback.unitPriceLkr,
      unitPriceFormatted: `LKR ${fallback.unitPriceLkr.toLocaleString()}`,
      totalPriceLkr: total,
      totalPriceFormatted: `LKR ${total.toLocaleString()}`,
      expiryDate: fallback.expiry || 'N/A',
      zoneCode: fallback.zone.split('·')[0].trim(),
      locationSummary: `${fallback.zone.split('·')[0].trim()} · ${fallback.bin}`,
      actor: 'Warehouse System',
      notes: `Current recorded balance (${fallback.stock} units).`,
      recordedAtUtc: fallback.addedAt || new Date().toISOString(),
    },
  ]
}

export function parseUnitPriceNumber(priceFormattedOrRaw?: string | number): number {
  if (typeof priceFormattedOrRaw === 'number' && Number.isFinite(priceFormattedOrRaw)) {
    return priceFormattedOrRaw
  }
  const cleaned = String(priceFormattedOrRaw || '').replace(/[^0-9.]/g, '')
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : 0
}

export function formatInventoryAddedDateTime(iso?: string): string {
  if (!iso || !iso.trim()) return 'Recorded baseline stock'
  return formatWarehouseLocalDateTime(iso)
}

const SL_OFFSET_MS = 5.5 * 60 * 60 * 1000

/**
 * Formats an ISO timestamp or legacy "25 Dec 2026 06:01 UTC" label into
 * Sri Lanka local date & time with seconds (YYYY-MM-DD · hh:mm:ss AM/PM), without "UTC".
 */
/** Formats an ISO timestamp or pre-formatted label into Asia/Colombo local date & time (with seconds). */
export function formatWarehouseLocalDateTime(isoOrLabel?: string): string {
  if (!isoOrLabel || !isoOrLabel.trim()) return 'N/A'
  const raw = isoOrLabel.trim()
  let parsedMs = Date.parse(raw)
  if (Number.isNaN(parsedMs)) {
    const legacyUtc = /^(\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d{2}:\d{2})(?::(\d{2}))?\s*UTC$/i.exec(raw)
    if (legacyUtc) {
      const normalized = `${legacyUtc[1]}:${legacyUtc[2] ?? '00'} UTC`
      parsedMs = Date.parse(normalized)
    }
  }
  if (Number.isNaN(parsedMs)) {
    return raw.replace(/\s*UTC$/i, '').trim()
  }
  const sl = new Date(parsedMs + SL_OFFSET_MS)
  const yyyy = sl.getUTCFullYear()
  const mm = String(sl.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(sl.getUTCDate()).padStart(2, '0')
  const hours24 = sl.getUTCHours()
  const ampm = hours24 >= 12 ? 'PM' : 'AM'
  const hours12 = String(hours24 % 12 || 12).padStart(2, '0')
  const mins = String(sl.getUTCMinutes()).padStart(2, '0')
  const secs = String(sl.getUTCSeconds()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd} · ${hours12}:${mins}:${secs} ${ampm}`
}

export type ResolvedInventoryProductSpecs = {
  barcode: string
  brandName: string
  manufacturer: string
  netWeight: string
  variant: string
  countryOfRegistration: string
  department: WarehouseDepartment
  pricePerUnitLkr: number
  pricePerUnitFormatted: string
  totalValuationLkr: number
  totalValuationFormatted: string
  addedAtIso: string
  addedAtFormatted: string
}

export function resolveInventoryProductSpecs(product: {
  sku: string
  name: string
  category: string
  stock: number
  unitPrice: string
  barcode?: string
  brandName?: string
  manufacturer?: string
  netWeight?: string
  variant?: string
  countryOfRegistration?: string
  department?: string
  unitPriceLkr?: number
  addedAt?: string
}): ResolvedInventoryProductSpecs {
  const saved = getSavedProductSpecs(product.sku, product.barcode)
  const inferred = resolveScannedProductMetadata(product.barcode || product.sku, {
    sku: product.sku,
    name: product.name,
    category: product.category,
    barcode: product.barcode || saved?.barcode || product.sku,
    supplier: product.manufacturer || saved?.manufacturer || '',
    stock: product.stock,
    batch: '',
    expiry: '',
    price: product.unitPrice,
    zone: '',
    rack: '',
    bin: '',
    zoneEmoji: '',
    status: 'Stored',
  })

  const pricePerUnitLkr =
    product.unitPriceLkr ??
    (saved?.unitPriceLkr && saved.unitPriceLkr > 0
      ? saved.unitPriceLkr
      : parseUnitPriceNumber(product.unitPrice || inferred.unitPriceLkr))

  const totalValuationLkr = Math.max(0, Math.round(pricePerUnitLkr * Math.max(0, product.stock)))

  return {
    barcode: product.barcode || saved?.barcode || inferred.barcode,
    brandName: product.brandName || saved?.brandName || inferred.brandName,
    manufacturer:
      product.manufacturer && product.manufacturer !== 'Scanned Inbound'
        ? product.manufacturer
        : saved?.manufacturer || inferred.manufacturer,
    netWeight: product.netWeight || saved?.netWeight || inferred.netWeight,
    variant: product.variant || saved?.variant || inferred.variant,
    countryOfRegistration:
      product.countryOfRegistration ||
      saved?.countryOfRegistration ||
      inferred.countryOfRegistration,
    department:
      (product.department as WarehouseDepartment | undefined) ||
      saved?.department ||
      inferred.department,
    pricePerUnitLkr,
    pricePerUnitFormatted: `LKR ${pricePerUnitLkr.toLocaleString()}`,
    totalValuationLkr,
    totalValuationFormatted: `LKR ${totalValuationLkr.toLocaleString()}`,
    addedAtIso: product.addedAt || saved?.updatedAt || '',
    addedAtFormatted: formatInventoryAddedDateTime(product.addedAt || saved?.updatedAt),
  }
}

export function loadNearExpiryRules(): NearExpiryRuleConfig {
  const loaded = readStorageJson<Partial<NearExpiryRuleConfig>>(EXPIRY_RULES_KEY, DEFAULT_EXPIRY_RULES)
  const defaultDays =
    typeof loaded.defaultDays === 'number' && Number.isFinite(loaded.defaultDays) && loaded.defaultDays >= 1
      ? Math.round(loaded.defaultDays)
      : 30
  return {
    defaultDays,
    productDays: loaded.productDays && typeof loaded.productDays === 'object' ? loaded.productDays : {},
    autoCaseOverrides:
      loaded.autoCaseOverrides && typeof loaded.autoCaseOverrides === 'object'
        ? loaded.autoCaseOverrides
        : {},
  }
}

export function saveNearExpiryRules(rules: NearExpiryRuleConfig): void {
  writeStorageJson(EXPIRY_RULES_KEY, rules)
}

export function parseIsoDateOnly(value: string): Date | null {
  const trimmed = value.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const dt = new Date(year, month - 1, day)
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null
  }
  return dt
}

export function formatIsoDateOnly(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysToDate(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  next.setDate(next.getDate() + days)
  return next
}

export function formatThresholdWindowLabel(days: number): string {
  const preset = NEAR_EXPIRY_PRESETS.find((p) => p.days === days)
  if (preset) return preset.label
  return `Before ${days} day${days === 1 ? '' : 's'} (Custom)`
}

export type ExpiryMonitoringStatus = 'Already Expired' | 'Near Expiry' | 'Safe' | 'Unknown'

export type ExpiryMonitoringEvaluation = {
  sku: string
  productName: string
  expiryDate: string
  alertStartDate: string
  thresholdDays: number
  thresholdLabel: string
  isCustomProductRule: boolean
  daysRemaining: number | null
  monitoringStatus: ExpiryMonitoringStatus
}

/** Evaluates a product's expiry date against configured threshold days into Expired / Near Expiry / Valid state. */
export function evaluateProductExpiryMonitoring(
  product: { sku: string; name: string; expiry: string },
  rules: NearExpiryRuleConfig,
  referenceDate: Date = new Date()
): ExpiryMonitoringEvaluation {
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  )
  const isCustomProductRule = typeof rules.productDays[product.sku] === 'number'
  const thresholdDays = isCustomProductRule
    ? Math.max(1, Math.round(rules.productDays[product.sku]))
    : Math.max(1, Math.round(rules.defaultDays))
  const thresholdLabel = formatThresholdWindowLabel(thresholdDays)

  const parsedExpiry = parseIsoDateOnly(product.expiry || '')
  if (!parsedExpiry) {
    return {
      sku: product.sku,
      productName: product.name,
      expiryDate: product.expiry || 'N/A',
      alertStartDate: 'N/A',
      thresholdDays,
      thresholdLabel,
      isCustomProductRule,
      daysRemaining: null,
      monitoringStatus: 'Unknown',
    }
  }

  const diffMs = parsedExpiry.getTime() - today.getTime()
  const daysRemaining = Math.round(diffMs / 86_400_000)
  const alertStartDate = formatIsoDateOnly(addDaysToDate(parsedExpiry, -thresholdDays))

  let monitoringStatus: ExpiryMonitoringStatus = 'Safe'
  if (daysRemaining < 0) {
    monitoringStatus = 'Already Expired'
  } else if (daysRemaining <= thresholdDays) {
    monitoringStatus = 'Near Expiry'
  }

  return {
    sku: product.sku,
    productName: product.name,
    expiryDate: formatIsoDateOnly(parsedExpiry),
    alertStartDate,
    thresholdDays,
    thresholdLabel,
    isCustomProductRule,
    daysRemaining,
    monitoringStatus,
  }
}

export type AutoExpiryAlertRecord = {
  id: string
  sku: string
  product: string
  barcode: string
  zone: string
  rack: string
  bin: string
  qty: number
  type: 'Near Expiry' | 'Already Expired'
  severity: 'High' | 'Medium'
  status: 'Open' | 'Investigating' | 'Resolved'
  reportedBy: string
  reportedDate: string
  expiryDate: string
  alertStartDate: string
  thresholdDays: number
  thresholdLabel: string
  isCustomProductRule: boolean
  daysRemaining: number
  notes: string
  actionRequired: string
  isAutoExpiry: true
}

/** Generates automatic expiry monitor rows from live inventory alongside configured alert thresholds. */
export function buildAutoExpiryAlerts(
  products: Array<{
    sku: string
    name: string
    zone: string
    rack: string
    bin: string
    stock: number
    expiry: string
    barcode?: string
    status?: string
  }>,
  rules: NearExpiryRuleConfig,
  referenceDate: Date = new Date()
): AutoExpiryAlertRecord[] {
  const alerts: AutoExpiryAlertRecord[] = []

  for (const product of products) {
    if (product.stock <= 0) continue
    const evalResult = evaluateProductExpiryMonitoring(product, rules, referenceDate)
    if (
      evalResult.monitoringStatus !== 'Near Expiry' &&
      evalResult.monitoringStatus !== 'Already Expired'
    ) {
      continue
    }

    const daysRemaining = evalResult.daysRemaining ?? 0
    const isExpired = evalResult.monitoringStatus === 'Already Expired'
    const id = `${isExpired ? 'AUTO-EXP-OD' : 'AUTO-EXP-NR'}-${product.sku}`
    const override = rules.autoCaseOverrides[id]

    const defaultNotes = isExpired
      ? `Product passed its expiry date (${evalResult.expiryDate}) by ${Math.abs(daysRemaining)} day${Math.abs(daysRemaining) === 1 ? '' : 's'}. Active alert window was ${evalResult.alertStartDate} → ${evalResult.expiryDate} (${evalResult.thresholdLabel}).`
      : daysRemaining === 0
      ? `Product expires today (${evalResult.expiryDate}). Monitoring window: ${evalResult.alertStartDate} → ${evalResult.expiryDate} (${evalResult.thresholdLabel}).`
      : `Expires in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} (${evalResult.expiryDate}). Near-expiry window active from ${evalResult.alertStartDate} to ${evalResult.expiryDate} (${evalResult.thresholdLabel}).`

    const defaultAction = isExpired
      ? 'Quarantine expired stock & issue removal instruction'
      : daysRemaining <= 3
      ? 'Prioritize immediate branch markdown / clearance dispatch'
      : 'Schedule FEFO priority picking before expiry window closes'

    alerts.push({
      id,
      sku: product.sku,
      product: product.name,
      barcode: product.barcode || product.sku,
      zone: product.zone,
      rack: product.rack,
      bin: product.bin,
      qty: product.stock,
      type: isExpired ? 'Already Expired' : 'Near Expiry',
      severity: isExpired || daysRemaining <= 7 ? 'High' : 'Medium',
      status: override?.status ?? 'Open',
      reportedBy: 'Expiry Monitor (Scan / Inventory)',
      reportedDate: `${evalResult.alertStartDate} → ${evalResult.expiryDate}`,
      expiryDate: evalResult.expiryDate,
      alertStartDate: evalResult.alertStartDate,
      thresholdDays: evalResult.thresholdDays,
      thresholdLabel: evalResult.thresholdLabel,
      isCustomProductRule: evalResult.isCustomProductRule,
      daysRemaining,
      notes: override?.notes || defaultNotes,
      actionRequired: override?.actionRequired || defaultAction,
      isAutoExpiry: true,
    })
  }

  return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining)
}

export const QUICK_DEAL_DISCOUNTS = [0, 5, 10, 30, 70, 100] as const
export type QuickDealDiscount = (typeof QUICK_DEAL_DISCOUNTS)[number]

export type QuickDealRecord = {
  id: string
  exceptionId: string
  sku: string
  productName: string
  qty: number
  measureLabel?: string
  originalUnitPriceLkr: number
  discountPercent: QuickDealDiscount
  discountedUnitPriceLkr: number
  targetBranch: string
  reason: string
  expiryDate: string
  createdAt: string
  createdAtUtc?: string
  status: 'Sent to Branches'
}

export type DisposalRecord = {
  id: string
  exceptionId: string
  sku: string
  productName: string
  qty: number
  measureLabel?: string
  disposalMethod: string
  reason: string
  notes: string
  expiryDate: string
  createdAt: string
  createdAtUtc?: string
  status: 'Disposed'
}

export type PurchasingReturnRecord = {
  id: string
  exceptionId: string
  sku: string
  productName: string
  qty: number
  measureLabel?: string
  purchasingManager: string
  reason: string
  notes: string
  expiryDate: string
  createdAt: string
  createdAtUtc?: string
  status: 'Sent to Purchasing Manager'
}

export type CharityAllocationRecord = {
  id: string
  exceptionId: string
  sku: string
  productName: string
  qty: number
  measureLabel?: string
  organization: string
  notes: string
  expiryDate: string
  createdAt: string
  createdAtUtc?: string
  status: 'Allocated to Charity'
}

export type ExceptionDispositionsStore = {
  quickDeals: QuickDealRecord[]
  disposals: DisposalRecord[]
  returns: PurchasingReturnRecord[]
  charities: CharityAllocationRecord[]
}

const DISPOSITIONS_KEY = 'olgax_warehouse_exception_dispositions_v1'

const EMPTY_DISPOSITIONS: ExceptionDispositionsStore = {
  quickDeals: [],
  disposals: [],
  returns: [],
  charities: [],
}

export function loadExceptionDispositions(): ExceptionDispositionsStore {
  const loaded = readStorageJson<Partial<ExceptionDispositionsStore>>(
    DISPOSITIONS_KEY,
    EMPTY_DISPOSITIONS
  )
  return {
    quickDeals: Array.isArray(loaded.quickDeals) ? loaded.quickDeals : [],
    disposals: Array.isArray(loaded.disposals) ? loaded.disposals : [],
    returns: Array.isArray(loaded.returns) ? loaded.returns : [],
    charities: Array.isArray(loaded.charities) ? loaded.charities : [],
  }
}

export function saveExceptionDispositions(store: ExceptionDispositionsStore): void {
  writeStorageJson(DISPOSITIONS_KEY, store)
}

export function computeDiscountedUnitPrice(
  originalUnitPriceLkr: number,
  discountPercent: number
): number {
  const base = Math.max(0, Number.isFinite(originalUnitPriceLkr) ? originalUnitPriceLkr : 0)
  const pct = Math.min(100, Math.max(0, discountPercent))
  return Math.round(base * (1 - pct / 100))
}

export type ExceptionMeasureUnit = 'kg' | 'g' | 'units' | 'L' | 'ml'

export const EXCEPTION_MEASURE_UNITS: ExceptionMeasureUnit[] = ['kg', 'g', 'units', 'L', 'ml']

export type ResolvedExceptionMeasure = {
  perUnitKg: number | null
  perUnitL: number | null
  perUnitLabel: string
  defaultUnit: ExceptionMeasureUnit
  defaultQty: number
  primaryDisplay: string
  secondaryDisplay: string
}

function roundMeasure(val: number): number {
  return Math.round(val * 100) / 100
}

export function resolveExceptionQuantityMeasure(
  productName: string,
  netWeight: string | undefined,
  stockQty: number
): ResolvedExceptionMeasure {
  const safeQty = Math.max(0, stockQty)
  const source = `${netWeight || ''} ${productName || ''}`
  const match = /(\d+(?:\.\d+)?)\s*(kg|g|l|ml)\b/i.exec(source)

  if (!match) {
    return {
      perUnitKg: null,
      perUnitL: null,
      perUnitLabel: '',
      defaultUnit: 'units',
      defaultQty: safeQty,
      primaryDisplay: `${safeQty} units`,
      secondaryDisplay: '',
    }
  }

  const rawNum = Number(match[1])
  const rawUnit = match[2].toLowerCase()
  if (!Number.isFinite(rawNum) || rawNum <= 0) {
    return {
      perUnitKg: null,
      perUnitL: null,
      perUnitLabel: '',
      defaultUnit: 'units',
      defaultQty: safeQty,
      primaryDisplay: `${safeQty} units`,
      secondaryDisplay: '',
    }
  }

  if (rawUnit === 'kg' || rawUnit === 'g') {
    const perUnitKg = rawUnit === 'kg' ? rawNum : rawNum / 1000
    const totalKg = roundMeasure(safeQty * perUnitKg)
    const totalG = roundMeasure(safeQty * perUnitKg * 1000)
    const defaultUnit: ExceptionMeasureUnit = totalKg >= 1 || rawUnit === 'kg' ? 'kg' : 'g'
    const defaultQty = defaultUnit === 'kg' ? totalKg : totalG
    const perUnitLabel = rawUnit === 'kg' ? `${rawNum} kg/unit` : `${rawNum} g/unit`
    return {
      perUnitKg,
      perUnitL: null,
      perUnitLabel,
      defaultUnit,
      defaultQty,
      primaryDisplay: `${defaultQty} ${defaultUnit}`,
      secondaryDisplay: `${safeQty} units (${perUnitLabel})`,
    }
  }

  const perUnitL = rawUnit === 'l' ? rawNum : rawNum / 1000
  const totalL = roundMeasure(safeQty * perUnitL)
  const totalMl = roundMeasure(safeQty * perUnitL * 1000)
  const defaultUnit: ExceptionMeasureUnit = totalL >= 1 || rawUnit === 'l' ? 'L' : 'ml'
  const defaultQty = defaultUnit === 'L' ? totalL : totalMl
  const perUnitLabel = rawUnit === 'l' ? `${rawNum} L/unit` : `${rawNum} ml/unit`
  return {
    perUnitKg: null,
    perUnitL,
    perUnitLabel,
    defaultUnit,
    defaultQty,
    primaryDisplay: `${defaultQty} ${defaultUnit}`,
    secondaryDisplay: `${safeQty} units (${perUnitLabel})`,
  }
}

export function convertMeasureAmount(
  amount: number,
  fromUnit: ExceptionMeasureUnit,
  toUnit: ExceptionMeasureUnit,
  perUnitKg: number | null,
  perUnitL: number | null
): number {
  if (!Number.isFinite(amount) || amount <= 0 || fromUnit === toUnit) return amount
  if (fromUnit === 'kg' && toUnit === 'g') return roundMeasure(amount * 1000)
  if (fromUnit === 'g' && toUnit === 'kg') return roundMeasure(amount / 1000)
  if (fromUnit === 'L' && toUnit === 'ml') return roundMeasure(amount * 1000)
  if (fromUnit === 'ml' && toUnit === 'L') return roundMeasure(amount / 1000)

  // Convert through stock units when per-unit ratio exists
  let units = amount
  if (fromUnit === 'kg' && perUnitKg) units = amount / perUnitKg
  else if (fromUnit === 'g' && perUnitKg) units = amount / 1000 / perUnitKg
  else if (fromUnit === 'L' && perUnitL) units = amount / perUnitL
  else if (fromUnit === 'ml' && perUnitL) units = amount / 1000 / perUnitL
  else if (fromUnit !== 'units') return amount

  if (toUnit === 'units') return Math.max(1, Math.round(units))
  if (toUnit === 'kg' && perUnitKg) return roundMeasure(units * perUnitKg)
  if (toUnit === 'g' && perUnitKg) return roundMeasure(units * perUnitKg * 1000)
  if (toUnit === 'L' && perUnitL) return roundMeasure(units * perUnitL)
  if (toUnit === 'ml' && perUnitL) return roundMeasure(units * perUnitL * 1000)
  return amount
}

/** Converts user-selected measure amount (kg/g/L/mL/units) into inventory deduction units and display label. */
export function resolveMeasureToStockAndLabel(
  enteredAmount: number,
  unit: ExceptionMeasureUnit,
  measure: ResolvedExceptionMeasure,
  maxAvailableUnits: number
): { stockUnitsToDeduct: number; measureLabel: string; error?: string } {
  if (!Number.isFinite(enteredAmount) || enteredAmount <= 0) {
    return { stockUnitsToDeduct: 0, measureLabel: '', error: 'Enter a valid quantity greater than zero.' }
  }

  let stockUnitsToDeduct: number
  if (unit === 'units') {
    if (!Number.isInteger(enteredAmount)) {
      return { stockUnitsToDeduct: 0, measureLabel: '', error: 'Enter a whole number when using "units".' }
    }
    stockUnitsToDeduct = enteredAmount
  } else if ((unit === 'kg' || unit === 'g') && measure.perUnitKg) {
    const kgAmount = unit === 'kg' ? enteredAmount : enteredAmount / 1000
    stockUnitsToDeduct = Math.max(1, Math.round(kgAmount / measure.perUnitKg))
  } else if ((unit === 'L' || unit === 'ml') && measure.perUnitL) {
    const lAmount = unit === 'L' ? enteredAmount : enteredAmount / 1000
    stockUnitsToDeduct = Math.max(1, Math.round(lAmount / measure.perUnitL))
  } else {
    stockUnitsToDeduct = Math.max(1, Math.round(enteredAmount))
  }

  if (maxAvailableUnits > 0 && stockUnitsToDeduct > maxAvailableUnits) {
    const maxHint =
      unit === 'units'
        ? `${maxAvailableUnits} units`
        : measure.perUnitKg && (unit === 'kg' || unit === 'g')
        ? `${unit === 'kg' ? roundMeasure(maxAvailableUnits * measure.perUnitKg) : roundMeasure(maxAvailableUnits * measure.perUnitKg * 1000)} ${unit} (${maxAvailableUnits} units)`
        : `${maxAvailableUnits} units`
    return {
      stockUnitsToDeduct,
      measureLabel: '',
      error: `Quantity exceeds available stock (max ${maxHint}).`,
    }
  }

  const formattedEntered = roundMeasure(enteredAmount)
  let measureLabel: string
  if (unit === 'units') {
    if (measure.perUnitKg) {
      const kgTotal = roundMeasure(stockUnitsToDeduct * measure.perUnitKg)
      measureLabel = `${stockUnitsToDeduct} units (${kgTotal} kg)`
    } else if (measure.perUnitL) {
      const lTotal = roundMeasure(stockUnitsToDeduct * measure.perUnitL)
      measureLabel = `${stockUnitsToDeduct} units (${lTotal} L)`
    } else {
      measureLabel = `${stockUnitsToDeduct} units`
    }
  } else if ((unit === 'kg' || unit === 'g') && measure.perUnitKg) {
    measureLabel = `${formattedEntered} ${unit} (${stockUnitsToDeduct} units)`
  } else if ((unit === 'L' || unit === 'ml') && measure.perUnitL) {
    measureLabel = `${formattedEntered} ${unit} (${stockUnitsToDeduct} units)`
  } else {
    measureLabel = `${formattedEntered} ${unit} (${stockUnitsToDeduct} units)`
  }

  return { stockUnitsToDeduct, measureLabel }
}

export type RegisterDispositionRef = {
  exceptionId?: string
  sku: string
  expiryDate?: string
  createdAtUtc?: string
}

export type RegisterManualExceptionInput = {
  id: string
  sku: string
  type: string
  reason?: string
  notes: string
  status: string
  reportedDate: string
  actionRequired?: string
  createdAtUtc?: string
}

/**
 * Resolves the unified Exception Register rows (auto near-expiry / overdue items merged with
 * eligible manual near-expiry & approved-expired records, excluding handled dispositions).
 * Shared cleanly between ExceptionsPage and Home Priorities summary counts.
 */
export function buildExceptionRegisterRows<TManual extends RegisterManualExceptionInput>(
  products: Array<{
    sku: string
    name: string
    zone: string
    rack: string
    bin: string
    stock: number
    expiry: string
    barcode?: string
    status?: string
    addedAt?: string
  }>,
  exceptions: TManual[],
  rules: NearExpiryRuleConfig,
  dispositionRefs: RegisterDispositionRef[],
  referenceDate: Date = new Date()
): Array<AutoExpiryAlertRecord | (TManual & { isAutoExpiry: false })> {
  const autoExpiryAlerts = buildAutoExpiryAlerts(products, rules, referenceDate)
  const productBySku = new Map(products.map((p) => [p.sku.toUpperCase(), p]))

  const isSuppressed = (row: AutoExpiryAlertRecord | (TManual & { isAutoExpiry: false })) => {
    const skuUpper = row.sku.toUpperCase()
    const prod = productBySku.get(skuUpper)
    const rowExpiry =
      'isAutoExpiry' in row && row.isAutoExpiry === true
        ? row.expiryDate
        : prod?.expiry || row.reportedDate || ''
    const prodUpdatedMs = prod?.addedAt ? Date.parse(prod.addedAt) : NaN
    const excCreatedMs =
      !('isAutoExpiry' in row && row.isAutoExpiry === true) && row.createdAtUtc
        ? Date.parse(row.createdAtUtc)
        : NaN

    return dispositionRefs.some((ref) => {
      const sameId = Boolean(ref.exceptionId) && ref.exceptionId === row.id
      const sameBatch =
        ref.sku.toUpperCase() === skuUpper &&
        (!ref.expiryDate || ref.expiryDate === '—' || !rowExpiry || ref.expiryDate === rowExpiry)
      if (!sameId && !sameBatch) return false

      if (!sameId && ref.createdAtUtc && Number.isFinite(excCreatedMs)) {
        const dispMs = Date.parse(ref.createdAtUtc)
        if (Number.isFinite(dispMs) && excCreatedMs > dispMs) return false
      }

      if (ref.createdAtUtc && Number.isFinite(prodUpdatedMs) && (prod?.stock ?? 0) > 0) {
        const dispMs = Date.parse(ref.createdAtUtc)
        if (Number.isFinite(dispMs) && prodUpdatedMs > dispMs) return false
      }
      return true
    })
  }

  const visibleAutoExpiryAlerts = autoExpiryAlerts.filter((a) => !isSuppressed(a))
  const visibleAutoSkus = new Set(visibleAutoExpiryAlerts.map((a) => a.sku.toUpperCase()))

  const eligibleManualExceptions = exceptions
    .filter((e) => {
      const isNearExpiryExc = e.type === 'Near Expiry' || e.type === 'Expiry within 48h'
      const isExpiredExc =
        !isNearExpiryExc && /expir|overdue|shelf.?life/i.test(`${e.type} ${e.reason || ''} ${e.notes}`)
      if (!isNearExpiryExc && !isExpiredExc) return false
      if (isExpiredExc) {
        if (e.status !== 'Approved') return false
        if ((e.actionRequired || '').includes('Direct write-off completed')) return false
      } else {
        if (e.status !== 'Open' && e.status !== 'Investigating' && e.status !== 'Approved') return false
      }
      if (visibleAutoSkus.has(e.sku.toUpperCase())) return false
      return true
    })
    .map((e) => ({ ...e, isAutoExpiry: false as const }))
    .filter((e) => !isSuppressed(e))

  return [...eligibleManualExceptions, ...visibleAutoExpiryAlerts]
}

