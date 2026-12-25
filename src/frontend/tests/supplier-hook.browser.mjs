import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({
  configFile: false,
  root,
  server: { host: '127.0.0.1', port: 0 },
})
await server.listen()
const browser = await chromium.launch({
  headless: true,
  ...(process.env.AUREVIX_BROWSER_PATH ? { executablePath: process.env.AUREVIX_BROWSER_PATH } : {}),
})
const page = await browser.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))

await page.addInitScript(() => {
  const control = {
    holdA: true,
    pendingA: [],
    failNextWorkspace: false,
    holdSave: false,
    pendingSave: null,
    aborts: 0,
  }
  window.__supplierHookControl = control
  window.fetch = (input, init = {}) => {
    const path = String(input)
    const token =
      new Headers(init.headers).get('Authorization')?.replace('Bearer supplier-', '') ?? 'unknown'
    if (init.signal)
      init.signal.addEventListener(
        'abort',
        () => {
          control.aborts++
        },
        { once: true },
      )
    if (path.endsWith('/workspace')) {
      if (token === 'A' && control.holdA)
        return new Promise((resolve) => control.pendingA.push(resolve))
      if (token === 'B' && control.failNextWorkspace) {
        control.failNextWorkspace = false
        return Promise.resolve(
          new Response(JSON.stringify({ message: 'temporary failure' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            profile: { username: `supplier-${token.toLowerCase()}`, company: `Company ${token}` },
            orders: [],
            events: [],
            contacts: [],
            proposals: [],
            opportunities: [],
            drafts: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    }
    if (path.endsWith('/offers/products'))
      return Promise.resolve(
        new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }),
      )
    if (path.includes('/offers?page='))
      return Promise.resolve(
        new Response(JSON.stringify({ items: [], page: 1, pageSize: 100, total: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    if (path.endsWith('/profile') && control.holdSave)
      return new Promise((resolve) => {
        control.pendingSave = resolve
      })
    return Promise.resolve(
      new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )
  }
})

try {
  await page.goto(server.resolvedUrls.local[0] + '/tests/supplier-hook.fixture.html')
  const control = await page.evaluateHandle(() => window.__supplierHookControl)
  await page.getByRole('button', { name: 'switch session' }).click()
  await page.getByTestId('company').getByText('Company B').waitFor()
  await control.evaluate((value) => {
    value.holdA = false
    value.pendingA.forEach((resolve) =>
      resolve(
        new Response(
          JSON.stringify({
            profile: { username: 'supplier-a', company: 'Company A' },
            orders: [],
            events: [],
            contacts: [],
            proposals: [],
            opportunities: [],
            drafts: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
  })
  await page.waitForTimeout(50)
  assert.equal(
    await page.getByTestId('company').innerText(),
    'Company B',
    'late session A data must not replace session B data',
  )

  await control.evaluate((value) => {
    value.failNextWorkspace = true
  })
  await page.getByRole('button', { name: 'retry load' }).click()
  await page.getByTestId('error').getByText('The service is unavailable. Please retry.').waitFor()
  await page.getByRole('button', { name: 'retry load' }).click()
  await page.waitForFunction(
    () => document.querySelector('[data-testid="error"]')?.textContent === '',
  )
  assert.equal(await page.getByTestId('company').innerText(), 'Company B')

  await control.evaluate((value) => {
    value.holdSave = true
  })
  await page.getByRole('button', { name: 'save profile' }).click()
  await page.getByTestId('busy').getByText('busy').waitFor()
  await control.evaluate((value) => {
    value.pendingSave?.(new Response('{}', { status: 200 }))
  })
  await page.getByTestId('busy').getByText('idle').waitFor()

  await page.getByRole('button', { name: 'unmount' }).click()
  await page.getByText('unmounted').waitFor()
  const aborts = await control.evaluate((value) => value.aborts)
  assert.ok(aborts > 0, 'unmount aborts active workspace/offer requests')
  assert.deepEqual(errors, [])
  console.log(
    'Supplier hook browser checks passed: session change, stale responses, retry, pending state and unmount cleanup.',
  )
} finally {
  await browser.close()
  await server.close()
}
