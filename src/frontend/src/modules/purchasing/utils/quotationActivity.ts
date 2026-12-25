import type { PurchasingQuotation, PurchaseOrder, PurchasingData } from '../types/domain'

export type QuotationActivityFilters = {
  month: string
  supplierId: string
  search: string
  periodStart?: string
}

export function filterQuotationActivity(
  quotations: PurchasingQuotation[],
  filters: QuotationActivityFilters,
): PurchasingQuotation[] {
  const search = filters.search.trim().toLocaleLowerCase()
  return quotations
    .filter((quotation) => {
      const activityDate = quotation.createdAtUtc.slice(0, 10)
      const searchable = [
        quotation.reference,
        quotation.externalQuotationReference ?? '',
        quotation.supplierExternalId,
        quotation.supplierNameSnapshot,
        quotation.currencyCode,
        quotation.notes ?? '',
        ...quotation.lines.flatMap((line) => [
          line.productExternalId,
          line.productCodeSnapshot,
          line.productNameSnapshot,
          line.unitSnapshot,
        ]),
      ]
      return (
        (!filters.month || activityDate.startsWith(filters.month)) &&
        (!filters.periodStart || activityDate >= filters.periodStart) &&
        (!filters.supplierId || quotation.supplierExternalId === filters.supplierId) &&
        (!search || searchable.some((value) => value.toLocaleLowerCase().includes(search)))
      )
    })
    .sort((left, right) => Date.parse(right.createdAtUtc) - Date.parse(left.createdAtUtc))
}
export function getQuotationActivityReport(quotations: PurchasingQuotation[]) {
  const products = new Set(
    quotations.flatMap((quotation) => quotation.lines.map((line) => line.productExternalId)),
  )
  return {
    quotations,
    quotationCount: quotations.length,
    productCount: products.size,
    lineCount: quotations.reduce((sum, quotation) => sum + quotation.lines.length, 0),
    quantity: sumDecimalStrings(
      quotations.flatMap((quotation) => quotation.lines.map((line) => line.quotedQuantity)),
    ),
  }
}

export type ComparableQuotationGroup = {
  productExternalId: string
  productNameSnapshot: string
  productCodeSnapshot: string
  unitSnapshot: string
  currencyCode: string
  offers: { quotation: PurchasingQuotation; line: PurchasingQuotation['lines'][number] }[]
}

export function getCompatibleQuotationGroups(
  quotations: PurchasingQuotation[],
): ComparableQuotationGroup[] {
  const groups = new Map<string, ComparableQuotationGroup>()
  for (const quotation of quotations)
    for (const line of quotation.lines) {
      const unit = line.unitSnapshot.trim().toLocaleLowerCase()
      const currency = quotation.currencyCode.trim().toLocaleUpperCase()
      const key = `${line.productExternalId}\u0000${unit}\u0000${currency}`
      const group = groups.get(key) ?? {
        productExternalId: line.productExternalId,
        productNameSnapshot: line.productNameSnapshot,
        productCodeSnapshot: line.productCodeSnapshot,
        unitSnapshot: line.unitSnapshot,
        currencyCode: currency,
        offers: [],
      }
      group.offers.push({ quotation, line })
      groups.set(key, group)
    }
  return [...groups.values()]
    .filter((group) => new Set(group.offers.map((offer) => offer.quotation.id)).size > 1)
    .sort(
      (left, right) =>
        left.productNameSnapshot.localeCompare(right.productNameSnapshot) ||
        left.unitSnapshot.localeCompare(right.unitSnapshot) ||
        left.currencyCode.localeCompare(right.currencyCode),
    )
}

export function quotationSupplierOptions(quotations: PurchasingQuotation[], data: PurchasingData) {
  const suppliers = new Map(data.suppliers.map((supplier) => [supplier.id, supplier.name]))
  for (const quotation of quotations)
    suppliers.set(quotation.supplierExternalId, quotation.supplierNameSnapshot)
  return [...suppliers].sort((left, right) => left[1].localeCompare(right[1]))
}

/** Months (yyyy-mm) with a saved draft or quotation, newest first. */
export function activityMonths(data: PurchasingData, quotations: PurchasingQuotation[]): string[] {
  const dates = [
    ...data.orders.filter((order) => order.status === 'Draft').map((order) => order.createdOn),
    ...quotations.map((quotation) => quotation.createdAtUtc),
  ]
  return monthChoices(dates)
}

/** Each month (yyyy-mm) of the given dates once, newest first. */
export const monthChoices = (dates: string[]) =>
  [...new Set(dates.map((date) => date.slice(0, 7)))].sort().reverse()

export type SupplierQuotations = { id: string; name: string; quotations: PurchasingQuotation[] }

