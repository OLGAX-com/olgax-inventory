import assert from 'node:assert/strict'
import { test } from 'node:test'
import { offerFormError, offerPages } from '../src/modules/supplier/services/offerRules.ts'
import {
  deliveryRecords,
  orderRecords,
  returnRecords,
} from '../src/modules/supplier/services/orderRecords.ts'
import {
  canSubmitProposal,
  draftError,
  emptyLine,
  emptyOffer,
  proposalLineError,
  proposalRequest,
  toLineDrafts,
} from '../src/modules/supplier/services/proposalRules.ts'
import { SessionEnded, supplierErrorMessage } from '../src/modules/supplier/services/supplierApi.ts'
import { supplierHistory } from '../src/modules/supplier/services/supplierHistory.ts'
import type { PortalOrder, Proposal, Workspace } from '../src/modules/supplier/types/portal.ts'

const line = {
  ...emptyLine,
  productSkuId: 'sku-1',
  proposedOrderQuantity: '10',
  unitPrice: '12.50',
}

const order: PortalOrder = {
  id: 'order-1',
  reference: 'PO-1',
  supplier: 'Supplier A',
  warehouse: 'Central Warehouse',
  due: '2026-12-30',
  issuedAt: '2026-12-20T10:00:00Z',
  response: 'Accepted',
  shipment: null,
  note: '',
  version: 1,
  lines: [
    { sku: 'TEA-100', product: 'Tea', unit: 'Pack', quantity: 10, unitPrice: 5, received: 10 },
  ],
  receipts: [
    {
      reference: 'GR-1',
      date: '2026-12-21',
      sku: 'tea-100',
      product: 'Tea',
      received: 10,
      status: 'Received',
    },
  ],
  returns: [
    {
      id: 'return-1',
      product: 'Tea',
      sku: 'TEA-100',
      receipt: 'GR-1',
      reason: 'Damaged',
      note: 'Torn pack',
      quantity: 2,
      date: '2026-12-22',
    },
  ],
  received: true,
  invoicedAt: null,
  total: 50,
  responses: [],
  shipments: [],
  canInvoice: false,
  deliveryNotes: [],
}

const catalogueProposal: Proposal = {
  id: 'abcdef12-0000',
  contactId: 'buyer-1',
  details: emptyOffer,
  lines: [
    {
      productSkuId: 'sku-1',
      variantId: null,
      sku: 'TEA-100',
      product: 'Ceylon tea',
      unit: 'Pack',
      proposedOrderQuantity: 10,
      unitPrice: 12.5,
      minimumOrderQuantity: 5,
      availableQuantity: null,
    },
  ],
  updatedAt: '2026-12-20T10:00:00Z',
  status: 'Pending review',
  version: 1,
}

const workspace = (part: Partial<Workspace>) =>
  ({ orders: [], proposals: [], events: [], ...part }) as unknown as Workspace

test('a proposal line needs a new SKU, whole quantities and a price with two decimals', () => {
  assert.equal(proposalLineError(line, []), '')
  assert.match(proposalLineError(line, [line]), /unique SKU/)
  assert.match(proposalLineError({ ...line, productSkuId: '' }, []), /unique SKU/)
  assert.match(proposalLineError({ ...line, proposedOrderQuantity: '1.5' }, []), /quantity/)
  assert.match(proposalLineError({ ...line, minimumOrderQuantity: '0' }, []), /quantity/)
  assert.match(proposalLineError({ ...line, unitPrice: '12.505' }, []), /price/)
  assert.match(proposalLineError({ ...line, unitPrice: '' }, []), /price/)
  assert.match(proposalLineError({ ...line, availableQuantity: '-1' }, []), /quantity/)
  assert.equal(proposalLineError({ ...line, availableQuantity: '0.125' }, []), '')
})

test('a proposal cannot have more lines than the server accepts', () => {
  const full = Array.from({ length: 50 }, (_, index) => ({ ...line, productSkuId: `sku-${index}` }))
  assert.match(proposalLineError({ ...line, productSkuId: 'sku-new' }, full), /50/)
})

test('a draft needs a product name or a catalogue line', () => {
  assert.match(draftError('new-product', { ...emptyOffer, name: '  ' }, []), /product name/)
  assert.equal(draftError('new-product', { ...emptyOffer, name: 'Tea' }, []), '')
  assert.match(draftError('catalogue', emptyOffer, []), /catalogue SKU/)
  assert.equal(draftError('catalogue', emptyOffer, [line]), '')
})

