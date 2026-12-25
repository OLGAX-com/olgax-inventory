import type {
  ProductExpiryRuleApi,
} from '../../../services/api/warehouseService'
import {
  buildAutoExpiryAlerts,
  formatWarehouseLocalDateTime,
  loadNearExpiryRules,
  parseIsoDateOnly,
} from './expiryRulesAndSpecs'
import type {
  StockAdjustment,
  WarehouseException,
  WarehouseProduct,
} from './warehouseStore'

export type DamageSourceCategory = 'Damaged by Supplier' | 'Damaged Inside Warehouse'
export type ExpirySourceCategory = 'Expired by Supplier' | 'Expired Inside Warehouse'

export type DamagedProductRow = {
  id: string
  sku: string
  product: string
  location: string
  qty: number
  category: DamageSourceCategory
  supplier: string
  reportedBy: string
  reportedDate: string
  details: string
  status: string
  sourceKind: 'Exception' | 'Adjustment'
}

export type ExpiredProductRow = {
  id: string
  sku: string
  product: string
  location: string
  qty: number
  category: ExpirySourceCategory
  expiryDate: string
  overdueLabel: string
  supplier: string
  reportedBy: string
  reportedDate: string
  details: string
  status: string
  sourceKind: 'Exception' | 'Adjustment' | 'Inventory Monitor'
}

const SUPPLIER_HINT_RE = /(supplier|inbound|transit|delivery|receiving|arrival|purchasing)/i
const DAMAGE_HINT_RE = /(damag|tear|spoil|spillage|crush|broken|temperature break|puncture)/i
const EXPIRY_HINT_RE = /(expir|overdue|shelf.?life)/i

function isSupplierOriginated(source?: string, text?: string): boolean {
  if (source && source.toLowerCase().includes('supplier')) return true
  return Boolean(text && SUPPLIER_HINT_RE.test(text))
}

function computeOverdueLabel(expiryDate?: string, referenceDate: Date = new Date()): string {
  if (!expiryDate || expiryDate === 'N/A') return 'Expiry flagged'
  const parsed = parseIsoDateOnly(expiryDate)
  if (!parsed) return expiryDate
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  const diffDays = Math.round((parsed.getTime() - today.getTime()) / 86_400_000)
  if (diffDays < 0) return `${Math.abs(diffDays)}d overdue`
  if (diffDays === 0) return 'Expires today'
  return `Due in ${diffDays}d`
}

export function buildDamagedProductsRegister(params: {
  exceptions: WarehouseException[]
  adjustments: StockAdjustment[]
  products: WarehouseProduct[]
}): DamagedProductRow[] {
  const { exceptions, adjustments, products } = params
  const productMap = new Map(products.map((p) => [p.sku.toUpperCase(), p]))
  const rows: DamagedProductRow[] = []

  for (const ex of exceptions) {
    const combinedText = `${ex.type} ${ex.notes} ${ex.actionRequired}`
    if (!DAMAGE_HINT_RE.test(combinedText) || EXPIRY_HINT_RE.test(ex.type)) continue
    const prod = productMap.get(ex.sku.toUpperCase())
    const category: DamageSourceCategory = isSupplierOriginated(ex.source, combinedText)
      ? 'Damaged by Supplier'
      : 'Damaged Inside Warehouse'

    rows.push({
      id: ex.id,
      sku: ex.sku,
      product: ex.product,
      location: ex.zone || (prod ? `${prod.zone} · ${prod.bin}` : 'Central Warehouse'),
      qty: Math.max(0, ex.qty),
      category,
      supplier: ex.supplier || prod?.manufacturer || 'Central Supplier',
      reportedBy: ex.reportedBy || 'Warehouse Staff',
      reportedDate: ex.reportedDate,
      details: ex.notes ? `${ex.type} — ${ex.notes}` : ex.type,
      status: ex.status,
      sourceKind: 'Exception',
    })
  }

  for (const adj of adjustments) {
    if (!DAMAGE_HINT_RE.test(adj.reason)) continue
    const prod = productMap.get(adj.sku.toUpperCase())
    const affectedQty = Math.abs(adj.variance) > 0 ? Math.abs(adj.variance) : adj.recordedQty
    const category: DamageSourceCategory = isSupplierOriginated(undefined, `${adj.reason} ${adj.location}`)
      ? 'Damaged by Supplier'
      : 'Damaged Inside Warehouse'

    rows.push({
      id: adj.id,
      sku: adj.sku,
      product: adj.product,
      location: adj.location || (prod ? `${prod.zone} · ${prod.bin}` : 'Central Warehouse'),
      qty: Math.max(0, affectedQty),
      category,
      supplier: prod?.manufacturer || 'Central Supplier',
      reportedBy: adj.reportedByName || adj.reportedBy,
      reportedDate: formatWarehouseLocalDateTime(adj.createdAtUtc || adj.date),
      details: `${adj.reason} (Recorded ${adj.recordedQty} → Counted ${adj.countedQty})`,
      status: adj.status,
      sourceKind: 'Adjustment',
    })
  }

  return rows
}