export function groupQuotationsBySupplier(quotations: PurchasingQuotation[]): SupplierQuotations[] {
  const groups = new Map<string, SupplierQuotations>()
  for (const quotation of quotations) {
    const id = quotation.supplierExternalId
    const group = groups.get(id) ?? { id, name: quotation.supplierNameSnapshot, quotations: [] }
    group.quotations.push(quotation)
    groups.set(id, group)
  }
  return [...groups.values()]
}

export function purchasingActivityCsvRows(
  orders: PurchaseOrder[],
  data: PurchasingData,
  quotations: PurchasingQuotation[],
): (string | number | null)[][] {
  const quotationSummary = getQuotationActivityReport(quotations)
  const compatible = new Map<string, string>()
  for (const group of getCompatibleQuotationGroups(quotations)) {
    const key = `${group.productExternalId}\u0000${group.unitSnapshot.trim().toLocaleLowerCase()}\u0000${group.currencyCode}`
    compatible.set(
      key,
      `Compatible group: ${group.productCodeSnapshot} / ${group.unitSnapshot} / ${group.currencyCode}`,
    )
  }
  return [
    [
      'AUREVIX REAL - authenticated Purchasing activity; quantities and quoted unit prices only; no spend or savings calculated',
    ],
    ['Draft activity'],
    [
      'PO reference',
      'Supplier',
      'Warehouse',
      'Created UTC',
      'Lines',
      'Requested quantity',
      'Status',
    ],
    ...orders.map((order) => [
      order.reference,
      data.suppliers.find((supplier) => supplier.id === order.supplierId)?.name ??
        'Saved supplier snapshot',
      order.warehouse,
      order.createdAtUtc ?? order.createdOn,
      order.lines.length,
      order.lines.reduce((sum, line) => sum + line.quantity, 0),
      order.status,
    ]),
    ['Quotation report summary'],
    [
      'Saved quotation count',
      'Distinct product references',
      'Quoted line count',
      'Quoted quantity total',
    ],
    [
      quotationSummary.quotationCount,
      quotationSummary.productCount,
      quotationSummary.lineCount,
      quotationSummary.quantity,
    ],
    ['Quotation activity'],
    [
      'Quotation reference',
      'External reference',
      'Supplier snapshot',
      'Supplier ID',
      'Saved UTC',
      'Quotation date',
      'Revision',
      'Currency',
      'Product',
      'Product code',
      'Unit',
      'Line count',
      'Quoted quantity',
      'Quoted unit price',
      'Available quantity',
      'Validity from',
      'Validity until',
      'Compatibility group',
    ],
    ...quotations.flatMap((quotation) =>
      quotation.lines.map((line) => {
        const key = `${line.productExternalId}\u0000${line.unitSnapshot.trim().toLocaleLowerCase()}\u0000${quotation.currencyCode.trim().toLocaleUpperCase()}`
        return [
          quotation.reference,
          quotation.externalQuotationReference,
          quotation.supplierNameSnapshot,
          quotation.supplierExternalId,
          quotation.createdAtUtc,
          quotation.quotationDate,
          quotation.revision,
          quotation.currencyCode,
          line.productNameSnapshot,
          line.productCodeSnapshot,
          line.unitSnapshot,
          quotation.lines.length,
          line.quotedQuantity,
          line.unitPrice,
          line.availableQuantity,
          quotation.validFrom,
          quotation.validUntil,
          compatible.get(key) ?? 'Not compared: no compatible quotation pair',
        ]
      }),
    ),
  ]
}

export function sumDecimalStrings(values: string[]): string {
  let coefficient = 0n
  let scale = 0
  for (const value of values) {
    const parts = parseDecimal(value)
    if (!parts) continue
    if (parts.scale > scale) {
      coefficient *= 10n ** BigInt(parts.scale - scale)
      scale = parts.scale
    }
    coefficient += parts.coefficient * 10n ** BigInt(scale - parts.scale)
  }
  const negative = coefficient < 0n
  const digits = (negative ? -coefficient : coefficient).toString().padStart(scale + 1, '0')
  if (scale === 0) return `${negative ? '-' : ''}${digits}`
  const integer = digits.slice(0, -scale) || '0'
  const fraction = digits.slice(-scale).replace(/0+$/, '')
  return `${negative ? '-' : ''}${integer}${fraction ? `.${fraction}` : ''}`
}

function parseDecimal(value: string): { coefficient: bigint; scale: number } | null {
  if (value.length > 128) return null
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(value.trim())
  if (!match) return null
  const fraction = match[3] ?? ''
  const magnitude = BigInt(`${match[2]}${fraction}`)
  return { coefficient: match[1] === '-' ? -magnitude : magnitude, scale: fraction.length }
}
