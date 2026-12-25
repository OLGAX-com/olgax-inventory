import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { workspaceData } from '../src/modules/purchasing/data/mocks/workspaceData.ts'
import { MAX_CHAT_MESSAGE_LENGTH } from '../src/modules/purchasing/chat/limits.ts'
import {
  MAX_NOTES_LENGTH,
  MAX_ORDER_LINES,
  MAX_QUANTITY,
} from '../src/modules/purchasing/utils/purchaseOrderLimits.ts'
import {
  CURRENCY_CODE_LENGTH,
  MAX_EXTERNAL_ID_LENGTH,
  MAX_QUOTATION_LINES,
  MAX_QUOTATION_NOTES_LENGTH,
  MAX_SUPPLIER_NAME_LENGTH,
  QUANTITY_STEP,
  UNIT_PRICE_STEP,
} from '../src/modules/purchasing/utils/quotationLimits.ts'
import {
  DEFAULT_REPORT_PERIOD_DAYS,
  REPORT_PERIOD_DAYS,
} from '../src/modules/purchasing/utils/reportPeriods.ts'
import { MAX_SEARCH_TEXT_LENGTH } from '../src/modules/purchasing/utils/workspace.ts'
import { validateRealDraft } from '../src/modules/purchasing/utils/drafts.ts'
import type { DraftInput, PurchasingData } from '../src/modules/purchasing/types/domain.ts'

const readBackendFile = (path: string) =>
  readFileSync(new URL(`../../backend/Aurevix.Api/${path}`, import.meta.url), 'utf8')

function backendNumber(source: string, name: string): number {
  const match = source.match(new RegExp(`const int ${name} = ([\\d_]+);`))
  assert.ok(match, `${name} was not found in the backend file`)
  return Number(match[1].replaceAll('_', ''))
}

test('browser and server use the same order and quotation limits', () => {
  const orders = readBackendFile('Modules/Purchasing/Orders/PurchaseOrderLimits.cs')
  assert.equal(MAX_ORDER_LINES, backendNumber(orders, 'MaximumLines'))
  assert.equal(MAX_QUANTITY, backendNumber(orders, 'MaximumQuantity'))
  assert.equal(MAX_NOTES_LENGTH, backendNumber(orders, 'MaximumNotesLength'))

  const quotations = readBackendFile('Modules/Purchasing/Quotations/PurchasingQuotationLimits.cs')
  assert.equal(MAX_QUOTATION_LINES, backendNumber(quotations, 'MaximumLines'))
  assert.equal(MAX_QUOTATION_NOTES_LENGTH, backendNumber(quotations, 'MaximumNotesLength'))
  assert.equal(MAX_EXTERNAL_ID_LENGTH, backendNumber(quotations, 'MaximumExternalIdLength'))
  assert.equal(MAX_SUPPLIER_NAME_LENGTH, backendNumber(quotations, 'MaximumNameLength'))
  assert.equal(CURRENCY_CODE_LENGTH, backendNumber(quotations, 'CurrencyCodeLength'))
  const decimalPlaces = (step: string) => step.split('.')[1].length
  assert.equal(decimalPlaces(QUANTITY_STEP), backendNumber(quotations, 'QuantityDecimalPlaces'))
  assert.equal(decimalPlaces(UNIT_PRICE_STEP), backendNumber(quotations, 'PriceDecimalPlaces'))
})

test('browser and server use the same chat message length', () => {
  const chat = readBackendFile('Shared/Chat/ChatLimits.cs')
  assert.equal(MAX_CHAT_MESSAGE_LENGTH, backendNumber(chat, 'MaximumMessageLength'))
})

test('browser offers the same report periods that the server accepts', () => {
  const options = readBackendFile('Modules/Purchasing/Preferences/PurchasingPreferenceOptions.cs')
  assert.equal(DEFAULT_REPORT_PERIOD_DAYS, backendNumber(options, 'DefaultReportPeriodDays'))
  assert.equal(MAX_SEARCH_TEXT_LENGTH, backendNumber(options, 'MaximumSearchTextLength'))
  const list = options.match(/ReportPeriodDays = \[(.*)\];/)?.[1] ?? ''
  const serverPeriods = list
    .split(',')
    .map((value) => value.trim())
    .map((value) =>
      value === 'DefaultReportPeriodDays' ? DEFAULT_REPORT_PERIOD_DAYS : Number(value),
    )
  assert.deepEqual([...REPORT_PERIOD_DAYS], serverPeriods)
})

const products = Array.from({ length: 51 }, (_, index) => ({
  ...workspaceData.products[0],
  id: `product-${index}`,
}))
const data: PurchasingData = { ...workspaceData, products }
const draft = (changes: Partial<DraftInput> = {}): DraftInput => ({
  supplierId: data.suppliers[0].id,
  warehouseId: data.warehouses[0].id,
  expectedOn: '',
  notes: '',
  lines: [{ productId: 'product-0', quantity: '1', unitPriceLkr: '' }],
  ...changes,
})
const linesFor = (count: number) =>
  products.slice(0, count).map(({ id }) => ({ productId: id, quantity: '1', unitPriceLkr: '' }))

test('a draft accepts 50 product lines and rejects 51', () => {
  assert.deepEqual(validateRealDraft(draft({ lines: linesFor(50) }), data), {})
  assert.deepEqual(validateRealDraft(draft({ lines: linesFor(51) }), data), {
    lines: 'Add between 1 and 50 product lines.',
  })
})

test('a draft accepts quantities from 1 to 1,000,000', () => {
  const errorsFor = (quantity: string) =>
    validateRealDraft(
      draft({ lines: [{ productId: 'product-0', quantity, unitPriceLkr: '' }] }),
      data,
    )
  for (const accepted of ['1', '1000000']) assert.deepEqual(errorsFor(accepted), {})
  for (const rejected of ['', '0', '-1', '1.5', '1000001', 'ten'])
    assert.deepEqual(errorsFor(rejected), {
      'lines.0.quantity': 'Enter a whole quantity from 1 to 1,000,000.',
    })
})

test('draft notes accept 2,000 characters and reject 2,001', () => {
  assert.deepEqual(validateRealDraft(draft({ notes: 'n'.repeat(2000) }), data), {})
  assert.deepEqual(validateRealDraft(draft({ notes: 'n'.repeat(2001) }), data), {
    notes: 'Use at most 2,000 characters.',
  })
})