test('a new product is ready to submit when the required fields are valid', () => {
  const offer = {
    ...emptyOffer,
    name: 'Tea',
    category: 'Drinks',
    description: 'Green tea',
    price: '100.50',
    moq: '10',
  }
  assert.equal(canSubmitProposal('new-product', offer, []), true)
  assert.equal(canSubmitProposal('new-product', { ...offer, description: ' ' }, []), false)
  assert.equal(canSubmitProposal('new-product', { ...offer, price: '0' }, []), false)
  assert.equal(canSubmitProposal('new-product', { ...offer, price: '1.234' }, []), false)
  assert.equal(canSubmitProposal('new-product', { ...offer, moq: '1.5' }, []), false)
  assert.equal(canSubmitProposal('catalogue', emptyOffer, []), false)
  assert.equal(canSubmitProposal('catalogue', emptyOffer, [line]), true)
})

test('the request sends numbers and leaves an unknown availability empty', () => {
  const request = proposalRequest('catalogue', emptyOffer, [line], undefined, '', true)
  assert.deepEqual(request, {
    id: null,
    version: 0,
    details: emptyOffer,
    buyerId: null,
    submit: true,
    lines: [
      {
        productSkuId: 'sku-1',
        proposedOrderQuantity: 10,
        unitPrice: 12.5,
        minimumOrderQuantity: 1,
        availableQuantity: null,
      },
    ],
  })
  assert.deepEqual(
    proposalRequest('new-product', emptyOffer, [line], undefined, 'b', false).lines,
    [],
  )
  assert.equal(toLineDrafts(catalogueProposal)[0].availableQuantity, '')
})

test('an offer needs a SKU, a positive price and a valid optional availability', () => {
  const offer = { productSkuId: 'sku-1', unitPrice: '10', availableQuantity: '', validUntil: '' }
  assert.equal(offerFormError(offer), '')
  assert.equal(offerFormError({ ...offer, availableQuantity: '1.125' }), '')
  for (const invalid of [
    { productSkuId: '' },
    { unitPrice: '0' },
    { unitPrice: '10.999' },
    { unitPrice: '1000000000000' },
    { availableQuantity: '-1' },
    { availableQuantity: '1.1234' },
  ])
    assert.match(offerFormError({ ...offer, ...invalid }), /active SKU/)
})

test('offer pages never go past the last page', () => {
  const rows = Array.from({ length: 30 }, (_, index) => index)
  assert.deepEqual(offerPages(rows, 1).rows.length, 25)
  assert.deepEqual(offerPages(rows, 9), {
    rows: [25, 26, 27, 28, 29],
    page: 2,
    totalPages: 2,
    first: 26,
    last: 30,
  })
  assert.equal(offerPages([], 1).totalPages, 1)
})

test('proposal history shows the products of a catalogue proposal', () => {
  const sections = supplierHistory(workspace({ proposals: [catalogueProposal], orders: [order] }))
  const proposals = sections.find((section) => section.title === 'Product Proposal History')
  assert.deepEqual(proposals?.rows, [
    ['PROP-abcdef12', 'Ceylon tea TEA-100', 'LKR 12.50', 'Pending review'],
  ])
  assert.deepEqual(sections.find((s) => s.title === 'Warehouse Return History')?.rows, [
    ['GR-1', 'Tea · PO-1', '2', 'Damaged · Torn pack'],
  ])
})

test('orders, receipts and returns are listed for the purchase order page', () => {
  const data = workspace({ orders: [order] })
  assert.equal(orderRecords(data)[0].quantity, 10)
  assert.equal(deliveryRecords(data)[0].shipped, 10)
  assert.equal(returnRecords(data)[0].context, 'GR-1 · Torn pack')
})

test('a network failure is explained in plain words', () => {
  assert.equal(
    supplierErrorMessage(new TypeError('Failed to fetch')),
    'Cannot reach the server. Please retry.',
  )
  assert.equal(supplierErrorMessage(new Error('Offer changed.')), 'Offer changed.')
  assert.equal(supplierErrorMessage('?', 'Not saved.'), 'Not saved.')
  assert.ok(new SessionEnded() instanceof Error)
})
