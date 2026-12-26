import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const env = process.env
const api = new URL(env.TEST_API)
assert.ok(
  ['localhost', '127.0.0.1', '[::1]'].includes(api.hostname),
  'Supplier browser tests require a loopback API host.',
)
const browser = await chromium.launch({ executablePath: env.AUREVIX_BROWSER_PATH })
const server = await preview({
  configFile: false,
  preview: {
    host: '127.0.0.1',
    port: 0,
    proxy: { '/api': { target: api.origin, changeOrigin: true } },
  },
})
const origin = server.resolvedUrls.local[0]
const screenshots = env.TEST_SCREENSHOTS
await mkdir(screenshots, { recursive: true })
const errors = []
const nav = [
  'Supplier Portal',
  'Purchase Order',
  'Proposal',
  'History',
  'Order Tracking',
  'Chat',
  'Profile',
  'Settings',
]
const buyerRoutes = [
  'P01',
  'P02',
  'P03',
  'P04',
  'P05',
  'P06',
  'P07',
  'P08',
  'P09',
  'P10Settings',
  'P11',
]
const price = '125.50'
const proposalName = 'Browser Proposal Milk'
let issuedReferences = []

async function login(page, username, password = env.TEST_PASSWORD) {
  await page.goto(origin)
  await page.locator('#username').waitFor()
  const reply = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/auth/login',
  )
  await page.locator('#username').fill(username)
  await page.locator('#password').fill(password)
  await page.locator('#password').press('Enter')
  const response = await reply
  assert.equal(response.status(), 200)
  await page.locator('.portal-sidebar').waitFor()
  return (await response.json()).accessToken
}

async function logout(page) {
  const account = page.locator('.portal-account summary')
  await account.click()
  await page.locator('button[data-portal-action="logout"]').click()
  await page.locator('#username').waitFor()
}

async function supplierWorkspace(page, token) {
  const response = await page.request.get(`${api.origin}/api/supplier/workspace`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  assert.equal(response.status(), 200)
  return response.json()
}

async function readMailbox(path) {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      return (await readFile(path, 'utf8')).trim()
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  }
  throw new Error('The mocked test email was not captured.')
}

async function supplierPage(page, screen) {
  await page.getByRole('button', { name: screen, exact: true }).click()
  if (screen === 'Proposal') await page.locator('.srm-page.srm-proposals').waitFor()
  else if (screen === 'History') await page.locator('.srm-page.srm-history').waitFor()
  else if (screen === 'Order Tracking') await page.locator('.srm-page.srm-tracking').waitFor()
  else if (screen === 'Purchase Order') await page.locator('.spo-page').waitFor()
  else if (screen === 'Chat') await page.locator('.sp-chat-page').waitFor()
  else if (screen === 'Profile')
    await page
      .locator('.sp-profile-page, .sp-profile')
      .first()
      .waitFor()
      .catch(() => page.getByText('Personal information').waitFor())
  else if (screen === 'Settings') await page.getByText('Appearance & theme').waitFor()
  else await page.locator('.sp-focus').waitFor()
}

async function buyerPage(page, route) {
  await page.locator('.portal-navigation button').nth(buyerRoutes.indexOf(route)).click()
  await page.locator('.portal-sidebar').waitFor()
}

async function createAndIssueDraft(page, quantity) {
  await buyerPage(page, 'P02')
  await page.locator('.p01-header-search input').fill('BROWSER-MILK')
  await page.getByRole('button', { name: 'Create purchase draft', exact: true }).click()
  await page.locator('.p-draft-form').waitFor()
  await page.locator('.p-draft-form select').first().selectOption(env.TEST_SUPPLIER_ID)
  await page.getByLabel('Quantity line 1').fill(String(quantity))
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await page.locator('dialog[open] .p-dialog-close').click()
  await buyerPage(page, 'P05')
  let draft = page.locator('.sup-inbox details').filter({ hasText: 'BROWSER-MILK' }).first()
  const draftSummary = await draft.locator('summary').innerText()
  const reference = draftSummary.match(/POD-[A-Z0-9-]+/i)?.[0]
  assert.ok(reference, `Saved draft reference is visible to Purchasing: ${draftSummary}`)
  await supplierPage(supplier, 'Purchase Order')
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  assert.equal(
    await supplier
      .locator('.spo-orders-table .spo-table-row')
      .filter({ hasText: reference })
      .count(),
    0,
    'An unpublished Purchasing draft is not visible as an issued Supplier order.',
  )
  await buyerPage(page, 'P05')
  draft = page.locator('.sup-inbox details').filter({ hasText: reference }).first()
  await draft.locator('summary').click()
  await draft.locator('input[name=price]').fill(price)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Issue to supplier', exact: true }).click()
  await page.getByText('Update sent to the supplier.').waitFor()
  await page.locator('.sup-inbox').getByText(reference).first().waitFor()
  issuedReferences.push(reference)
  return reference
}

async function respondToOrder(page, reference, decision = 'Accepted') {
  await supplierPage(page, 'Purchase Order')
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  const row = page.locator('.spo-orders-table .spo-table-row').filter({ hasText: reference })
  await row.getByRole('button', { name: /View details/ }).click()
  await page.getByRole('heading', { name: new RegExp(`Order Details.*${reference}`) }).waitFor()
  await page.getByRole('button', { name: new RegExp(`^${decision}`) }).click()
  await page.getByRole('button', { name: 'Update Status & Notify', exact: true }).click()
  await page.getByRole('status').filter({ hasText: reference }).waitFor()
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await page
    .locator('.spo-orders-table .spo-table-row')
    .filter({ hasText: reference })
    .getByText(decision, { exact: true })
    .waitFor()
}

async function updateShipment(page, status, expectNext = true) {
  await supplierPage(page, 'Order Tracking')
  const choice = page
    .locator('.srm-track-status-grid')
    .getByRole('button', { name: status, exact: true })
  await choice.click()
  await page.getByLabel('Dispatch note').fill(`Browser test status: ${status}.`)
  const update = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      /\/api\/supplier\/orders\/[^/]+\/shipment$/.test(new URL(response.url()).pathname),
  )
  await page.getByRole('button', { name: 'Update Status & Notify', exact: true }).click()
  assert.equal((await update).status(), 204)
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  if (expectNext) await page.locator('.srm-track-status-grid').getByRole('button').first().waitFor()
  else
    await page
      .locator('.srm-track-status-grid')
      .getByRole('button')
      .count()
      .then((count) => assert.equal(count, 0))
}

const supplier = await browser.newPage({ viewport: { width: 1440, height: 950 } })
const buyer = await browser.newPage({ viewport: { width: 1440, height: 950 } })
const other = await browser.newPage({ viewport: { width: 1440, height: 950 } })
const warehouse = await browser.newPage({ viewport: { width: 1440, height: 950 } })
for (const page of [supplier, buyer, other, warehouse]) {
  page.setDefaultTimeout(15000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 500)
      errors.push(`${response.status()} ${new URL(response.url()).pathname}`)
  })
}

