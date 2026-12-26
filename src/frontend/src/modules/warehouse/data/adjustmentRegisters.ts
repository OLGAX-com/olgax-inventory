import type {
  ProductExpiryRuleApi,
} from '../../../services/api/warehouseService'
import {
  buildAutoExpiryAlerts,
  formatWarehouseLocalDateTime,
  loadNearExpiryRules,
  parseIsoDateOnly,
} from './expiryRulesAndSpecs'
import { parseStructuredExceptionMeta } from '../../warehouse-staff/data/exceptionCatalog'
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
  department?: string
  reason?: string
  additionalNotes?: string
  qty: number
  unit: string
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
  department?: string
  reason?: string
  additionalNotes?: string
  qty: number
  unit: string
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

const SUPPLIER_HINT_RE = /(by supplier|supplier arrival|supplier|inbound|transit|delivery|receiving|arrival|purchasing)/i
const DAMAGE_HINT_RE = /(damag|tear|spoil|spillage|crush|broken|temperature break|puncture|rotten|overripe|pest|fungal|contaminat|discoloration|swollen|moisture|defrost|freezer|overbak|stale|unsold|bottle|can damage|seal|manufacturing|missing parts|rust)/i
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

/**
 * Builds the unified Damaged Products register from open exception reports and legacy damaged stock adjustments.
 */
