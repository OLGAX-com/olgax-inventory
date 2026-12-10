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
      await page
        .locator(shell + ' main')
        .getByRole('button', { name: 'Refresh', exact: true })
        .waitFor()
      for (const title of pages) {
        await page
          .locator(shell + ' nav')
          .getByRole('button', { name: title, exact: true })
          .click()
        await page
          .locator(shell + ' main h2, ' + shell + ' main h1')
          .first()
          .waitFor()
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
