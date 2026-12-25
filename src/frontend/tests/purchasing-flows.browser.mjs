// Invoked by PurchasingBrowserTests with a disposable ASP.NET Core test host.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { demoPassword } from '../src/services/mock/data/demoUsers.ts'

const env = process.env
const api = new URL(env.TEST_API)
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(api.hostname))
const browser = await chromium.launch({ executablePath: env.AUREVIX_BROWSER_PATH })
const routes = ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10Settings', 'P11']
async function check(mode) {
  const real = mode === 'real'
  const server = await preview({
    configFile: false,
    build: { outDir: 'dist/' + mode + '-review' },
    preview: {
      host: '127.0.0.1',
      port: 0,
      proxy: { '/api': { target: api.origin, changeOrigin: true } },
    },
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  let supplierPage
  page.setDefaultTimeout(5000)
  const errors = []
  const supplierOnlyOfferCalls = []
  page.on('pageerror', (error) => errors.push(error.name))
  page.on('console', (event) => {
    if (event.type() === 'error') errors.push(event.type())
  })
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname
    if (path.startsWith('/api/supplier/offers'))
      supplierOnlyOfferCalls.push([path, response.status()])
    if (response.status() >= 400 || (!real && path.startsWith('/api/')))
      errors.push([path, response.status()])
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const go = async (route) => {
    await page.locator('.portal-navigation button').nth(routes.indexOf(route)).click()
    await page.locator('.p-screen-' + route).waitFor()
  }
  const login = async (password) => {
    await page.locator('#username').fill(real ? env.TEST_BUYER : 'sakith.wijeshighe')
    await page.locator('#password').fill(password)
    await page.locator('#password').press('Enter')
    await page.locator('.p01-workspace').waitFor()
  }
  try {
    await page.goto(server.resolvedUrls.local[0])
    await login(real ? env.TEST_PASSWORD : demoPassword)
    await page.locator('.p01-theme').click()
    await page.locator('.p01--dark').waitFor()
    for (const width of [1440, 1280]) {
      if (width === 1280) await page.locator('.p01-theme').click()
      await page.setViewportSize({ width, height: 900 })
      let ordersNavigation
      for (const route of routes) {
        await go(route)
        await page.locator('.p01-content h1').first().waitFor()
        await page.waitForTimeout(120)
        assert.equal(await page.locator('.p01-content h1').count(), 1, route)
        assert.equal(await page.locator('.portal-sidebar').count(), 1)
        const navigation = await page.locator('.portal-navigation button').evaluateAll((buttons) =>
          buttons.map((button) => ({
            label: [...button.querySelectorAll('.portal-nav-short, .portal-nav-label')]
              .filter((label) => label.getClientRects().length)
              .map((label) => label.innerText),
            top: button.offsetTop,
            left: button.offsetLeft,
          })),
        )
        if (route === 'P01') {
          ordersNavigation = navigation
          assert.deepEqual(navigation[0].label, ['Orders'])
        }
        assert.deepEqual(navigation, ordersNavigation, mode + ' navigation moved on ' + route)
        assert.equal(
          await page
            .locator('.portal-navigation button')
            .nth(routes.indexOf(route))
            .getAttribute('aria-current'),
          'page',
        )
        assert.equal(await page.locator('.portal-brand small').innerText(), 'PURCHASING CLOUD')
        assert.equal(
          await page.locator('.portal-workspace-title strong').innerText(),
          'Colombo Purchasing Center',
        )
        assert.equal(await page.locator('.portal-avatar img').count(), 1)
        if (route === 'P01') assert.equal(await page.locator('.p01-demo-notice').count(), 1)
        const screenText = await page.locator('.p01-content').innerText()
        assert.doesNotMatch(screenText, /#7/, 'issue numbers are not user text: ' + route)
        if (real)
          assert.doesNotMatch(
            screenText,
            /pilot|fictional|\bP(0\d|1[01])\b/i,
            'development wording on real ' + route,
          )
        assert.ok(
          await page
            .locator('.p01-icon')
            .evaluateAll((icons) => icons.every((icon) => icon.naturalWidth > 0)),
        )
        if (real && route !== 'P08')
          assert.equal(
            await page
              .getByRole('heading', { name: 'Purchase order history', exact: true })
              .count(),
            0,
          )
        assert.equal(await page.locator('.sp-chat-page').count(), route === 'P09' ? 1 : 0)
        if (env.TEST_SHOTS && ['P01', 'P02', 'P07', 'P09', 'P10Settings', 'P11'].includes(route))
          await page.screenshot({ path: env.TEST_SHOTS + '/' + mode + route + width + '.png' })
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth),
          width,
          mode + route,
        )
      }
    }
    await page.setViewportSize({ width: 390, height: 844 })
    for (const route of ['P01', 'P02', 'P01']) {
      await button('Open navigation').click()
      assert.equal(await page.locator('.portal-nav-short:visible').count(), 0)
      assert.equal(await page.locator('.portal-nav-label:visible').count(), routes.length)
      await go(route)
      await page.locator('.portal-sidebar').waitFor({ state: 'hidden' })
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        390,
        `real mobile ${route} does not overflow`,
      )
    }
    if (real) {
      await page.setViewportSize({ width: 1440, height: 950 })
      // A browser refresh must restore the Purchasing session on the same screen.
      await go('P05')
      await page.reload()
      await page.locator('.p-screen-P05').waitFor()
      assert.equal(new URL(page.url()).hash, '#/purchasing/P05')
      await go('P07')
      await page.getByText('Tea × 5').waitFor()
      // An expired session while loading shared requirements must offer a new sign-in.
      assert.deepEqual(errors, [])
      const sharedRequirements = '**/api/purchasing/low-stock-opportunities'
      await page.route(sharedRequirements, (route) => route.fulfill({ status: 401 }))
      await go('P02')
      await button('Sign out and sign in again').waitFor()
      await page.unroute(sharedRequirements)
      errors.length = 0
      await go('P07')
      await go('P02')
      await page.locator('.p01-header-search input').fill('nonmatching')
      await page.getByText('No positions match these filters.').waitFor()
      await page.locator('.p01-header-search input').fill('TEA')
      await page
        .getByRole('combobox', { name: 'Supplier', exact: true })
        .selectOption(env.TEST_SUPPLIER_ID)
      await page.getByLabel('Buyer-confirmed required quantity').fill('18')
      const opportunityResponse = page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          new URL(response.url()).pathname === '/api/purchasing/low-stock-opportunities',
      )
      await button('Share requirement').click()
      assert.equal((await opportunityResponse).status(), 201)
      await page.getByText(/Visible to .*: 18 Pack\./).waitFor()

      supplierPage = await browser.newPage({ viewport: { width: 1440, height: 900 } })
      supplierPage.setDefaultTimeout(5000)
      let proposalPosts = 0
      supplierPage.on('request', (request) => {
        if (
          request.method() === 'POST' &&
          new URL(request.url()).pathname === '/api/supplier/proposals'
        )
          proposalPosts++
      })
      await supplierPage.goto(server.resolvedUrls.local[0])
      await supplierPage.locator('#username').fill(env.TEST_SUPPLIER)
      await supplierPage.locator('#password').fill(env.TEST_PASSWORD)
      await supplierPage.locator('#password').press('Enter')
      await supplierPage
        .locator('.sp-low-stock-opportunities')
        .getByText('TEA', { exact: false })
        .waitFor()
      await supplierPage.getByRole('button', { name: 'Prepare proposal', exact: true }).click()
      await supplierPage.locator('.srm-page.srm-proposals').waitFor()
      assert.equal(
        await supplierPage.locator('.srm-proposal-form select').nth(1).inputValue(),
        env.TEST_SKU_ID,
      )
      assert.equal(
        await supplierPage.locator('.srm-proposal-form input[type=number]').nth(0).inputValue(),
        '18',
      )
      assert.equal(
        proposalPosts,
        0,
        'Opening a low-stock opportunity does not automatically submit a Supplier proposal.',
      )

      await go('P02')
      await button('Create purchase draft').click()
      await page.locator('.p-draft-form select').first().selectOption(env.TEST_SUPPLIER_ID)
      await page.getByLabel('Quantity line 1').fill('0')
      assert.equal(
        await page.locator('.p-draft-form').evaluate((form) => form.checkValidity()),
        false,
      )
      await page.getByLabel('Quantity line 1').fill('4')
      await button('Save draft').click()
      await page.locator('dialog[open] .p-dialog-close').click()
      await page.getByLabel('Quantity line 1').fill('6')
      await button('Save draft').click()
      await page.locator('dialog[open] .p-dialog-close').click()
      await go('P08')
      await page.getByText(/POD-/).first().waitFor()
      await go('P06')
      await button('Record quotation').click()
      await page
        .getByRole('combobox', { name: 'Registered supplier' })
        .selectOption(env.TEST_SUPPLIER_ID)
      await page.getByRole('combobox', { name: 'Catalog product 1' }).selectOption(env.TEST_SKU_ID)
      for (const [id, value] of Object.entries({
        'quotation-date': '2026-01-10',
        'line-0-price': '125',
      }))
        await page.locator('#quotation-' + id).fill(value)
      await button('Save quotation').click()
      await page.locator('dialog[open] .p-dialog-close').click()
      await button('Prepare draft for TEA').waitFor()
      await button('Edit quotation record').click()
      await page.locator('#quotation-line-0-price').fill('126')
      await page.locator('.p-quotation-form button[type=submit]').click()
      await page.locator('dialog[open] .p-dialog-close').click()
      await button('View record history').click()
      await page.getByRole('button', { name: 'Compare with current record' }).first().waitFor()
      await go('P05')
      await page.locator('.sup-inbox summary').first().click()
      await page.locator('input[name=price]').fill('125')
      page.once('dialog', (dialog) => dialog.accept())
      await button('Issue to supplier').click()
      await page.getByText('Update sent to the supplier.').waitFor()
      await go('P11')
      await page.locator('.p-issued-detail summary').click()
      await page.locator('.sup-invoice').waitFor()
      await go('P08')
      await button('View draft revisions').click()
      await page.locator('#p-revisions').getByText('Revision 2', { exact: true }).first().waitFor()
      await go('P03')
      const download = page.waitForEvent('download')
      await button('Export issued orders').click()
      assert.equal((await download).suggestedFilename(), 'aurevix-issued-orders.csv')
      await go('P09')
      await page.locator('.sp-chat-primary').first().click()
      await page.getByPlaceholder('Search username or display name...').fill(env.TEST_SUPPLIER)
      await page
        .locator('.sp-chat-dialog')
        .getByText(env.TEST_SUPPLIER, { exact: false })
        .first()
        .click()
      await page.locator('.sp-chat-start').click()
      await page.locator('.sp-chat-composer input').fill('Test supplier follow-up')
      await page.locator('.sp-chat-composer input').press('Enter')
      await page.getByText('Test supplier follow-up').first().waitFor()
      await go('P10Settings')
      await page.locator('#purchasing-display-density').selectOption('compact')
      await page.locator('.portal-navigation button').first().click()
      await button('Keep editing').click()
      await button('Save preferences').click()
      await page.getByText('Purchasing preferences saved.').waitFor()
      await go('P01')
      await go('P10Settings')
      await page.locator('#purchasing-display-density').waitFor()
      assert.equal(await page.locator('#purchasing-display-density').inputValue(), 'compact')
      const next = env.TEST_PASSWORD + 'Z1!'
      await page.locator('input[name=current]').fill(env.TEST_PASSWORD)
      await page.locator('input[name=new]').fill(next)
      await page.locator('input[name=confirm]').fill(next)
      await button('Update password').click()
      await login(next)
    }
    if (real)
      assert.deepEqual(
        supplierOnlyOfferCalls,
        [],
        'PurchasingManager navigation must not call Supplier-only offer endpoints',
      )
    if (errors.length) throw new Error('Browser errors ' + JSON.stringify(errors))
  } catch (error) {
    console.error(
      mode,
      new URL(page.url()).hash,
      errors,
      await page.locator('[role=alert]').allTextContents(),
    )
    throw error
  } finally {
    await supplierPage?.close()
    await page.close()
    await server.close()
  }
}
try {
  await check('demo')
  await check('real')
} finally {
  await browser.close()
}