try {
  const supplierToken = await login(supplier, env.TEST_SUPPLIER)
  const navLabels = await supplier.locator('.portal-nav-label').allTextContents()
  assert.deepEqual(navLabels, nav, 'Existing Supplier sidebar labels and order are preserved.')
  const baseline = [
    'Supplier Portal',
    'Purchase Order',
    'Proposal',
    'History',
    'Order Tracking',
    'Chat',
    'Profile',
    'Settings',
  ]
  for (const [index, screen] of baseline.entries()) {
    await supplierPage(supplier, screen)
    await supplier.screenshot({
      path: `${screenshots}/${String(index + 1).padStart(2, '0')}-${screen.replaceAll(' ', '-').toLowerCase()}.png`,
      fullPage: true,
    })
    assert.equal(
      await supplier.evaluate(() => document.documentElement.scrollWidth),
      1440,
      `${screen} does not overflow the desktop viewport.`,
    )
  }
  assert.doesNotMatch(
    await supplier.locator('.sp-main').innerText(),
    /PO-2401|Fresh Milk 1L|LankaTrade Distributors/,
  )
  await supplierPage(supplier, 'Purchase Order')
  assert.match(await supplier.locator('.spo-page').innerText(), /No purchase orders|PO-/)

  const buyerToken = await login(buyer, env.TEST_BUYER)
  const otherToken = await login(other, env.TEST_OTHER_SUPPLIER)

  // Draft persistence, edit, preview-only behavior, submission and buyer-requested revision.
  await supplierPage(supplier, 'Proposal')
  const proposalPosts = []
  supplier.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname === '/api/supplier/proposals'
    )
      proposalPosts.push(request.postDataJSON())
  })
  await supplier.getByLabel('PRODUCT NAME *').fill(proposalName)
  await supplier.getByLabel('PRODUCT SKU').fill('BROWSER-MILK-PROPOSAL')
  await supplier.getByLabel('PRODUCT CATEGORY *').fill('Dairy')
  await supplier.getByLabel('UNIT OF MEASURE').fill('Bottle')
  await supplier.getByLabel('BRAND / MANUFACTURER').fill('Browser Supplier Foods')
  await supplier.getByLabel('COUNTRY OF ORIGIN').fill('Sri Lanka')
  await supplier.getByLabel('PRODUCT DESCRIPTION *').fill('Browser test proposal description.')
  await supplier.getByLabel('PROPOSED UNIT PRICE (LKR) *').fill(price)
  await supplier.getByLabel('MINIMUM ORDER QUANTITY *').fill('2')
  await supplier.getByLabel('AVAILABLE STOCK').fill('20')
  await supplier.getByLabel('LEAD TIME AFTER APPROVAL').fill('3 working days')
  await supplier.getByLabel('SHELF LIFE / STORAGE').fill('Keep chilled')
  await supplier.getByLabel('PRICE VALIDITY').fill('30 days')
  await supplier.getByLabel('MESSAGE TO PURCHASING MANAGER').fill('Initial proposal note.')
  await supplier.getByRole('combobox').last().selectOption(env.TEST_BUYER_ID)
  await supplier.getByRole('button', { name: 'Save Draft', exact: true }).click()
  await supplier.getByText('Draft saved. Reopen it in My Proposals to continue.').waitFor()
  await supplier.reload()
  await supplier.locator('.portal-sidebar').waitFor()
  await supplierPage(supplier, 'Proposal')
  const draftRow = supplier
    .locator('.srm-table-proposals .srm-table-row')
    .filter({ hasText: proposalName })
  await draftRow.getByRole('button', { name: /Details/ }).click()
  await supplier.getByRole('button', { name: 'Edit proposal', exact: true }).click()
  assert.equal(await supplier.getByLabel('PRODUCT NAME *').inputValue(), proposalName)
  assert.equal(
    await supplier.getByLabel('MESSAGE TO PURCHASING MANAGER').inputValue(),
    'Initial proposal note.',
  )
  const postCount = proposalPosts.length
  await supplier.getByRole('button', { name: 'Preview Proposal', exact: true }).click()
  await supplier.getByRole('heading', { name: 'Review proposal' }).waitFor()
  assert.equal(proposalPosts.length, postCount, 'Preview does not submit or save the proposal.')
  await supplier.getByRole('button', { name: 'Edit', exact: true }).click()
  await supplier.getByLabel('MESSAGE TO PURCHASING MANAGER').fill('Revised after buyer feedback.')
  await supplier.getByRole('button', { name: 'Submit to Purchasing Manager' }).click()
  await supplier.getByRole('button', { name: 'Confirm submission', exact: true }).click()
  await supplier.getByText('Proposal sent for review.').waitFor()
  await buyerPage(buyer, 'P07')
  const buyerProposal = buyer.locator('.sup-inbox details').filter({ hasText: proposalName })
  await buyerProposal.locator('summary').click()
  await buyerProposal.getByRole('combobox', { name: 'Decision' }).selectOption('Revision asked')
  await buyerProposal.locator('input[name=note]').fill('Please clarify the delivery lead time.')
  await buyerProposal.getByRole('button', { name: 'Send decision', exact: true }).click()
  await buyer.getByText('Update sent to the supplier.').waitFor()
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await supplier.locator('.srm-table-proposals').getByText('Revision asked').waitFor()
  const revisionRow = supplier
    .locator('.srm-table-proposals .srm-table-row')
    .filter({ hasText: proposalName })
  await revisionRow.getByRole('button', { name: /Details/ }).click()
  await supplier.getByText('Please clarify the delivery lead time.').waitFor()
  await supplier.getByRole('button', { name: 'Edit proposal', exact: true }).click()
  assert.equal(
    await supplier.getByLabel('MESSAGE TO PURCHASING MANAGER').inputValue(),
    'Revised after buyer feedback.',
  )
  await supplier.getByLabel('PROPOSED UNIT PRICE (LKR) *').fill('126.75')
  await supplier.getByRole('button', { name: 'Submit to Purchasing Manager' }).click()
  await supplier.getByRole('button', { name: 'Confirm submission', exact: true }).click()
  await supplier.getByText('Proposal sent for review.').waitFor()
  await buyer.getByRole('button', { name: 'Refresh', exact: true }).click()
  const revisedProposal = buyer.locator('.sup-inbox details').filter({ hasText: proposalName })
  await revisedProposal.getByRole('combobox', { name: 'Decision' }).selectOption('Approved')
  await revisedProposal.locator('input[name=note]').fill('Approved for catalog evaluation.')
  await revisedProposal.getByRole('button', { name: 'Send decision', exact: true }).click()
  await buyer.getByText('Update sent to the supplier.').waitFor()
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await supplier.locator('.srm-table-proposals').getByText('Approved').waitFor()
  const staleProposal = await supplier.request.post(`${api.origin}/api/supplier/proposals`, {
    headers: { Authorization: `Bearer ${supplierToken}` },
    data: proposalPosts.at(-1),
  })
  assert.equal(staleProposal.status(), 409, await staleProposal.text())

  // Required/numeric client validation and the existing rejection decision path.
  await supplierPage(supplier, 'Proposal')
  const proposalNameField = supplier.getByLabel('PRODUCT NAME *')
  const proposalPriceField = supplier.getByLabel('PROPOSED UNIT PRICE (LKR) *')
  await proposalNameField.fill('')
  assert.equal(await proposalNameField.evaluate((input) => input.checkValidity()), false)
  await proposalNameField.fill('Browser Rejected Proposal')
  await supplier.getByLabel('PRODUCT CATEGORY *').fill('Dairy')
  await supplier
    .getByLabel('PRODUCT DESCRIPTION *')
    .fill('Proposal used to verify the existing rejection workflow.')
  await proposalPriceField.fill('-1')
  assert.equal(await proposalPriceField.evaluate((input) => input.checkValidity()), false)
  await proposalPriceField.fill(price)
  await supplier.getByLabel('MINIMUM ORDER QUANTITY *').fill('1')
  await supplier
    .locator('.srm-page.srm-proposals')
    .getByRole('combobox')
    .last()
    .selectOption(env.TEST_BUYER_ID)
  await supplier
    .getByLabel('MESSAGE TO PURCHASING MANAGER')
    .fill('Please review this rejection scenario.')
  await supplier.getByRole('button', { name: 'Submit to Purchasing Manager' }).click()
  await supplier.getByRole('button', { name: 'Confirm submission', exact: true }).click()
  await supplier.getByText('Proposal sent for review.').waitFor()
  await buyerPage(buyer, 'P07')
  await buyer.locator('.p-filter-bar').getByRole('button', { name: 'Refresh', exact: true }).click()
  const rejectedProposal = buyer
    .locator('.sup-inbox details')
    .filter({ hasText: 'Browser Rejected Proposal' })
    .first()
  await rejectedProposal.locator('summary').click()
  await rejectedProposal.getByRole('combobox', { name: 'Decision' }).selectOption('Rejected')
  await rejectedProposal
    .locator('input[name=note]')
    .fill('The proposed item does not meet the current catalog needs.')
  await rejectedProposal.getByRole('button', { name: 'Send decision', exact: true }).click()
  await buyer.getByText('Update sent to the supplier.').waitFor()
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await supplier.locator('.srm-table-proposals').getByText('Rejected', { exact: true }).waitFor()
  const rejectedRow = supplier
    .locator('.srm-table-proposals .srm-table-row')
    .filter({ hasText: 'Browser Rejected Proposal' })
  await rejectedRow.getByRole('button', { name: /Details/ }).click()
  await supplier.getByText('The proposed item does not meet the current catalog needs.').waitFor()
  await supplier.getByRole('button', { name: 'Close popup' }).click()

  // Structured catalogue proposal lines retain the canonical SKU through refresh and buyer review.
  await supplierPage(supplier, 'Proposal')
  await supplier.getByLabel('PROPOSAL TYPE').selectOption('catalogue')
  await supplier.getByLabel('PRODUCT SKU *').selectOption(env.TEST_SKU_ID)
  await supplier.getByLabel('PROPOSED ORDER QUANTITY *').fill('10')
  await supplier.getByLabel('PROPOSED UNIT PRICE (LKR) *').fill(price)
  await supplier.getByLabel('MINIMUM ORDER QUANTITY *').fill('2')
  await supplier.getByLabel('AVAILABLE STOCK (OPTIONAL)').fill('8.250')
  await supplier.getByRole('button', { name: 'Add catalogue line', exact: true }).click()
  await supplier.getByText('Proposed order quantity: 10').waitFor()
  await supplier
    .getByLabel('MESSAGE TO PURCHASING MANAGER')
    .fill('Review this existing catalogue SKU proposal.')
  await supplier
    .locator('.srm-page.srm-proposals')
    .getByRole('combobox')
    .last()
    .selectOption(env.TEST_BUYER_ID)
  await supplier.getByRole('button', { name: 'Save Draft', exact: true }).click()
  await supplier.getByText('Draft saved. Reopen it in My Proposals to continue.').waitFor()
  await supplier.reload()
  await supplier.locator('.portal-sidebar').waitFor()
  await supplierPage(supplier, 'Proposal')
  const catalogueDraft = supplier
    .locator('.srm-table-proposals .srm-table-row')
    .filter({ hasText: 'Browser Milk' })
    .first()
  await catalogueDraft.getByRole('button', { name: /Details/ }).click()
  await supplier.getByText('PROP-', { exact: false }).first().waitFor()
  await supplier.getByRole('button', { name: 'Edit proposal', exact: true }).click()
  await supplier.getByText('Proposed order quantity: 10').waitFor()
  await supplier.getByRole('button', { name: 'Submit to Purchasing Manager' }).click()
  await supplier.getByRole('button', { name: 'Confirm submission', exact: true }).click()
  await supplier.getByText('Proposal sent for review.').waitFor()
  await buyerPage(buyer, 'P07')
  await buyer.locator('.p-filter-bar').getByRole('button', { name: 'Refresh', exact: true }).click()
  const catalogueProposal = buyer
    .locator('.sup-inbox details')
    .filter({ hasText: 'Browser Milk' })
    .first()
  await catalogueProposal.locator('summary').click()
  await catalogueProposal.getByText(/BROWSER-MILK/).waitFor()
  await catalogueProposal.getByText('Proposed order quantity: 10').waitFor()
  await catalogueProposal.getByText('Minimum order quantity: 2').waitFor()
  await catalogueProposal.getByText('Available stock: 8.25').waitFor()
  await catalogueProposal.getByRole('combobox', { name: 'Decision' }).selectOption('Approved')
  await catalogueProposal
    .locator('input[name=note]')
    .fill('Canonical SKU and proposal line reviewed.')
  await catalogueProposal.getByRole('button', { name: 'Send decision', exact: true }).click()
  await buyer.getByText('Update sent to the supplier.').waitFor()
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await supplier.locator('.srm-table-proposals').getByText('Approved', { exact: true }).waitFor()

  // Purchasing creates and issues two real POs in its existing UI; Supplier responds and tracks them.
  const firstReference = await createAndIssueDraft(buyer, 3)
  await respondToOrder(supplier, firstReference)
  const acceptedWorkspace = await supplierWorkspace(supplier, supplierToken)
  const acceptedOrder = acceptedWorkspace.orders.find((order) => order.reference === firstReference)
  assert.ok(acceptedOrder)
  const invalidResponse = await supplier.request.post(
    `${api.origin}/api/supplier/orders/${acceptedOrder.id}/response`,
    {
      headers: { Authorization: `Bearer ${supplierToken}` },
      data: {
        version: acceptedOrder.version,
        status: 'Received',
        note: 'Unsupported Supplier response.',
      },
    },
  )
  assert.equal(invalidResponse.status(), 400)
  const staleResponse = await supplier.request.post(
    `${api.origin}/api/supplier/orders/${acceptedOrder.id}/response`,
    {
      headers: { Authorization: `Bearer ${supplierToken}` },
      data: {
        version: acceptedOrder.version - 1,
        status: 'On hold',
        note: 'Stale response attempt.',
      },
    },
  )
  assert.equal(staleResponse.status(), 409)

  for (const decision of ['Needs clarification', 'On hold', 'Unable to fulfil']) {
    const reference = await createAndIssueDraft(buyer, 1)
    await respondToOrder(supplier, reference, decision)
    const workspace = await supplierWorkspace(supplier, supplierToken)
    const order = workspace.orders.find((item) => item.reference === reference)
    assert.equal(order?.response, decision)
    const invalid = await supplier.request.post(
      `${api.origin}/api/supplier/orders/${order.id}/response`,
      {
        headers: { Authorization: `Bearer ${supplierToken}` },
        data: {
          version: order.version,
          status: 'Received',
          note: 'Invalid Supplier response state.',
        },
      },
    )
    assert.equal(invalid.status(), 400)
    const stale = await supplier.request.post(
      `${api.origin}/api/supplier/orders/${order.id}/response`,
      {
        headers: { Authorization: `Bearer ${supplierToken}` },
        data: { version: order.version - 1, status: 'Accepted', note: 'Stale response attempt.' },
      },
    )
    assert.equal(stale.status(), 409)
  }

  await supplierPage(supplier, 'Order Tracking')
  const beforeReceiptRow = supplier
    .locator('.srm-table-invoice .srm-table-row')
    .filter({ hasText: firstReference })
  await beforeReceiptRow.getByRole('button', { name: /Review/ }).click()
  assert.equal(
    await supplier.getByRole('button', { name: 'Send invoice to Purchasing', exact: true }).count(),
    0,
    'An order with no complete Warehouse receipt is not invoice eligible.',
  )
  assert.equal(
    await supplier.getByRole('button', { name: 'Issue delivery note', exact: true }).count(),
    1,
    'An accepted issued order can create a delivery note before Warehouse receipt.',
  )
  await supplier.getByRole('button', { name: 'Issue delivery note', exact: true }).click()
  await supplier.getByText(/delivery note issued/i).waitFor()
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await supplierPage(supplier, 'Order Tracking')
  const deliveryNoteRow = supplier
    .locator('.srm-table-invoice .srm-table-row')
    .filter({ hasText: firstReference })
  await deliveryNoteRow.getByRole('button', { name: /Review/ }).click()
  const deliveryNotePrint = supplier
    .getByRole('button', { name: 'Print / Save PDF', exact: true })
    .first()
  await deliveryNotePrint.waitFor()
  await deliveryNotePrint.click()
  const deliveryNoteFrame = supplier.locator(
    'iframe[title^="Delivery Note "][title$=" print view"]',
  )
  await deliveryNoteFrame.waitFor({ state: 'attached' })
  assert.match(
    await deliveryNoteFrame.evaluate((frame) => frame.contentDocument?.body.innerText ?? ''),
    /Delivery note.*DN-|Warehouse receipt/i,
  )
  await deliveryNoteFrame.evaluate((frame) => frame.remove())
  await supplier.getByRole('button', { name: 'Close popup' }).click()
  await updateShipment(supplier, 'Dispatched')
  for (const status of [
    'In Transit',
    'Delayed',
    'In Transit',
    'Out for Delivery',
    'Delivery Attempted',
  ])
    await updateShipment(supplier, status)
  await updateShipment(supplier, 'Arrived at Warehouse', false)
  const beforeReceiptWorkspace = await supplierWorkspace(supplier, supplierToken)
  assert.equal(
    beforeReceiptWorkspace.orders.find((order) => order.reference === firstReference).receipts
      .length,
    0,
    'Supplier shipment reports do not create Warehouse receipt records.',
  )
  assert.deepEqual(issuedReferences.length, 4)

  // Warehouse confirmation uses the real authorized API action and the same isolated database.
  const warehouseToken = await login(warehouse, env.TEST_WAREHOUSE_MANAGER)

  const receive = async (reference, receivedQty) => {
    const response = await warehouse.request.post(
      `${api.origin}/api/warehouse/inbound-orders/receive`,
      {
        headers: { Authorization: `Bearer ${warehouseToken}` },
        data: {
          linkedReference: reference,
          supplierName: env.TEST_SUPPLIER,
          lines: [
            {
              sku: 'BROWSER-MILK',
              productName: 'Browser Milk',
              orderedQty: receivedQty,
              receivedQty,
            },
          ],
        },
      },
    )
    assert.equal(response.status(), 200, await response.text())
  }
  await receive(firstReference, 1)
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await supplierPage(supplier, 'Order Tracking')
  const partialInvoiceRow = supplier
    .locator('.srm-table-invoice .srm-table-row')
    .filter({ hasText: firstReference })
  await partialInvoiceRow.getByRole('button', { name: /Review/ }).click()
  assert.equal(
    await supplier.getByRole('button', { name: 'Send invoice to Purchasing', exact: true }).count(),
    0,
    'A partial Warehouse receipt does not enable invoice issuance.',
  )
  await supplier.getByRole('button', { name: 'Close popup' }).click()
  await receive(firstReference, 2)
  const duplicateReceipt = await warehouse.request.post(
    `${api.origin}/api/warehouse/inbound-orders/receive`,
    {
      headers: { Authorization: `Bearer ${warehouseToken}` },
      data: {
        linkedReference: firstReference,
        supplierName: env.TEST_SUPPLIER,
        lines: [
          { sku: 'BROWSER-MILK', productName: 'Browser Milk', orderedQty: 3, receivedQty: 1 },
        ],
      },
    },
  )
  assert.equal(duplicateReceipt.status(), 400)
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await supplierPage(supplier, 'Purchase Order')
  const firstOrderRow = supplier
    .locator('.spo-orders-table .spo-table-row')
    .filter({ hasText: firstReference })
  await firstOrderRow.getByRole('button', { name: /View details/ }).click()
  await supplier
    .getByRole('heading', { name: new RegExp(`Order Details.*${firstReference}`) })
    .waitFor()
  await supplier.getByRole('button', { name: 'Close popup' }).click()
  const receivedRows = await supplier
    .locator('.spo-delivery-table .spo-table-row')
    .filter({ hasText: firstReference })
    .allTextContents()
  assert.equal(
    receivedRows.length,
    2,
    'Separate partial and full Warehouse receipt records appear in the Supplier delivery table.',
  )
  assert.match(receivedRows.join(' '), /1 units?/)
  assert.match(receivedRows.join(' '), /2 units?/)
  const receiptRows = supplier
    .locator('.spo-delivery-table .spo-table-row')
    .filter({ hasText: firstReference })
  for (let i = 0; i < (await receiptRows.count()); i++) {
    const row = receiptRows.nth(i)
    const quantity = (await row.locator(':scope > div').nth(2).innerText()).match(
      /(\d+) units/,
    )?.[1]
    assert.ok(quantity, 'Receipt row displays its received quantity.')
    await row.getByRole('button', { name: 'Details', exact: true }).click()
    await supplier.getByRole('heading', { name: 'Warehouse receipt', exact: true }).waitFor()
    const receivedDetail = supplier
      .locator('.spo-modal-fields .spo-modal-field')
      .filter({ hasText: 'RECEIVED' })
    assert.match(await receivedDetail.innerText(), new RegExp(`RECEIVED\\s+${quantity}`))
    await supplier.getByRole('button', { name: 'Close popup' }).click()
  }
  await supplierPage(supplier, 'Order Tracking')
  const firstInvoiceRow = supplier
    .locator('.srm-table-invoice .srm-table-row')
    .filter({ hasText: firstReference })
  await firstInvoiceRow.getByRole('button', { name: /Review/ }).click()
  let invoiceReplayBody
  let invoiceReplayUrl
  const invoiceRequest = (request) => {
    if (
      request.method() === 'POST' &&
      /^\/api\/supplier\/orders\/[^/]+\/invoice$/.test(new URL(request.url()).pathname)
    ) {
      invoiceReplayUrl = request.url()
      invoiceReplayBody = request.postDataJSON()
    }
  }
  supplier.on('request', invoiceRequest)
  await supplier.getByRole('button', { name: 'Send invoice to Purchasing', exact: true }).click()
  await supplier
    .getByRole('heading', { name: `Confirm invoice for ${firstReference}`, exact: true })
    .waitFor()
  await supplier.getByRole('button', { name: 'Confirm & Send', exact: true }).click()
  await supplier.getByText('Invoice issued', { exact: false }).waitFor()
  supplier.off('request', invoiceRequest)
  assert.ok(
    invoiceReplayUrl && invoiceReplayBody,
    'Captured the actual supplier invoice request for idempotency replay.',
  )
  const invoiceReplay = await supplier.request.post(invoiceReplayUrl, {
    headers: { Authorization: `Bearer ${supplierToken}` },
    data: invoiceReplayBody,
  })
  assert.equal(invoiceReplay.status(), 409, await invoiceReplay.text())
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await firstInvoiceRow.getByText('Sent', { exact: true }).waitFor()
  await firstInvoiceRow.getByRole('button', { name: /Review/ }).click()
  const printButton = supplier
    .locator('.sup-invoice')
    .nth(1)
    .getByRole('button', { name: 'Print / Save PDF', exact: true })
  await printButton.waitFor()
  assert.equal(await printButton.isVisible(), true)
  await printButton.click()
  const printFrame = supplier.locator('iframe[title^="Invoice INV-"][title$=" print view"]')
  await printFrame.waitFor({ state: 'attached' })
  const invoicePrintText = await printFrame.evaluate(
    (frame) => frame.contentDocument?.body.innerText ?? '',
  )
  assert.match(invoicePrintText, /Invoice|Total/)
  assert.match(invoicePrintText, new RegExp(`PURCHASE ORDER[\\s\\S]*${firstReference}`))
  await printFrame.evaluate((frame) => frame.remove())
  await supplier.getByRole('button', { name: 'Close popup' }).click()

  // Second issued PO provides a return case without changing the first invoice's eligibility.
  const secondReference = await createAndIssueDraft(buyer, 2)
  await respondToOrder(supplier, secondReference)
  await receive(secondReference, 2)
  const receiptLines = await warehouse.request.get(
    `${api.origin}/api/warehouse/supplier-returns/receipts`,
    { headers: { Authorization: `Bearer ${warehouseToken}` } },
  )
  assert.equal(receiptLines.status(), 200)
  const returnable = (await receiptLines.json()).find((line) => line.reference === secondReference)
  assert.ok(returnable)
  const returned = await warehouse.request.post(`${api.origin}/api/warehouse/supplier-returns`, {
    headers: { Authorization: `Bearer ${warehouseToken}` },
    data: {
      receiptLineId: returnable.receiptLineId,
      quantity: 1,
      reason: 'Damaged',
      note: 'Browser test damage report.',
    },
  })
  assert.equal(returned.status(), 204)
  const supplierReturnAccess = await warehouse.request.get(`${api.origin}/api/supplier/workspace`, {
    headers: { Authorization: `Bearer ${warehouseToken}` },
  })
  assert.equal(supplierReturnAccess.status(), 403)
  const otherSupplierWorkspace = await other.request.get(`${api.origin}/api/supplier/workspace`, {
    headers: { Authorization: `Bearer ${otherToken}` },
  })
  assert.equal(otherSupplierWorkspace.status(), 200)
  assert.deepEqual(
    (await otherSupplierWorkspace.json()).orders,
    [],
    "A second Supplier account cannot see another supplier's orders.",
  )
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await supplierPage(supplier, 'Purchase Order')
  await supplier
    .locator('.spo-returns-table')
    .getByText('Browser test damage report.')
    .first()
    .waitFor()
  assert.match(await supplier.locator('.spo-returns-table').innerText(), /Damaged|REPORTED ON/)
  const returnRow = supplier
    .locator('.spo-returns-table .spo-table-row')
    .filter({ hasText: 'Browser test damage report.' })
  await returnRow.getByRole('button', { name: 'View return', exact: true }).click()
  await supplier.getByRole('heading', { name: 'Warehouse return', exact: true }).waitFor()
  await supplier.getByText('Browser test damage report.').last().waitFor()
  await supplier.getByRole('button', { name: 'Close popup' }).click()
  await supplierPage(supplier, 'History')
  await supplier.getByText('Browser test damage report.').first().waitFor()
  await supplier.getByText(secondReference).first().waitFor()
  for (const section of [
    'Recent Supplier Activity',
    'Purchase Order History',
    'Product Proposal History',
    'Warehouse Delivery History',
    'Warehouse Return History',
  ])
    await supplier.getByRole('heading', { name: section, exact: true }).waitFor()
  const historyTables = supplier.locator('.srm-table-simple4')
  await historyTables.nth(0).getByText(firstReference, { exact: false }).waitFor()
  await historyTables.nth(1).getByText(proposalName, { exact: false }).waitFor()
  assert.equal(
    await historyTables.nth(2).getByText(firstReference, { exact: false }).count(),
    2,
    'Both separately persisted receipt records appear in Warehouse Delivery History.',
  )
  await historyTables.nth(3).getByText('Browser test damage report.', { exact: false }).waitFor()
  await supplier
    .locator('.sp-live-status')
    .getByRole('button', { name: 'Refresh', exact: true })
    .click()
  await supplier.getByText(secondReference).first().waitFor()

  // Offers use a canonical SKU, immutable revisions and Purchasing's existing comparison screen.
  await supplierPage(supplier, 'Proposal')
  await supplier.getByRole('button', { name: 'My Product Offers', exact: true }).click()
  await supplier.getByLabel('PRODUCT SKU *').selectOption(env.TEST_SKU_ID)
  await supplier.getByLabel('UNIT PRICE (LKR) *').fill('98.25')
  await supplier.getByLabel('AVAILABLE QUANTITY').fill('50')
  // datetime-local has minute precision, so allow enough margin for its minute rounding.
  const expiry = new Date(Date.now() + 90_000)
  const localExpiry = new Date(expiry.getTime() - expiry.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16)
  await supplier.getByLabel('OFFER EXPIRY (YOUR LOCAL TIME)').fill(localExpiry)
  await supplier.getByRole('button', { name: 'Publish offer', exact: true }).click()
  await supplier
    .getByText('Offer published.')
    .waitFor({ timeout: 7000 })
    .catch(async () => {
      assert.fail(
        `Offer publishing returned no success message. Current offer form: ${await supplier.locator('.srm-page.srm-supplier-offers').innerText()}`,
      )
    })
  await buyerPage(buyer, 'P06')
  let buyerOfferRow = buyer
    .locator('.p-supplier-offers-table tbody tr')
    .filter({ hasText: 'BROWSER-MILK' })
  await buyerOfferRow.waitFor()
  await buyerOfferRow.getByText('98.25', { exact: false }).waitFor()
  const buyerOfferSearch = buyer
    .locator('.p-quotation-fields')
    .getByPlaceholder('Supplier, SKU, or product')
  await buyerOfferSearch.fill('BROWSER-MILK')
  assert.equal(
    await buyer
      .locator('.p-supplier-offers-table tbody tr')
      .filter({ hasText: 'BROWSER-MILK' })
      .count(),
    1,
  )
  assert.equal(
    await buyer
      .getByRole('navigation', { name: 'Supplier offer pages' })
      .getByRole('button', { name: 'Previous' })
      .isDisabled(),
    true,
    'Single-page Purchasing comparison disables the Previous boundary.',
  )
  assert.equal(
    await buyer
      .getByRole('navigation', { name: 'Supplier offer pages' })
      .getByRole('button', { name: 'Next' })
      .isDisabled(),
    true,
    'Single-page Purchasing comparison disables both pagination boundaries.',
  )
  await buyerOfferSearch.fill('NO-SUCH-OFFER')
  await buyer
    .getByText('No active, unexpired Supplier offers match these filters.', { exact: true })
    .waitFor()
  await buyerOfferSearch.fill('BROWSER-MILK')
  await supplier.getByRole('button', { name: 'Refresh', exact: true }).click()
  await supplierPage(supplier, 'Proposal')
  await supplier.getByRole('button', { name: 'My Product Offers', exact: true }).click()
  const offerRow = supplier
    .locator('.srm-table-offers .srm-table-row')
    .filter({ hasText: 'BROWSER-MILK' })
  await offerRow.getByRole('button', { name: 'Edit', exact: true }).click()
  await supplier.getByLabel('UNIT PRICE (LKR) *').fill('99.75')
  await supplier.getByLabel('AVAILABLE QUANTITY').fill('40')
  await supplier.getByRole('button', { name: 'Save offer', exact: true }).click()
  await supplier.getByText('Offer updated.').waitFor()
  await offerRow.getByRole('button', { name: 'History', exact: true }).click()
  await supplier.getByText(/Revision 1 .*Historical revision.*Recorded status: Active/).waitFor()
  await supplier.getByText(/Revision 2 .*Current revision.*Recorded status: Active/).waitFor()
  await supplier.getByRole('button', { name: 'Close popup' }).click()
  await buyerPage(buyer, 'P05')
  await buyerPage(buyer, 'P06')
  buyerOfferRow = buyer
    .locator('.p-supplier-offers-table tbody tr')
    .filter({ hasText: 'BROWSER-MILK' })
  await buyerOfferRow.getByText('99.75', { exact: false }).waitFor()
  const offerExpiryMs = new Date(localExpiry).getTime()
  await supplier.waitForTimeout(Math.max(0, offerExpiryMs - Date.now() + 2000))
  await supplier.reload()
  await supplier.locator('.portal-sidebar').waitFor()
  await supplierPage(supplier, 'Proposal')
  await supplier.getByRole('button', { name: 'My Product Offers', exact: true }).click()
  await supplier.getByLabel('OFFER STATUS').selectOption('Expired')
  await supplier.locator('.srm-table-offers').getByText('Expired', { exact: true }).waitFor()
  assert.equal(
    await supplier
      .locator('.srm-offer-pagination')
      .getByRole('button', { name: 'Previous' })
      .isDisabled(),
    true,
  )
  assert.equal(
    await supplier
      .locator('.srm-offer-pagination')
      .getByRole('button', { name: 'Next' })
      .isDisabled(),
    true,
    'Single-page Supplier offer list disables both pagination boundaries.',
  )
  await supplier.getByPlaceholder('Product name or canonical SKU').fill('BROWSER-MILK')
  assert.equal(
    await supplier
      .locator('.srm-table-offers .srm-table-row')
      .filter({ hasText: 'BROWSER-MILK' })
      .count(),
    1,
  )
  await supplier.getByPlaceholder('Product name or canonical SKU').fill('NO-SUCH-OFFER')
  await supplier.getByText('No product offers match this filter.', { exact: true }).waitFor()
  await supplier.getByPlaceholder('Product name or canonical SKU').fill('BROWSER-MILK')
  await supplier
    .locator('.srm-table-offers .srm-table-row')
    .filter({ hasText: 'BROWSER-MILK' })
    .getByRole('button', { name: 'Withdraw', exact: true })
    .click()
  await supplier.getByRole('button', { name: 'Confirm withdrawal', exact: true }).click()
  await supplier.getByText('Offer withdrawn.').waitFor()
  await buyerPage(buyer, 'P05')
  await buyerPage(buyer, 'P06')
  await buyer
    .getByText('No active, unexpired Supplier offers match these filters.', { exact: true })
    .waitFor()

  // Search, notification dismissal, shared chat, profile, settings and responsive chrome.
  await supplierPage(supplier, 'Supplier Portal')
  const dashWorkspace = await supplierWorkspace(supplier, supplierToken)
  const metricValue = async (label) =>
    supplier.locator('.sp-figma-kpi').filter({ hasText: label }).locator('strong').innerText()
  assert.equal(
    await metricValue('OPEN PURCHASE ORDERS'),
    String(
      dashWorkspace.orders.filter(
        (order) => !order.received && order.response !== 'Unable to fulfil',
      ).length,
    ).padStart(2, '0'),
  )
  assert.equal(
    await metricValue('AWAITING RESPONSE'),
    String(
      dashWorkspace.orders.filter((order) => order.response === 'Awaiting reply').length,
    ).padStart(2, '0'),
  )
  assert.equal(
    await metricValue('ACTIVE PROPOSALS'),
    String(
      dashWorkspace.proposals.filter((proposal) =>
        ['Pending review', 'Revision asked'].includes(proposal.status),
      ).length,
    ).padStart(2, '0'),
  )
  assert.equal(
    await metricValue('DELIVERIES'),
    String(
      dashWorkspace.orders.filter((order) => order.shipment || order.receipts.length).length,
    ).padStart(2, '0'),
  )
  await supplier
    .locator('.sp-live-status')
    .getByRole('button', { name: 'Refresh', exact: true })
    .click()
  await supplier
    .locator('.sp-quick-card')
    .getByRole('button', { name: /Review Purchase Orders/ })
    .click()
  await supplier.locator('.spo-page').waitFor()
  await supplierPage(supplier, 'Supplier Portal')
  await supplier
    .locator('.sp-quick-card')
    .getByRole('button', { name: /Create a Proposal/ })
    .click()
  await supplier.locator('.srm-page.srm-proposals').waitFor()
  await supplierPage(supplier, 'Supplier Portal')
  await supplier
    .locator('.sp-quick-card')
    .getByRole('button', { name: /Track an Order/ })
    .click()
  await supplier.locator('.srm-page.srm-tracking').waitFor()
  await supplierPage(supplier, 'Supplier Portal')
  await supplier
    .locator('.sp-orders-card')
    .getByRole('button', { name: /VIEW ALL/ })
    .click()
  await supplier.locator('.spo-page').waitFor()
  await supplierPage(supplier, 'Supplier Portal')
  const notificationButton = supplier.locator('button.portal-bell')
  const initialNotificationCount = Number(
    (await notificationButton.getAttribute('aria-label')).match(/\((\d+) updates\)/)?.[1] ?? 0,
  )
  await notificationButton.click()
  await supplier.getByRole('dialog', { name: 'Notifications' }).waitFor()
  const notificationRows = supplier.locator('.portal-notification-item')
  const visibleNotifications = await notificationRows.count()
  if (visibleNotifications) {
    const dismissButton = notificationRows.locator('button.portal-notification-dismiss').first()
    if (await dismissButton.count()) {
      const dismiss = dismissButton.locator('xpath=..')
      const title = (await dismiss.locator('strong').innerText()).trim()
      const dismissed = supplier.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          /\/api\/supplier\/notifications\/[^/]+\/dismiss$/.test(new URL(response.url()).pathname),
      )
      await supplier.getByRole('button', { name: `Dismiss ${title}` }).click()
      assert.equal((await dismissed).status(), 204)
      await supplier.getByRole('button', { name: 'Close notifications' }).click()
      await supplier.getByRole('button', { name: /Refresh/ }).click()
      await notificationButton.click()
      await supplier.getByRole('dialog', { name: 'Notifications' }).waitFor()
      assert.equal(
        await supplier.locator('.portal-notification-item').filter({ hasText: title }).count(),
        0,
        'Dismissed Supplier event is no longer listed after the persisted workspace refresh.',
      )
      await supplier.getByRole('button', { name: 'Close notifications' }).click()
      const refreshedCount = Number(
        (await notificationButton.getAttribute('aria-label')).match(/\((\d+) updates\)/)?.[1] ?? 0,
      )
      assert.ok(
        refreshedCount < initialNotificationCount,
        'Dismissing a Supplier event reduces the displayed notification count after refresh.',
      )
    }
  }
  await supplierPage(supplier, 'Chat')
  await supplier
    .getByRole('button', { name: /New Private Chat|Start conversation/ })
    .first()
    .click()
  const startChat = supplier.locator('.sp-chat-dialog')
  if (await startChat.count()) {
    await startChat.getByPlaceholder('Search username or display name...').fill(env.TEST_BUYER)
    await startChat.getByText(env.TEST_BUYER, { exact: false }).first().click()
    await startChat.getByRole('button', { name: /Start/ }).click()
  }
  const composer = supplier.locator('.sp-chat-composer input')
  await composer.waitFor()
  await composer.fill('Supplier browser acceptance message.')
  await composer.press('Enter')
  await supplier
    .getByRole('region', { name: /Conversation with/ })
    .getByText('Supplier browser acceptance message.')
    .waitFor()
  await supplier.locator('button[aria-label="Clear chat"]').click()
  await supplier
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Clear chat', exact: true })
    .click()
  await supplier
    .getByRole('region', { name: /Conversation with/ })
    .getByText('Supplier browser acceptance message.')
    .waitFor({ state: 'detached' })
  await composer.fill('Supplier browser acceptance message after clear.')
  await composer.press('Enter')
  await supplier
    .getByRole('region', { name: /Conversation with/ })
    .getByText('Supplier browser acceptance message after clear.')
    .waitFor()
  await supplierPage(supplier, 'Supplier Portal')
  const buyerConversationsResponse = await buyer.request.get(
    `${api.origin}/api/chat/conversations`,
    {
      headers: { Authorization: `Bearer ${buyerToken}` },
    },
  )
  assert.equal(buyerConversationsResponse.status(), 200)
  const buyerConversation = (await buyerConversationsResponse.json()).find(
    (conversation) => conversation.contactId === env.TEST_SUPPLIER,
  )
  assert.ok(
    buyerConversation,
    'Purchasing Manager sees the Supplier private chat created through the UI.',
  )
  const buyerReply = await buyer.request.post(
    `${api.origin}/api/chat/conversations/${buyerConversation.id}/messages`,
    {
      headers: { Authorization: `Bearer ${buyerToken}` },
      data: {
        clientMessageId: crypto.randomUUID(),
        body: 'Purchasing Manager browser reply received.',
      },
    },
  )
  assert.equal(buyerReply.status(), 201, await buyerReply.text())
  await supplier.locator('button.portal-bell').click()
  await supplier
    .getByRole('dialog', { name: 'Notifications' })
    .getByText('Unread chat messages', { exact: true })
    .waitFor({ timeout: 15000 })
  const unreadCount = Number(
    (await supplier.locator('button.portal-bell').getAttribute('aria-label')).match(
      /\((\d+) updates\)/,
    )?.[1] ?? 0,
  )
  await supplier
    .getByRole('dialog', { name: 'Notifications' })
    .getByRole('button', { name: 'Open Chat', exact: true })
    .click()
  await supplier
    .getByRole('region', { name: /Conversation with/ })
    .getByText('Purchasing Manager browser reply received.')
    .waitFor()
  let readCount = unreadCount
  for (let attempt = 0; attempt < 30 && readCount >= unreadCount; attempt++) {
    await supplier.waitForTimeout(250)
    readCount = Number(
      (await supplier.locator('button.portal-bell').getAttribute('aria-label')).match(
        /\((\d+) updates\)/,
      )?.[1] ?? 0,
    )
  }
  assert.ok(
    readCount < unreadCount,
    'Opening the conversation marks the received message read and removes its unread count.',
  )
  await supplierPage(supplier, 'Profile')
  await supplier.getByLabel('Display name').fill('Supplier Browser Updated')
  await supplier.getByRole('button', { name: 'Save Changes', exact: true }).click()
  await supplier
    .getByRole('status')
    .filter({ hasText: /saved|updated/i })
    .waitFor()
  await logout(supplier)
  await login(supplier, env.TEST_SUPPLIER)
  await supplierPage(supplier, 'Profile')
  assert.equal(
    await supplier.getByLabel('Display name').inputValue(),
    'Supplier Browser Updated',
    'Profile data persists across logout and login.',
  )
  await supplierPage(supplier, 'Settings')
  await supplier.getByRole('button', { name: /Dark/ }).click()
  await supplier.locator('.portal-chrome--dark').waitFor()
  await supplier.getByText('Workspace preferences', { exact: true }).click()
  const notificationSwitch = supplier.locator('.av-settings-notifications input[type="checkbox"]')
  let preferenceResponse = supplier.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      new URL(response.url()).pathname === '/api/supplier/profile',
  )
  await notificationSwitch.click()
  assert.equal((await preferenceResponse).ok(), true)
  await supplier.reload()
  await supplier.locator('.portal-sidebar').waitFor()
  await supplierPage(supplier, 'Settings')
  await supplier.getByText('Workspace preferences', { exact: true }).click()
  await notificationSwitch.waitFor()
  assert.equal(
    await notificationSwitch.isChecked(),
    false,
    'Notification preference persists after reload.',
  )
  preferenceResponse = supplier.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      new URL(response.url()).pathname === '/api/supplier/profile',
  )
  await notificationSwitch.click()
  assert.equal((await preferenceResponse).ok(), true)
  await supplier.reload()
  await supplier.locator('.portal-sidebar').waitFor()
  await supplierPage(supplier, 'Settings')
  await supplier.getByText('Workspace preferences', { exact: true }).click()
  await notificationSwitch.waitFor()
  assert.equal(
    await notificationSwitch.isChecked(),
    true,
    'Notification preference can be restored and persists.',
  )
  const verificationSent = supplier.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/auth/email-verification/me/send',
  )
  await supplier.getByRole('button', { name: 'Send Verification Code', exact: true }).click()
  assert.equal((await verificationSent).status(), 200)
  const verificationCode = await readMailbox(env.TEST_MAILBOX_FILE)
  assert.match(verificationCode, /^\d{6}$/)
  await supplier.getByLabel('Six-digit verification code').fill(verificationCode)
  const verificationResult = supplier.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/auth/email-verification/me/verify',
  )
  await supplier.getByRole('button', { name: 'Verify Email', exact: true }).click()
  const verifiedResponse = await verificationResult
  assert.equal(verifiedResponse.status(), 200, await verifiedResponse.text())
  await supplier.locator('.sp-email-badge').filter({ hasText: 'Email Verified' }).waitFor()
  const newPassword = `${env.TEST_PASSWORD}A9!`
  await supplier.getByRole('textbox', { name: 'Current password' }).fill(env.TEST_PASSWORD)
  await supplier.getByRole('textbox', { name: 'New password', exact: true }).fill(newPassword)
  await supplier.getByRole('textbox', { name: 'Confirm new password' }).fill(newPassword)
  const passwordChanged = supplier.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/auth/change-password',
  )
  await supplier.getByRole('button', { name: 'Update password', exact: true }).click()
  const passwordResponse = await passwordChanged
  assert.equal(passwordResponse.status(), 204, await passwordResponse.text())
  await supplier
    .getByText('Password changed. Sign in with your new password.', { exact: true })
    .waitFor()
  await supplier.waitForSelector('#username', { timeout: 7000 })
  const postPasswordToken = await login(supplier, env.TEST_SUPPLIER, newPassword)
  assert.ok(postPasswordToken)
  await supplierPage(supplier, 'Profile')
  assert.equal(await supplier.getByLabel('Display name').inputValue(), 'Supplier Browser Updated')
  const beforeSidebar = await supplier.locator('.portal-nav-label').allTextContents()
  for (const width of [1024, 768, 390]) {
    await supplier.setViewportSize({ width, height: 844 })
    if (width <= 900) await supplier.getByRole('button', { name: 'Open navigation' }).click()
    for (const screen of [
      'Supplier Portal',
      'Purchase Order',
      'Proposal',
      'History',
      'Order Tracking',
      'Chat',
      'Profile',
      'Settings',
    ]) {
      if (
        width <= 900 &&
        !(await supplier
          .locator('.portal-sidebar')
          .getByRole('button', { name: screen, exact: true })
          .isVisible())
      )
        await supplier.getByRole('button', { name: 'Open navigation' }).click()
      await supplierPage(supplier, screen)
      assert.equal(
        await supplier.evaluate(() => document.documentElement.scrollWidth),
        width,
        `${screen} does not overflow at ${width}px.`,
      )
      if (width === 390 && screen === 'Purchase Order')
        await supplier.screenshot({
          path: `${screenshots}/mobile-purchase-orders.png`,
          fullPage: true,
        })
    }
    assert.deepEqual(await supplier.locator('.portal-nav-label').allTextContents(), beforeSidebar)
  }
  assert.deepEqual(issuedReferences.length, 5)
  assert.deepEqual(errors, [])
  console.log(`Supplier Real Mode browser acceptance passed. Screenshots: ${screenshots}`)
} finally {
  await supplier.close()
  await buyer.close()
  await other.close()
  await warehouse.close()
  await browser.close()
  await server.close()
}
