// Uses only the two dedicated development accounts through the local Vite proxy.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:5173'
const roles = [
  [
    'branchmanager_test',
    'AUREVIX_MANAGER_PASSWORD',
    '.bm-shell',
    [
      'Inventory',
      'Requests',
      'Exceptions',
      'History',
      'Reports',
      'Staff Details',
      'Profile',
      'Settings',
      'Chat',
    ],
  ],
  [
    'branchstaff_test',
    'AUREVIX_STAFF_PASSWORD',
    '.bs-shell',
    ['Scan', 'Requests', 'Exceptions', 'Profile', 'Settings', 'Chat'],
  ],
]
for (const [, key] of roles)
  assert.ok(process.env[key], 'Enter both dedicated development passwords before starting.')
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.AUREVIX_BROWSER_PATH || undefined,
})
try {
  for (const [name, key, shell, pages] of roles) {
    const context = await browser.newContext()
    try {
      const page = await context.newPage()
      const failures = []
      page.on('pageerror', (e) => failures.push(e.message))
      await page.goto(base)
      await page.locator('#username').fill(name)
      await page.locator('#password').fill(process.env[key])
      const ready = page.waitForResponse((r) => r.url() === base + '/api/branch/workspace')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      assert.equal((await ready).status(), 200)
      const refresh = page
        .locator(shell + ' main')
        .getByRole('button', { name: 'Refresh', exact: true })
      if (shell === '.bm-shell') {
        await page.locator('.bm-dashboard-meta').waitFor()
        assert.equal(await refresh.count(), 0)
      } else await refresh.waitFor()
      for (const title of pages) {
        const managerProfile = title === 'Profile' && shell === '.bm-shell'
        const employmentUrl = base + '/api/branch/me/employment'
        if (managerProfile) {
          // Exercise recovery without changing the account or its employment data.
          await page.route(employmentUrl, (route) => route.fulfill({ status: 503 }))
        }
        await page
          .locator(shell + ' nav')
          .getByRole('button', { name: title, exact: true })
          .click()
        await page
          .locator(shell + ' main h2, ' + shell + ' main h1')
          .first()
          .waitFor()
        if (managerProfile) {
          const panel = page.locator('section.bp-panel').filter({
            has: page.getByRole('heading', { name: 'Employment & Account Details', exact: true }),
          })
          await panel.getByRole('alert').waitFor()
          await page.unroute(employmentUrl)
          const loaded = page.waitForResponse((r) => r.url() === employmentUrl)
          await panel.getByRole('button', { name: 'Retry' }).click()
          const response = await loaded
          assert.equal(response.status(), 200)
          const record = await response.json()
          const labels = [
            'Job role',
            'Warehouse',
            'Joined date',
            'Experience',
            'Employment type',
            'Employee ID',
            'Monthly salary',
            'Account status',
          ]
          await panel.getByLabel('Account status', { exact: true }).waitFor()
          assert.deepEqual(await panel.locator('label').allTextContents(), labels)
          assert.equal(await panel.locator('input[readonly]').count(), 8)
          for (const [label, expected] of [
            ['Job role', 'Branch Manager'],
            ['Warehouse', record.warehouse || 'Not assigned'],
            ['Account status', record.accountStatus],
            ['Employee ID', record.employeeId || 'Not provided'],
          ]) {
            assert.ok(
              (await panel.getByLabel(label, { exact: true }).inputValue()) === expected,
              label + ' must match the response',
            )
          }
          await page.getByRole('button', { name: 'Save Changes', exact: true }).waitFor()
        }
      }
      const restored = page.waitForResponse((r) => r.url() === base + '/api/branch/workspace')
      await page.reload()
      assert.equal((await restored).status(), 200)
      const logout = page.waitForResponse((r) => r.url() === base + '/api/auth/logout')
      await page
        .locator(shell + ' aside')
        .getByRole('button', { name: 'Logout', exact: true })
        .click()
      assert.equal((await logout).status(), 204)
      await page.reload()
      await page.locator('#username').waitFor()
      assert.deepEqual(failures, [])
      console.log(name + ' passed dashboard, navigation, refresh and logout.')
    } finally {
      await context.close()
    }
  }
} finally {
  await browser.close()
}
