import type { WarehouseProduct } from '../types/warehouseStaffTypes'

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
        zoneCode:
          typeof data.zoneCode === 'string' ? data.zoneCode.trim().toUpperCase() : undefined,
        stockQty:
          typeof data.stockQty === 'number' && Number.isInteger(data.stockQty) && data.stockQty >= 0
            ? data.stockQty
            : undefined,
        batchNumber: typeof data.batchNumber === 'string' ? data.batchNumber.trim() : undefined,
        expiryDate: typeof data.expiryDate === 'string' ? data.expiryDate.trim() : undefined,
        unitPriceLkr:
          typeof data.unitPriceLkr === 'number' &&
          Number.isFinite(data.unitPriceLkr) &&
          data.unitPriceLkr >= 0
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
  const matches = products.filter(
    (item) => item.sku.toLowerCase() === value.toLowerCase() || item.barcode === value,
  )
  return matches.length === 1 ? matches[0] : undefined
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
