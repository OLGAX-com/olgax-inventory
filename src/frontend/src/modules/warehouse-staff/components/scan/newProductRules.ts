import type { CreateScannedStockItemInput } from '../../../../services/api/warehouseApiTypes'
import {
  isWholeNumber,
  parseScannedPayload,
  suggestSkuFromBarcode,
} from '../../data/stockLookup.ts'

const defaultReorderLevel = '25'

export type ZoneOption = { code: string; name: string; category: string }

/** The form keeps numbers as text, because an input can be empty while the user types. */
export type NewProductDraft = {
  barcode: string
  sku: string
  name: string
  category: string
  supplier: string
  zoneCode: string
  locationCode: string
  stockQty: string
  reorderLevel: string
  batchNumber: string
  expiryDate: string
  unitPrice: string
}

/** Fills the form from the scanned code. A QR code may contain the product details as JSON. */
export function draftFromScan(
  scannedText: string,
  zones: ZoneOption[],
  lastZoneCode: string,
): NewProductDraft {
  const scanned = parseScannedPayload(scannedText)
  const zone =
    zones.find((item) => item.code === scanned.zoneCode) ??
    zones.find((item) => item.code === lastZoneCode) ??
    zones[0]
  return {
    barcode: scanned.barcode,
    sku: scanned.sku ?? suggestSkuFromBarcode(scanned.barcode),
    name: scanned.name ?? '',
    category: scanned.category ?? zone?.category ?? '',
    supplier: scanned.supplier ?? '',
    zoneCode: zone?.code ?? lastZoneCode,
    locationCode: '',
    stockQty: String(scanned.stockQty ?? 1),
    reorderLevel: defaultReorderLevel,
    batchNumber: scanned.batchNumber ?? '',
    expiryDate: scanned.expiryDate ?? '',
    unitPrice: String(scanned.unitPriceLkr ?? 0),
  }
}

export function newProductError(draft: NewProductDraft): string {
  if (!draft.sku.trim() || !draft.barcode.trim() || !draft.name.trim())
    return 'SKU, barcode, and product name are required.'
  if (!isWholeNumber(draft.stockQty))
    return 'Initial stock quantity must be zero or a positive whole number.'
  if (!isWholeNumber(draft.reorderLevel))
    return 'Reorder level must be zero or a positive whole number.'
  const unitPrice = Number(draft.unitPrice)
  if (!Number.isFinite(unitPrice) || unitPrice < 0) return 'Unit price must be zero or greater.'
  return ''
}

export function toScannedStockItem(draft: NewProductDraft): CreateScannedStockItemInput {
  return {
    sku: draft.sku.trim().toUpperCase(),
    barcode: draft.barcode.trim(),
    name: draft.name.trim(),
    category: draft.category.trim() || undefined,
    supplier: draft.supplier.trim() || undefined,
    zoneCode: draft.zoneCode,
    locationCode: draft.locationCode || undefined,
    stockQty: Number(draft.stockQty),
    reorderLevel: Number(draft.reorderLevel),
    batchNumber: draft.batchNumber.trim() || undefined,
    expiryDate: draft.expiryDate.trim() || undefined,
    unitPriceLkr: Number(draft.unitPrice || '0'),
  }
}
