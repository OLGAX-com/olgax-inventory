import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createRealPurchasingService,
  PurchasingApiError,
} from '../src/modules/purchasing/services/realPurchasingService.ts'

// Sends one request against a mocked API response and returns the error that the page would receive.
async function requestError(response: Response): Promise<PurchasingApiError> {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => response
  try {
    await createRealPurchasingService('token').getStockPositions!()
  } catch (error) {
    assert.ok(error instanceof PurchasingApiError)
    return error
  } finally {
    globalThis.fetch = originalFetch
  }
  throw new Error('Expected the request to fail.')
}

const json = (status: number, body: unknown) => Response.json(body, { status })

test('an API { message } response reaches the user with its HTTP status', async () => {
  const error = await requestError(json(400, { message: 'Select a canonical product SKU.' }))
  assert.equal(error.message, 'Select a canonical product SKU.')
  assert.equal(error.status, 400)
})

test('a ProblemDetails response shows the detail, or the title when there is no detail', async () => {
  const withTitle = await requestError(
    json(409, { status: 409, title: 'The Draft changed. Reload it before editing.' }),
  )
  assert.equal(withTitle.message, 'The Draft changed. Reload it before editing.')
  const withDetail = await requestError(
    json(503, { title: 'Service Unavailable', detail: 'Purchasing references are unavailable.' }),
  )
  assert.equal(withDetail.message, 'Purchasing references are unavailable.')
})

test('validation errors are listed in the message and kept by field', async () => {
  const errors = {
    supplierId: ['Select an active supplier.'],
    'lines[0].quantity': ['Quantity must be between 1 and 1,000,000.'],
  }
  const error = await requestError(
    json(400, { title: 'One or more validation errors occurred.', errors }),
  )
  assert.equal(
    error.message,
    'Select an active supplier. Quantity must be between 1 and 1,000,000.',
  )
  assert.deepEqual(error.errors, errors)
})

test('a JSON conversion error does not show internal type names', async () => {
  const error = await requestError(
    json(400, {
      title: 'One or more validation errors occurred.',
      errors: {
        request: ['The request field is required.'],
        '$.expectedDeliveryDate': [
          'The JSON value could not be converted to System.Nullable`1[System.DateOnly].',
        ],
      },
    }),
  )
  assert.equal(error.message, 'The request is not valid. Check the details and try again.')
})

test('responses without a usable message get a clear message for their status', async () => {
  const expected: [number, string][] = [
    [400, 'The request is not valid. Check the details and try again.'],
    [401, 'Your session has expired. Please sign in again.'],
    [403, 'Your account does not have permission for this action.'],
    [404, 'The requested record was not found.'],
    [409, 'This record has changed. Reload it and try again.'],
    [429, 'Too many requests. Please wait a moment and try again.'],
    [503, 'The Purchasing service is temporarily unavailable. Please try again.'],
    [418, 'Purchasing request failed (418).'],
  ]
  for (const [status, message] of expected) {
    const error = await requestError(new Response(null, { status }))
    assert.equal(error.message, message)
    assert.equal(error.status, status)
  }
})

test('HTML pages and unexpected JSON are never shown to the user', async () => {
  const html = await requestError(
    new Response('<html><body>stack trace at Program.cs</body></html>', { status: 503 }),
  )
  assert.equal(html.message, 'The Purchasing service is temporarily unavailable. Please try again.')
  for (const body of [
    null,
    'plain text',
    ['list'],
    { message: { nested: true } },
    { message: '  ' },
    { errors: 'wrong shape' },
  ]) {
    const error = await requestError(json(404, body))
    assert.equal(error.message, 'The requested record was not found.')
    assert.deepEqual(error.errors, {})
  }
})

test('a standard framework title is replaced by a clearer message', async () => {
  const error = await requestError(json(404, { title: 'Not Found', status: 404 }))
  assert.equal(error.message, 'The requested record was not found.')
})

test('internal server errors hide the server text', async () => {
  const error = await requestError(
    json(500, { title: 'NpgsqlException', detail: 'Failed to connect to 10.0.0.5' }),
  )
  assert.equal(
    error.message,
    'The Purchasing service could not complete the request. Please try again.',
  )
  assert.equal(error.status, 500)
})

test('an unreachable API and a successful response keep their existing behaviour', async () => {
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = async () => {
      throw new TypeError('network down')
    }
    await assert.rejects(
      createRealPurchasingService('token').getStockPositions!(),
      (error: unknown) =>
        error instanceof PurchasingApiError &&
        error.status === 0 &&
        error.message.includes('could not be reached'),
    )
    globalThis.fetch = async () => Response.json([])
    assert.deepEqual(await createRealPurchasingService('token').getStockPositions!(), [])
    globalThis.fetch = async () => new Response(null, { status: 204 })
    assert.equal(
      await createRealPurchasingService('token').withdrawLowStockOpportunity('id'),
      undefined,
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})
