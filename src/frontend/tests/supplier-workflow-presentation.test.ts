import assert from 'node:assert/strict'
import test from 'node:test'
import {
  deliveryNoteSubmission,
  invoiceDocumentLines,
  offerCurrentDisplayStatus,
  offerPageForSearch,
  offerRevisionLabel,
  proposalOpportunityDefaults,
  receivedQuantitySummary,
  remainingDeliveryQuantity,
  validateDeliveryQuantity,
} from '../src/modules/supplier/services/workflowPresentation.ts'
import type {
  PortalOrder,
  SupplierLowStockOpportunity,
} from '../src/modules/supplier/types/portal.ts'

const order: PortalOrder = {
  id: 'order-1',
  reference: 'PO-TEST-1',
  supplier: 'Supplier A',
  warehouse: 'Central Warehouse',
  due: null,
  issuedAt: '2026-12-20T10:00:00Z',
  response: 'Accepted',
  shipment: 'Dispatched',
  note: '',
  version: 3,
  lines: [
    {
      sku: 'BOX-M',
      product: 'Storage box',
      unit: 'Each',
      quantity: 12,
      unitPrice: 125.5,
      received: 12,
    },
    {
      sku: 'BOX-L',
      product: 'Large storage box',
      unit: 'Each',
      quantity: 4,
      unitPrice: 200,
      received: 4,
    },
  ],
  receipts: [],
  returns: [],
  received: true,
  invoicedAt: null,
  total: 2306,
  responses: [],
  shipments: [],
  canInvoice: true,
  deliveryNotes: [
    {
      id: 'dn-1',
      reference: 'DN-1',
      purchaseOrderReference: 'PO-TEST-1',
      issuedAt: '2026-12-20T11:00:00Z',
      supplier: 'Supplier A',
      warehouse: 'Central Warehouse',
      lines: [{ sku: 'BOX-M', product: 'Storage box', unit: 'Each', quantity: 5 }],
    },
  ],
}

test('delivery note quantity validation enforces each multi-line remaining quantity', () => {
  assert.equal(remainingDeliveryQuantity(12, order.deliveryNotes, 'BOX-M'), 7)
  assert.equal(validateDeliveryQuantity('7', 7), undefined)
  assert.match(validateDeliveryQuantity('8', 7) ?? '', /1 to 7/)
  assert.match(validateDeliveryQuantity('1.5', 7) ?? '', /whole quantity/)
  assert.match(validateDeliveryQuantity('', 7) ?? '', /whole quantity/)
  const valid = deliveryNoteSubmission(order, { 'BOX-M': '7', 'BOX-L': '4' })
  assert.equal(valid.valid, true)
  assert.deepEqual(valid.lines, [
    { sku: 'BOX-M', quantity: 7 },
    { sku: 'BOX-L', quantity: 4 },
  ])
  const invalid = deliveryNoteSubmission(order, { 'BOX-M': '8', 'BOX-L': '4' })
  assert.equal(invalid.valid, false)
  assert.match(invalid.errors['BOX-M'], /1 to 7/)
})

test('invoice document uses the issued order price snapshot and received quantities', () => {
  const lines = invoiceDocumentLines(order)
  assert.deepEqual(
    lines.map((line) => [line.sku, line.quantity, line.received, line.unitPrice, line.lineTotal]),
    [
      ['BOX-M', 12, 12, 125.5, 1506],
      ['BOX-L', 4, 4, 200, 800],
    ],
  )
  assert.equal(receivedQuantitySummary(order), '12 Each + 4 Each')
  assert.equal(
    lines.reduce((sum, line) => sum + line.lineTotal, 0),
    order.total,
  )
})

test('offer history distinguishes the current effective status from recorded historical status', () => {
  assert.equal(offerCurrentDisplayStatus('Active', true), 'Expired')
  assert.equal(offerCurrentDisplayStatus('Withdrawn', false), 'Withdrawn')
  assert.match(
    offerRevisionLabel(3, 3, 'Active', 'Expired'),
    /Current revision · Effective status: Expired · Recorded status: Active/,
  )
  assert.match(
    offerRevisionLabel(2, 3, 'Active', 'Expired'),
    /Historical revision · Recorded status: Active/,
  )
})

test('shared low-stock opportunity defaults preselect its catalogue SKU and requested quantity', () => {
  const opportunity: SupplierLowStockOpportunity = {
    id: 'op-1',
    reference: 'REQ-1001',
    productSkuId: 'sku-1',
    variantId: null,
    sku: 'SKU-1',
    productName: 'Preview product',
    unitName: 'Each',
    requiredQuantity: 24,
    createdAtUtc: '2026-12-20T10:00:00Z',
    status: 'Active',
  }
  assert.deepEqual(proposalOpportunityDefaults(opportunity), {
    proposalType: 'catalogue',
    lineSkuId: 'sku-1',
    lineQuantity: '24',
    notice:
      'Requirement REQ-1001 is preselected. Enter your unit price and minimum order quantity to add a proposal line; nothing has been sent.',
  })
  assert.deepEqual(proposalOpportunityDefaults(null), {
    proposalType: 'new-product',
    lineSkuId: '',
    lineQuantity: '1',
    notice: '',
  })
})

test('offer pagination starts at page one when the global search changes', () => {
  assert.equal(offerPageForSearch('beans', { search: 'rice', page: 4 }), 1)
  assert.equal(offerPageForSearch('rice', { search: 'rice', page: 4 }), 4)
})