export function buildExpiredProductsRegister(params: {
  exceptions: WarehouseException[]
  adjustments: StockAdjustment[]
  products: WarehouseProduct[]
  expiryRules?: ProductExpiryRuleApi[]
  referenceDate?: Date
}): ExpiredProductRow[] {
  const { exceptions, adjustments, products, expiryRules, referenceDate = new Date() } = params
  const productMap = new Map(products.map((p) => [p.sku.toUpperCase(), p]))
  const rows: ExpiredProductRow[] = []
  const warehouseExpiredSkus = new Set<string>()

  for (const ex of exceptions) {
    const combinedText = `${ex.type} ${ex.notes}`
    const isExp = EXPIRY_HINT_RE.test(combinedText)
    if (!isExp) continue
    const prod = productMap.get(ex.sku.toUpperCase())
    const category: ExpirySourceCategory = isSupplierOriginated(ex.source, combinedText)
      ? 'Expired by Supplier'
      : 'Expired Inside Warehouse'
    if (category === 'Expired Inside Warehouse') {
      warehouseExpiredSkus.add(ex.sku.toUpperCase())
    }
    const expDate = ex.expiryDate && ex.expiryDate !== 'N/A' ? ex.expiryDate : prod?.expiry || 'N/A'

    rows.push({
      id: ex.id,
      sku: ex.sku,
      product: ex.product,
      location: ex.zone || (prod ? `${prod.zone} · ${prod.bin}` : 'Central Warehouse'),
      qty: Math.max(0, ex.qty),
      category,
      expiryDate: expDate,
      overdueLabel: computeOverdueLabel(expDate, referenceDate),
      supplier: ex.supplier || prod?.manufacturer || 'Central Supplier',
      reportedBy: ex.reportedBy || 'Warehouse Staff',
      reportedDate: ex.reportedDate,
      details: ex.notes ? `${ex.type} — ${ex.notes}` : ex.type,
      status: ex.status,
      sourceKind: 'Exception',
    })
  }

  for (const adj of adjustments) {
    if (!EXPIRY_HINT_RE.test(adj.reason)) continue
    const prod = productMap.get(adj.sku.toUpperCase())
    const affectedQty = Math.abs(adj.variance) > 0 ? Math.abs(adj.variance) : adj.recordedQty
    const category: ExpirySourceCategory = isSupplierOriginated(undefined, `${adj.reason} ${adj.location}`)
      ? 'Expired by Supplier'
      : 'Expired Inside Warehouse'
    if (category === 'Expired Inside Warehouse') {
      warehouseExpiredSkus.add(adj.sku.toUpperCase())
    }
    const expDate = prod?.expiry || 'N/A'

    rows.push({
      id: adj.id,
      sku: adj.sku,
      product: adj.product,
      location: adj.location || (prod ? `${prod.zone} · ${prod.bin}` : 'Central Warehouse'),
      qty: Math.max(0, affectedQty),
      category,
      expiryDate: expDate,
      overdueLabel: computeOverdueLabel(expDate, referenceDate),
      supplier: prod?.manufacturer || 'Central Supplier',
      reportedBy: adj.reportedByName || adj.reportedBy,
      reportedDate: formatWarehouseLocalDateTime(adj.createdAtUtc || adj.date),
      details: `${adj.reason} (Recorded ${adj.recordedQty} → Counted ${adj.countedQty})`,
      status: adj.status,
      sourceKind: 'Adjustment',
    })
  }

  const baseRules = loadNearExpiryRules()
  const mergedProductDays = { ...baseRules.productDays }
  for (const r of expiryRules ?? []) {
    mergedProductDays[r.sku] = r.thresholdDays
  }
  const ruleConfig = { ...baseRules, productDays: mergedProductDays }
  const autoAlerts = buildAutoExpiryAlerts(products, ruleConfig, referenceDate)
  for (const alert of autoAlerts) {
    if (alert.type !== 'Already Expired') continue
    if (warehouseExpiredSkus.has(alert.sku.toUpperCase())) continue
    const prod = productMap.get(alert.sku.toUpperCase())
    const overdueDays = `${Math.abs(alert.daysRemaining)}d overdue`

    rows.push({
      id: alert.id,
      sku: alert.sku,
      product: alert.product,
      location: `${alert.zone} · ${alert.bin}`,
      qty: Math.max(0, alert.qty),
      category: 'Expired Inside Warehouse',
      expiryDate: alert.expiryDate,
      overdueLabel: overdueDays,
      supplier: prod?.manufacturer || 'Central Warehouse Stock',
      reportedBy: 'Expiry Monitor',
      reportedDate: alert.alertStartDate !== 'N/A' ? alert.alertStartDate : alert.expiryDate,
      details: `Stock passed expiry date (${alert.expiryDate}) inside warehouse storage.`,
      status: 'Already Expired',
      sourceKind: 'Inventory Monitor',
    })
  }

  return rows
}
