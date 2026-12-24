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

export function loadDemoScannedInventorySync(): DemoScannedProductSyncRecord[] {
  const current = readStorageJson<Record<string, DemoScannedProductSyncRecord>>(
    DEMO_INVENTORY_SYNC_KEY,
    {}
  )
  return Object.values(current)
}

export function parseUnitPriceNumber(priceFormattedOrRaw?: string | number): number {
  if (typeof priceFormattedOrRaw === 'number' && Number.isFinite(priceFormattedOrRaw)) {
    return priceFormattedOrRaw
  }
  const cleaned = String(priceFormattedOrRaw || '').replace(/[^0-9.]/g, '')
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : 0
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
  originalUnitPriceLkr: number
  discountPercent: QuickDealDiscount
  discountedUnitPriceLkr: number
  targetBranch: string
  reason: string
  expiryDate: string
  createdAt: string
  status: 'Sent to Branches'
}

export type PurchasingReturnRecord = {
  id: string
  exceptionId: string
  sku: string
  productName: string
  qty: number
  purchasingManager: string
  reason: string
  notes: string
  expiryDate: string
  createdAt: string
  status: 'Sent to Purchasing Manager'
}

export type CharityAllocationRecord = {
  id: string
  exceptionId: string
  sku: string
  productName: string
  qty: number
  organization: string
  notes: string
  expiryDate: string
  createdAt: string
  status: 'Allocated to Charity'
}

export type ExceptionDispositionsStore = {
  quickDeals: QuickDealRecord[]
  returns: PurchasingReturnRecord[]
  charities: CharityAllocationRecord[]
}

const DISPOSITIONS_KEY = 'olgax_warehouse_exception_dispositions_v1'

const EMPTY_DISPOSITIONS: ExceptionDispositionsStore = {
  quickDeals: [],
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

