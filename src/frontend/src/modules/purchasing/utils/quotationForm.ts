import type {
  PurchasingQuotation,
  PurchasingQuotationDraft,
  PurchasingQuotationLine,
} from '../types/domain.ts'
import { dateLabel } from './workspace.ts'

export type QuotationLineForm = PurchasingQuotationDraft['lines'][number]

const newQuotationLine = (): QuotationLineForm => ({
  productExternalId: '',
  productCodeSnapshot: '',
  productNameSnapshot: '',
  unitSnapshot: '',
  quotedQuantity: '1',
  unitPrice: '',
  availableQuantity: '',
})

export const newQuotationForm = (): PurchasingQuotationDraft => ({
  supplierExternalId: '',
  supplierNameSnapshot: '',
  externalQuotationReference: '',
  quotationDate: '',
  validFrom: '',
  validUntil: '',
  currencyCode: 'LKR',
  notes: '',
  lines: [newQuotationLine()],
})

/** Fills the form from a saved record. Inputs need empty text where the record has no value. */
export function toQuotationForm(quotation: PurchasingQuotation): PurchasingQuotationDraft {
  return {
    id: quotation.id,
    revision: quotation.revision,
    supplierExternalId: quotation.supplierExternalId,
    supplierNameSnapshot: quotation.supplierNameSnapshot,
    externalQuotationReference: quotation.externalQuotationReference ?? '',
    quotationDate: quotation.quotationDate,
    validFrom: quotation.validFrom ?? '',
    validUntil: quotation.validUntil ?? '',
    currencyCode: quotation.currencyCode,
    notes: quotation.notes ?? '',
    lines: quotation.lines.map((line) => ({
      productExternalId: line.productExternalId,
      productCodeSnapshot: line.productCodeSnapshot,
      productNameSnapshot: line.productNameSnapshot,
      unitSnapshot: line.unitSnapshot,
      quotedQuantity: line.quotedQuantity,
      unitPrice: line.unitPrice,
      availableQuantity: line.availableQuantity ?? '',
    })),
  }
}

/** Cleans the typed values before saving. Prices stay text, so no digits are lost by rounding. */
export function toQuotationDraft(form: PurchasingQuotationDraft): PurchasingQuotationDraft {
  return {
    ...form,
    supplierExternalId: form.supplierExternalId.trim(),
    supplierNameSnapshot: form.supplierNameSnapshot.trim(),
    externalQuotationReference: form.externalQuotationReference?.trim() || null,
    currencyCode: form.currencyCode.trim().toUpperCase(),
    notes: form.notes?.trim() || null,
    lines: form.lines.map((line) => ({
      ...line,
      productExternalId: line.productExternalId.trim(),
      productCodeSnapshot: line.productCodeSnapshot.trim(),
      productNameSnapshot: line.productNameSnapshot.trim(),
      unitSnapshot: line.unitSnapshot.trim(),
      quotedQuantity: line.quotedQuantity.trim(),
      unitPrice: line.unitPrice.trim(),
      availableQuantity: line.availableQuantity?.trim() || null,
    })),
  }
}

export function addQuotationLine(form: PurchasingQuotationDraft): PurchasingQuotationDraft {
  return { ...form, lines: [...form.lines, newQuotationLine()] }
}

export function changeQuotationLine(
  form: PurchasingQuotationDraft,
  index: number,
  change: Partial<QuotationLineForm>,
): PurchasingQuotationDraft {
  return {
    ...form,
    lines: form.lines.map((line, lineIndex) =>
      lineIndex === index ? { ...line, ...change } : line,
    ),
  }
}

export function validityLabel(validFrom: string | null, validUntil: string | null): string {
  if (!validFrom && !validUntil) return 'Not stated'
  const start = validFrom ? dateLabel(validFrom) : 'Start not stated'
  const end = validUntil ? dateLabel(validUntil) : 'End not stated'
  return `${start} – ${end}`
}

export type QuotationLinePair = {
  key: string
  unit: string
  oldLine?: PurchasingQuotationLine
  currentLine?: PurchasingQuotationLine
}

/** Pairs the lines of two revisions. Product and unit identify a line, because line numbers can change. */
export function pairQuotationLines(
  oldLines: PurchasingQuotationLine[],
  currentLines: PurchasingQuotationLine[],
): QuotationLinePair[] {
  const pairs = new Map<string, QuotationLinePair>()
  const pairOf = (line: PurchasingQuotationLine) => {
    const key = JSON.stringify([line.productExternalId, line.unitSnapshot])
    const pair = pairs.get(key) ?? { key, unit: line.unitSnapshot }
    pairs.set(key, pair)
    return pair
  }
  for (const line of oldLines) pairOf(line).oldLine ??= line
  for (const line of currentLines) pairOf(line).currentLine ??= line
  return [...pairs.values()]
}
