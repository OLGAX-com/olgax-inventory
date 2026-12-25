import test from 'node:test'
import assert from 'node:assert/strict'
import type { PurchasingQuotation } from '../src/modules/purchasing/types/domain.ts'
import {
  addQuotationLine,
  newQuotationForm,
  pairQuotationLines,
  toQuotationDraft,
  toQuotationForm,
  validityLabel,
} from '../src/modules/purchasing/utils/quotationForm.ts'

const line = {
  lineNumber: 1,
  productExternalId: 'sku-1',
  productCodeSnapshot: 'SKU-1',
  productNameSnapshot: 'Rice',
  unitSnapshot: 'kg',
  quotedQuantity: '10.000',
  unitPrice: '120.5000',
  availableQuantity: null,
}
const quotation: PurchasingQuotation = {
  id: 'q1',
  reference: 'QT-1',
  supplierExternalId: 's1',
  supplierNameSnapshot: 'Supplier 1',
  externalQuotationReference: null,
  quotationDate: '2026-05-01',
  validFrom: null,
  validUntil: '2026-06-01',
  currencyCode: 'LKR',
  notes: null,
  createdAtUtc: '2026-05-01T00:00:00Z',
  updatedAtUtc: '2026-05-01T00:00:00Z',
  revision: 3,
  lines: [line],
}

test('editing keeps the revision, so the server can detect a changed record', () => {
  const form = toQuotationForm(quotation)

  assert.equal(form.id, 'q1')
  assert.equal(form.revision, 3)
})

test('a saved quotation is unchanged after opening and saving the form', () => {
  const draft = toQuotationDraft(toQuotationForm(quotation))

  assert.deepEqual(
    draft.lines.map((item) => ({ lineNumber: 1, ...item })),
    quotation.lines,
  )
  assert.equal(draft.externalQuotationReference, null)
  assert.equal(draft.notes, null)
  assert.equal(draft.validUntil, '2026-06-01')
})

test('spaces are removed and the currency code is saved in capitals', () => {
  const form = {
    ...newQuotationForm(),
    supplierExternalId: ' s1 ',
    currencyCode: ' usd ',
    notes: '   ',
  }

  const draft = toQuotationDraft(form)

  assert.equal(draft.supplierExternalId, 's1')
  assert.equal(draft.currencyCode, 'USD')
  assert.equal(draft.notes, null)
})

test('a new quotation starts with one line and a line can be added', () => {
  const form = newQuotationForm()

  assert.equal(form.lines.length, 1)
  assert.equal(addQuotationLine(form).lines.length, 2)
  assert.equal(form.lines.length, 1, 'the first form object is not changed')
})

test('the validity text says which dates the supplier did not state', () => {
  assert.equal(validityLabel(null, null), 'Not stated')
  assert.match(validityLabel(null, '2026-06-01'), /^Start not stated – .*2026/)
  assert.match(validityLabel('2026-05-01', null), /2026.* – End not stated$/)
})

test('revision comparison pairs lines by product and unit', () => {
  const oilByLitre = { ...line, productExternalId: 'sku-2', unitSnapshot: 'L' }
  const oilByBottle = { ...oilByLitre, unitSnapshot: 'bottle' }

  const pairs = pairQuotationLines([line, oilByLitre], [line, oilByBottle])

  assert.deepEqual(
    pairs.map((pair) => [pair.unit, Boolean(pair.oldLine), Boolean(pair.currentLine)]),
    [
      ['kg', true, true],
      ['L', true, false],
      ['bottle', false, true],
    ],
  )
})
