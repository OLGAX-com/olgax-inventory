// Start Vite in real mode. All API requests are intercepted in this test context.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = new URL(process.env.AUREVIX_FRONTEND_URL || 'http://127.0.0.1:5173')
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname))
const preview = process.env.AUREVIX_EXPECT_PREVIEW === 'true'
const output = process.env.AUREVIX_SCREENSHOT_DIR
if (output) await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  ...(process.env.AUREVIX_BROWSER_PATH ? { executablePath: process.env.AUREVIX_BROWSER_PATH } : {}),
})
const user = { id: 'qa-manager', username: 'layout-test', roles: ['BranchManager'] }
const catalog = Array.from({ length: 12 }, (_, i) => ({
  id: 'item-' + i,
  sku: 'TEST-' + i,
  name: 'Test product ' + (i + 1),
  status: 'Active',
  category: i % 2 ? 'Dry goods' : 'Household',
  barcode: null,
}))
const stocks = catalog.map((p, i) => ({
  skuId: p.id,
  quantity: i * 2,
  threshold: 4,
  version: 'test',
}))
const pages = [
  'Home',
  'Inventory',
  'Requests',
  'History',
  'Exceptions',
  'Reports',
  'Staff Details',
  'Profile',
  'Settings',
  'Chat',
]
try {
  for (const [width, theme] of [
    [1440, 'light'],
    [1280, 'dark'],
    [820, 'dark'],
    [390, 'dark'],
  ]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } })
    try {
      await context.addCookies([
        {
          name: 'aurevix-branch-session',
          value: 'fixture-session-token',
          domain: base.hostname,
          httpOnly: true,
          secure: true,
          sameSite: 'Strict',
          path: '/api/auth/branch-session',
        },
      ])
      const page = await context.newPage()
      const failures = []
      page.on('pageerror', (e) => failures.push(e.message))
      let unavailable = false
      await page.addInitScript(
        (username) => sessionStorage.setItem('aurevix-branch-user', username),
        user.username,
      )
      await page.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname
        if (path === '/api/auth/branch-session') {
          assert.equal(route.request().method(), 'POST')
          assert.equal(route.request().headers()['x-aurevix-restore'], '1')
          assert.match(
            (await route.request().allHeaders()).cookie ?? '',
            /aurevix-branch-session=fixture-session-token/,
          )
          return route.fulfill({
            json: {
              user,
              accessToken: 'fixture-token',
              expiresAtUtc: new Date(Date.now() + 600000).toISOString(),
            },
          })
        }
        if (path === '/api/auth/me') return route.fulfill({ json: user })
        if (path === '/api/auth/me/settings')
          return route.fulfill({
            json: { ...user, fullName: 'Test Manager', email: 'Manager@Example.test' },
          })
        if (path === '/api/auth/email-verification/me')
          return route.fulfill({
            json: {
              maskedEmail: 'M***@Example.test',
              emailConfirmed: true,
              codePending: false,
              resendCooldownSeconds: 0,
              emailRegistered: true,
              verifiedEmail: 'Manager@Example.test',
            },
          })
        if (path === '/api/chat/conversations') return route.fulfill({ json: [] })
        if (path === '/api/chat/contacts')
          return route.fulfill({ json: { items: [], hasMore: false } })
        if (path === '/api/branch/warehouse-products')
          return route.fulfill({ json: { warehouse: { id: 'central', name: 'Central Warehouse' }, products: [] } })
        if (path === '/api/branch/workspace')
          return unavailable
            ? route.fulfill({ status: 503 })
            : route.fulfill({
                json: {
                  member: {
                    locationId: 'qa',
                    code: 'QA',
                    name: 'Layout test branch',
                    address: 'Test location',
                    fullName: 'Test Manager',
                    theme,
                    notificationsReadUtc: null,
                  },
                  stocks,
                  catalog,
                  entries: [],
                  warehouses: [{ id: 'w', name: 'Test warehouse' }],
                  members: [
                    { ...user, name: 'Test Manager' },
                    { id: 'clerk', username: 'clerk', name: 'Test Clerk', roles: ['BranchStaff'] },
                  ],
                },
              })
        if (path === '/api/branch/personal-details')
          return route.fulfill({
            json: {
              details: { firstName: 'Test', lastName: 'Manager' },
              displayName: 'Test Manager',
            },
          })
        if (path === '/api/branch/me/employment')
          return route.fulfill({
            json: {
              jobRole: 'BranchManager',
              accountStatus: 'Active',
              warehouse: null,
              joinedDate: null,
              experienceMonths: null,
              employmentType: null,
              employeeId: null,
              monthlySalary: null,
              salaryCurrency: null,
            },
          })
        failures.push('Unexpected request: ' + route.request().method() + ' ' + path)
        return route.fulfill({ status: 403 })
      })
      await page.goto(base.href)
      const shell = page.locator('.bm-shell--' + theme)
      await shell.getByText('Branch ID: QA', { exact: true }).waitFor()
      await shell.getByRole('heading', { name: 'Layout test branch', exact: true }).waitFor()
      for (const label of pages) {
        const menu = shell.getByRole('button', { name: 'Open navigation' })
        if (await menu.isVisible()) await menu.click()
        await shell.locator('nav').getByRole('button', { name: label, exact: true }).click()
        const main = shell.locator('main')
        assert.equal(await shell.getByRole('button', { name: 'Refresh', exact: true }).count(), 0)
        assert.equal(await main.getByText('Real Mode', { exact: true }).count(), 0)
        if (label === 'Profile') await main.getByLabel('Monthly salary', { exact: true }).waitFor()
        if (label === 'Settings') {
          await main.getByRole('heading', { name: 'Change password', exact: true }).waitFor()
          const email = main.locator('.sp-settings-fields input[type=email]')
          assert.equal(await email.inputValue(), 'Manager@Example.test')
          assert.equal(await email.isEditable(), false)
          await main.locator('.sp-email-badge.is-verified').waitFor()
        }
        if (preview && !['Chat', 'Profile', 'Settings', 'Inventory', 'Requests'].includes(label))
          await main.getByText('Preview data', { exact: true }).waitFor()
        else assert.equal(await main.getByText('Preview data', { exact: true }).count(), 0)
        assert.equal(await main.getByText('Moratuwa Branch', { exact: true }).count(), 0)
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'Overflow at ' + width + ' on ' + label,
        )
        if (label === 'Requests') {
          assert.deepEqual(await main.locator('.bmi-metric strong').allTextContents(), Array(5).fill('0'))
          await main.getByText('No requests have been submitted for this branch yet.').waitFor()
          await main.getByRole('button', { name: /New stock request/ }).click()
          const editor = main.getByRole('dialog', { name: 'New warehouse stock request' })
          await editor.getByText(/No eligible central warehouse products/).waitFor()
          assert.ok(await editor.getByRole('button', { name: 'Review request' }).isDisabled())
          assert.ok(await editor.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
          await editor.getByRole('button', { name: 'Close' }).click()
        }
        if (label === 'Inventory') {
          assert.deepEqual(await main.locator('.bmi-metric strong').allTextContents(), [
            '12',
            '9',
            '2',
            '1',
          ])
          await main.getByRole('button', { name: 'Next', exact: true }).click()
          await main.getByText('Page 2 of 2').waitFor()
          await main.getByRole('searchbox', { name: 'Search inventory' }).fill('TEST-')
          await main.getByText('Page 1 of 2').waitFor()
          const [download] = await Promise.all([
            page.waitForEvent('download'),
            main.getByRole('button', { name: 'Export CSV' }).click(),
          ])
          const csv = await readFile(await download.path(), 'utf8')
          assert.equal(csv.split('\r\n').length, 13)
          assert.match(csv, /TEST-11/)
          await main.locator('.bmi-fields select').selectOption('Dry goods')
          await main.getByRole('button', { name: 'Low Stock', exact: true }).click()
          assert.equal(await main.locator('tbody tr').count(), 1)
          await main.getByRole('button', { name: 'Clear filters' }).click()
          await main
            .getByRole('button', { name: 'View details for Test product 1', exact: true })
            .click()
          await main.getByRole('dialog').getByText('Out of Stock', { exact: true }).waitFor()
          await main
            .getByRole('dialog', { name: 'Product details' })
            .getByRole('button', { name: 'Close' })
            .click()
        }
        if (output)
          await page.screenshot({
            path: join(output, width + '-' + theme + '-' + label.replaceAll(' ', '-') + '.png'),
            fullPage: true,
          })
      }
      unavailable = true
      await page.reload()
      await page.locator('.bm-shell main').getByRole('alert').waitFor()
      assert.equal(await shell.locator('.bm-preview-panel').count(), 0)
      unavailable = false
      await page
        .locator('.bm-shell main')
        .getByRole('button', { name: 'Reload', exact: true })
        .click()
      await shell.getByText('Branch ID: QA', { exact: true }).waitFor()
      assert.deepEqual(failures, [])
    } finally {
      await context.close()
    }
  }
  console.log(
    'Verified ten destinations, both themes, four viewport sizes and workspace error handling.',
  )
} finally {
  await browser.close()
}