export function buildDamagedProductsRegister(params: {
  exceptions: WarehouseException[]
  adjustments: StockAdjustment[]
  products: WarehouseProduct[]
  dispositionExceptionIds?: Set<string>
}): DamagedProductRow[] {
  const { exceptions, adjustments, products, dispositionExceptionIds } = params
  const productMap = new Map(products.map((p) => [p.sku.toUpperCase(), p]))
  const rows: DamagedProductRow[] = []

  for (const ex of exceptions) {
    if (ex.status === 'Resolved' || ex.status === 'Rejected' || dispositionExceptionIds?.has(ex.id)) continue
    const parsedMeta = parseStructuredExceptionMeta(ex.notes)
    const cleanNotes = parsedMeta.cleanNotes
    const resolvedReason = ex.reason || parsedMeta.reason
    const resolvedUnit = ex.unit || parsedMeta.unit || 'units'
    const resolvedDept = ex.department || parsedMeta.department
    const combinedText = `${ex.type} ${resolvedReason || ''} ${cleanNotes} ${ex.actionRequired}`
    if (!DAMAGE_HINT_RE.test(combinedText) || EXPIRY_HINT_RE.test(ex.type)) continue
    const prod = productMap.get(ex.sku.toUpperCase())
    const category: DamageSourceCategory = isSupplierOriginated(ex.source, combinedText)
      ? 'Damaged by Supplier'
      : 'Damaged Inside Warehouse'
    const detailSummary = [resolvedReason, cleanNotes].filter(Boolean).join(' — ') || ex.type

    rows.push({
      id: ex.id,
      sku: ex.sku,
      product: ex.product,
      location: ex.zone || (prod ? `${prod.zone} · ${prod.bin}` : 'Central Warehouse'),
      department: resolvedDept,
      reason: resolvedReason,
      additionalNotes: cleanNotes || undefined,
      qty: Math.max(0, ex.qty),
      unit: resolvedUnit,
      category,
      supplier: ex.supplier || prod?.manufacturer || 'Central Supplier',
      reportedBy: ex.reportedByName || ex.reportedBy || 'Warehouse Staff',
      reportedDate: formatWarehouseLocalDateTime(ex.createdAtUtc || ex.reportedDate),
      details: detailSummary,
      status: ex.status,
      sourceKind: 'Exception',
    })
  }

  for (const adj of adjustments) {
    if (
      adj.status === 'Rejected' ||
      dispositionExceptionIds?.has(adj.id) ||
      /\b(Sent to Branches|Disposed|Sent to Purchasing Manager|Allocated to Charity)\b/i.test(adj.reason)
    ) {
      continue
    }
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
      department: prod?.category,
      reason: adj.reason,
      additionalNotes: `${adj.reason} (Recorded ${adj.recordedQty} → Counted ${adj.countedQty})`,
      qty: Math.max(0, affectedQty),
      unit: 'units',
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

/**
 * Builds the Expired Products register combining live expiry monitor items and stored expired exception reports.
 */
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
  const reviewedMonitorBatchKeys = new Set<string>()

  for (const ex of exceptions) {
    const parsedMeta = parseStructuredExceptionMeta(ex.notes)
    const cleanNotes = parsedMeta.cleanNotes
    const resolvedReason = ex.reason || parsedMeta.reason
    const resolvedUnit = ex.unit || parsedMeta.unit || 'units'
    const resolvedDept = ex.department || parsedMeta.department
    const combinedText = `${ex.type} ${resolvedReason || ''} ${cleanNotes}`
    const isExp = EXPIRY_HINT_RE.test(combinedText)
    if (!isExp) continue
    const prod = productMap.get(ex.sku.toUpperCase())
    const expDate = ex.expiryDate && ex.expiryDate !== 'N/A' ? ex.expiryDate : prod?.expiry || 'N/A'
    const isReviewed = ex.status === 'Approved' || ex.status === 'Rejected' || ex.status === 'Resolved'
    if (isReviewed) {
      reviewedMonitorBatchKeys.add(`${ex.sku.toUpperCase()}::${expDate}`)
      continue
    }
    const category: ExpirySourceCategory = isSupplierOriginated(ex.source, combinedText)
      ? 'Expired by Supplier'
      : 'Expired Inside Warehouse'
    if (category === 'Expired Inside Warehouse') {
      warehouseExpiredSkus.add(ex.sku.toUpperCase())
    }
    const detailSummary = [resolvedReason, cleanNotes].filter(Boolean).join(' — ') || ex.type

    rows.push({
      id: ex.id,
      sku: ex.sku,
      product: ex.product,
      location: ex.zone || (prod ? `${prod.zone} · ${prod.bin}` : 'Central Warehouse'),
      department: resolvedDept,
      reason: resolvedReason || 'Expired Stock',
      additionalNotes: cleanNotes || undefined,
      qty: Math.max(0, ex.qty),
      unit: resolvedUnit,
      category,
      expiryDate: expDate,
      overdueLabel: computeOverdueLabel(expDate, referenceDate),
      supplier: ex.supplier || prod?.manufacturer || 'Central Supplier',
      reportedBy: ex.reportedByName || ex.reportedBy || 'Warehouse Staff',
      reportedDate: formatWarehouseLocalDateTime(ex.createdAtUtc || ex.reportedDate),
      details: detailSummary,
      status: ex.status,
      sourceKind: 'Exception',
    })
  }

  for (const adj of adjustments) {
    if (!EXPIRY_HINT_RE.test(adj.reason)) continue
    if (adj.status === 'Approved' || adj.status === 'Rejected') continue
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
      department: prod?.category,
      reason: adj.reason,
      additionalNotes: `${adj.reason} (Recorded ${adj.recordedQty} → Counted ${adj.countedQty})`,
      qty: Math.max(0, affectedQty),
      unit: 'units',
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
    if (reviewedMonitorBatchKeys.has(`${alert.sku.toUpperCase()}::${alert.expiryDate}`)) continue
    if (reviewedMonitorBatchKeys.has(`${alert.sku.toUpperCase()}::N/A`)) continue
    const prod = productMap.get(alert.sku.toUpperCase())
    const overdueDays = `${Math.abs(alert.daysRemaining)}d overdue`

    rows.push({
      id: alert.id,
      sku: alert.sku,
      product: alert.product,
      location: `${alert.zone} · ${alert.bin}`,
      department: prod?.category,
      reason: 'Passed Expiry Date (Warehouse Inventory Monitor)',
      additionalNotes: `Stock passed expiry date (${alert.expiryDate}) inside warehouse storage (${overdueDays}).`,
      qty: Math.max(0, alert.qty),
      unit: 'units',
      category: 'Expired Inside Warehouse',
      expiryDate: alert.expiryDate,
      overdueLabel: overdueDays,
      supplier: prod?.manufacturer || 'Central Warehouse Stock',
      reportedBy: 'Expiry Monitor',
      reportedDate: formatWarehouseLocalDateTime(alert.alertStartDate !== 'N/A' ? alert.alertStartDate : alert.expiryDate),
      details: `Stock passed expiry date (${alert.expiryDate}) inside warehouse storage.`,
      status: 'Already Expired',
      sourceKind: 'Inventory Monitor',
    })
  }

  return rows
}
