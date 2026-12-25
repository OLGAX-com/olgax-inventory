import test from 'node:test'
import assert from 'node:assert/strict'
import { workspaceData } from '../src/modules/purchasing/data/mocks/workspaceData.ts'
import { PurchasingApiError } from '../src/modules/purchasing/services/realPurchasingService.ts'
import { createDraftInput, draftSaveFailure } from '../src/modules/purchasing/utils/draftForm.ts'
import { DraftValidationError } from '../src/modules/purchasing/utils/drafts.ts'
import { saveThenRefresh } from '../src/modules/purchasing/utils/saveThenRefresh.ts'

test('a rejected field is shown as a validation problem', () => {
  const problem = { label: 'VALIDATION REQUIRED', title: 'Check the order details' }

  assert.deepEqual(draftSaveFailure(new DraftValidationError({ notes: 'Too long' })), {
    ...problem,
    message: 'Check the draft details.',
  })
  const rejected = new PurchasingApiError('Select an active supplier.', 400, {
    supplierId: ['Select an active supplier.'],
  })
  assert.deepEqual(draftSaveFailure(rejected), {
    ...problem,
    message: 'Select an active supplier.',
  })
})

test('a conflict or lost connection is not shown as a validation problem', () => {
  const messages = [
    new PurchasingApiError('The Draft changed. Reload it before editing.', 409),
    new PurchasingApiError('Cannot reach the Purchasing service.', 0),
  ]

  for (const error of messages)
    assert.deepEqual(draftSaveFailure(error), {
      label: 'DRAFT NOT SAVED',
      title: 'The draft could not be saved',
      message: error.message,
    })
})

test('an unknown problem uses a safe message', () => {
  assert.equal(draftSaveFailure('unexpected').message, 'Could not save this draft.')
})

test('editing starts with the saved values of the selected draft', () => {
  const order = workspaceData.orders[0]

  const input = createDraftInput(workspaceData, { screen: 'P04', orderId: order.id })

  assert.equal(input.id, order.id)
  assert.equal(input.supplierId, order.supplierId)
  assert.deepEqual(
    input.lines.map((line) => [line.productId, line.quantity]),
    order.lines.map((line) => [line.productId, String(line.quantity)]),
  )
})

test('a new draft starts with one empty product line', () => {
  assert.deepEqual(createDraftInput(workspaceData, { screen: 'P04' }), {
    supplierId: '',
    warehouseId: '',
    expectedOn: '',
    notes: '',
    sourceReference: undefined,
    lines: [{ productId: '', quantity: '1', unitPriceLkr: '' }],
  })
})

test('a failed refresh after a successful save is reported separately', async () => {
  const outcome = await saveThenRefresh(
    async () => 'saved',
    async () => {
      throw new Error('offline')
    },
  )

  assert.deepEqual(outcome, { result: 'saved', refreshFailed: true })
})

test('a failed save is still an error and nothing is refreshed', async () => {
  let refreshed = false

  await assert.rejects(
    saveThenRefresh(
      async () => {
        throw new Error('rejected')
      },
      async () => {
        refreshed = true
      },
    ),
    /rejected/,
  )
  assert.equal(refreshed, false)
})
