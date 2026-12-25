import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const output = path.join(os.tmpdir(), 'aurevix-supplier-phase-2e')
await mkdir(output, { recursive: true })
const server = await createServer({
  configFile: false,
  root,
  server: { host: '127.0.0.1', port: 0 },
})
await server.listen()
const origin = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  headless: true,
  ...(process.env.AUREVIX_BROWSER_PATH ? { executablePath: process.env.AUREVIX_BROWSER_PATH } : {}),
})
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
await page.addInitScript(() => {
  window.print = () => {}
})

async function invoicePdf(title, name) {
  const iframe = page.locator(`iframe[title="${title} print view"]`)
  await iframe.waitFor({ state: 'attached' })
  const frame = await iframe.evaluateHandle((element) => element.contentDocument)
  const printDocument = await frame.evaluate((document) => document.documentElement.outerHTML)
  assert.match(printDocument, /@page\s*\{\s*size:\s*A4/i)
  const printPage = await browser.newPage()
  await printPage.setContent(printDocument)
  const pdf = await printPage.pdf({ format: 'A4', printBackground: true })
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF')
  assert.ok(pdf.byteLength > 1500)
  await writeFile(path.join(output, name), pdf)
  await printPage.close()
}

try {
  await page.goto(origin + '/tests/supplier-refinement.fixture.html')
  await page.getByRole('heading', { name: 'Track Supplier Orders' }).waitFor()
  await page.screenshot({
    path: path.join(output, 'supplier-phase-2e-desktop.png'),
    fullPage: true,
  })
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
    'dashboard card and tracking page fit the mobile viewport',
  )
  await page.screenshot({ path: path.join(output, 'supplier-phase-2e-mobile.png'), fullPage: true })
  await page.setViewportSize({ width: 1280, height: 900 })

  // Multi-line delivery-note quantities retain the remaining limits and block invalid issue.
  const deliveryRow = page
    .locator('.srm-table-tracking .srm-table-row')
    .filter({ hasText: 'PO-DELIVERY-1' })
  await deliveryRow.getByRole('button', { name: /Details/ }).click()
  const medium = page.getByLabel('BOX-M delivery quantity')
  assert.equal(await medium.getAttribute('max'), '7')
  await medium.fill('8')
  assert.match(await page.getByRole('alert').innerText(), /whole quantity from 1 to 7/)
  assert.equal(await medium.getAttribute('aria-invalid'), 'true')
  assert.equal(await page.getByRole('button', { name: 'Issue delivery note' }).isDisabled(), true)
  assert.equal(await page.evaluate(() => window.__supplierRefinementHarness.calls.length), 0)
  await medium.fill('7')
  assert.equal(await page.getByRole('button', { name: 'Issue delivery note' }).isEnabled(), true)
  await page.getByRole('button', { name: 'Issue delivery note' }).click()
  const deliveryCall = await page.evaluate(() => window.__supplierRefinementHarness.calls[0])
  assert.equal(deliveryCall.path, 'orders/delivery-1/delivery-note')
  assert.deepEqual(deliveryCall.body.lines, [
    { sku: 'BOX-M', quantity: 7 },
    { sku: 'BOX-L', quantity: 6 },
  ])

  const ineligibleRow = page
    .locator('.srm-table-invoice .srm-table-row')
    .filter({ hasText: 'PO-DELIVERY-1' })
  await ineligibleRow.getByRole('button', { name: /Review/ }).click()
  assert.equal(
    await page.getByRole('button', { name: 'Send invoice to Purchasing' }).count(),
    0,
    'an order without the full Warehouse receipt has no invoice issue action',
  )
  await page.getByRole('button', { name: 'Close popup' }).click()

  // Confirmation is a no-op until Confirm & Send. Failure remains recoverable and pending prevents repeats.
  const invoiceRow = page
    .locator('.srm-table-invoice .srm-table-row')
    .filter({ hasText: 'PO-INVOICE-1' })
  await invoiceRow.getByRole('button', { name: /Review/ }).click()
  await page.getByRole('button', { name: 'Send invoice to Purchasing' }).click()
  await page.getByRole('heading', { name: 'Confirm invoice for PO-INVOICE-1' }).waitFor()
  assert.match(
    await page.getByText(/Fully received quantities by order line:/).innerText(),
    /10 Pack \+ 2 Pack/,
  )
  assert.match(
    await page.locator('.srm-invoice-confirm .srm-invoice-totals strong').innerText(),
    /1,982\.50/,
  )
  assert.equal(await page.evaluate(() => window.__supplierRefinementHarness.calls.length), 1)
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(await page.evaluate(() => window.__supplierRefinementHarness.calls.length), 1)
  await page.getByRole('button', { name: 'Send invoice to Purchasing' }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('heading', { name: 'Order details' }).waitFor()
  await page.waitForFunction(() =>
    document.activeElement?.textContent?.includes('Send invoice to Purchasing'),
  )
  await page.getByRole('button', { name: 'Send invoice to Purchasing' }).click()
  await page.evaluate(() => {
    window.__supplierRefinementHarness.behavior = 'fail'
  })
  await page.getByRole('button', { name: 'Confirm & Send' }).click()
  await page
    .getByRole('alert')
    .getByText('Server validation: invoice eligibility changed.')
    .waitFor()
  assert.equal(
    await page.getByRole('heading', { name: 'Confirm invoice for PO-INVOICE-1' }).count(),
    1,
  )
  await page.evaluate(() => {
    window.__supplierRefinementHarness.behavior = 'pending'
  })
  await page.getByRole('button', { name: 'Confirm & Send' }).click()
  const pendingButton = page.getByRole('button', { name: 'Sending invoice…' })
  await pendingButton.waitFor()
  assert.equal(await pendingButton.isDisabled(), true)
  await page.evaluate(() => window.__supplierRefinementHarness.finishPending())
  await page.getByRole('heading', { name: 'Track Supplier Orders' }).waitFor()
  await page
    .locator('.srm-table-invoice .srm-table-row')
    .filter({ hasText: 'PO-INVOICE-1' })
    .getByText('Sent', { exact: true })
    .waitFor()
  const invoiceCalls = await page.evaluate(
    () =>
      window.__supplierRefinementHarness.calls.filter((call) => call.path.endsWith('/invoice'))
        .length,
  )
  assert.equal(invoiceCalls, 2, 'one failed request and one confirmed successful request')

  // Inspect the actual A4 PDF output generated from each production print frame.
  const printedRow = page
    .locator('.srm-table-invoice .srm-table-row')
    .filter({ hasText: 'PO-PRINT-1' })
  await printedRow.getByRole('button', { name: /Review/ }).click()
  await page
    .locator('.sup-print-document')
    .last()
    .getByRole('button', { name: 'Print / Save PDF' })
    .click()
  const invoiceFrame = page.locator('iframe[title="Invoice INV-PO-PRINT-1 print view"]')
  await invoiceFrame.waitFor({ state: 'attached' })
  assert.match(
    await invoiceFrame.contentFrame().locator('body').innerText(),
    /AUREVIX[\s\S]*Invoice[\s\S]*PO-PRINT-1[\s\S]*TEA-100[\s\S]*150\.25[\s\S]*1,502\.50[\s\S]*1,982\.50/,
  )
  await invoicePdf('Invoice INV-PO-PRINT-1', 'supplier-invoice-preview.pdf')
  await page.getByRole('button', { name: 'Close popup' }).click()

  const deliveryPrintRow = page
    .locator('.srm-table-tracking .srm-table-row')
    .filter({ hasText: 'PO-PRINT-1' })
  await deliveryPrintRow.getByRole('button', { name: /Details/ }).click()
  await page
    .locator('.sup-print-document')
    .first()
    .getByRole('button', { name: 'Print / Save PDF' })
    .click()
  const deliveryFrame = page.locator('iframe[title="Delivery Note DN-INV print view"]')
  await deliveryFrame.waitFor({ state: 'attached' })
  assert.match(
    await deliveryFrame.contentFrame().locator('body').innerText(),
    /AUREVIX[\s\S]*Delivery Note[\s\S]*DN-INV[\s\S]*PO-PRINT-1[\s\S]*TEA-100[\s\S]*do not constitute Warehouse receipt or inventory posting/,
  )
  await invoicePdf('Delivery Note DN-INV', 'supplier-delivery-note-preview.pdf')

  const geometry = await page
    .locator('.sp-low-stock-opportunities')
    .evaluate((card) => ({
      card: card.getBoundingClientRect().left,
      heading: card.querySelector('h2').getBoundingClientRect().left,
      rowText: card.querySelector('.sp-low-stock-opportunity strong').getBoundingClientRect().left,
    }))
  assert.ok(
    geometry.rowText >= geometry.card + 16,
    'opportunity text has consistent horizontal card padding',
  )
  assert.ok(
    geometry.rowText >= geometry.heading - 4,
    'opportunity text aligns with the shared card heading',
  )
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileWidth = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    overflowing: [...document.querySelectorAll('body *')]
      .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
      .slice(0, 8)
      .map((element) => [
        element.tagName,
        element.className,
        Math.round(element.getBoundingClientRect().right),
      ]),
  }))
  assert.equal(
    mobileWidth.scroll,
    390,
    `responsive workflow and opportunity card do not overflow the page: ${JSON.stringify(mobileWidth.overflowing)}`,
  )
  assert.deepEqual(errors, [])
  console.log(
    `Supplier Phase 2E browser checks passed; A4 PDFs and mobile screenshot are in ${output}`,
  )
} finally {
  await browser.close()
  await server.close()
}
