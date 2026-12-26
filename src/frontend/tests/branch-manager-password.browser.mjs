import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.AUREVIX_FRONTEND_URL || 'http://127.0.0.1:5173'
const browser = await chromium.launch({
  headless: true,
  ...(process.env.AUREVIX_BROWSER_PATH ? { executablePath: process.env.AUREVIX_BROWSER_PATH } : {}),
})

let theme = 'light'
let passwordRequests = 0
let mode = 'incorrect'
const user = { id: 'manager-1', username: 'manager-test', roles: ['BranchManager'] }
const workspace = () => ({
  member: {
    locationId: 'branch-1',
    name: 'Test Branch',
    code: 'BR_TEST',
    address: '',
    fullName: 'Manager Test',
    notificationsReadUtc: null,
    theme,
  },
  warehouses: [],
  stocks: [],
  catalog: [],
  entries: [],
  members: [],
})

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname === '/api/auth/login') {
      await route.fulfill({
        json: {
          accessToken: 'browser-test-token',
          expiresAtUtc: new Date(Date.now() + 3600000).toISOString(),
        },
      })
    } else if (url.pathname === '/api/auth/me') {
      await route.fulfill({ json: user })
    } else if (url.pathname === '/api/auth/me/settings') {
      await route.fulfill({ json: { ...user, fullName: 'Manager Test', email: 'M@example.test' } })
    } else if (url.pathname === '/api/branch/workspace') {
      await route.fulfill({ json: workspace() })
    } else if (url.pathname === '/api/branch/settings' && request.method() === 'PUT') {
      theme = request.postDataJSON().theme
      await route.fulfill({ status: 204 })
    } else if (url.pathname === '/api/branch/me/change-password') {
      passwordRequests++
      if (mode === 'incorrect') {
        await route.fulfill({ status: 400, json: { message: 'Current password is incorrect.' } })
      } else {
        await new Promise((resolve) => setTimeout(resolve, 350))
        await route.fulfill({ status: 204 })
      }
    } else {
      await route.fulfill({ status: 204 })
    }
  })

  await page.goto(base)
  await page.locator('#username').fill(user.username)
  await page.locator('#password').fill('CurrentPassword123!')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.locator('.bm-shell').waitFor()
  await page.locator('.bm-shell nav').getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('heading', { name: 'Change password', exact: true }).waitFor()

  const current = page.locator('input[name="current"]')
  const next = page.locator('input[name="new"]')
  const confirm = page.locator('input[name="confirm"]')
  for (const [label, input] of [
    ['Show current password', current],
    ['Show new password', next],
    ['Show confirm new password', confirm],
  ]) {
    await page.getByRole('button', { name: label }).click()
    assert.equal(await input.getAttribute('type'), 'text')
    await page.getByRole('button', { name: label.replace('Show', 'Hide') }).click()
    assert.equal(await input.getAttribute('type'), 'password')
  }

  await next.fill('NewPassword456!')
  assert.equal(await page.getByText('Strong', { exact: true }).count(), 1)
  for (const rule of [
    'At least 8 characters',
    'One uppercase letter',
    'One lowercase letter',
    'One number',
    'One special character',
  ])
    assert.match(await page.getByText(rule, { exact: true }).getAttribute('aria-label'), /met$/)

  await current.fill('wrong-current')
  await confirm.fill('NewPassword456')
  await page.getByRole('button', { name: 'Update password' }).click()
  await page.getByRole('alert').getByText('The new passwords do not match.').waitFor()
  assert.equal(passwordRequests, 0, 'mismatched confirmation must not call the API')

  await confirm.fill('NewPassword456!')
  await page.getByRole('button', { name: 'Update password' }).click()
  await page.getByRole('alert').getByText('Current password is incorrect.').waitFor()
  assert.equal(passwordRequests, 1)
  assert.equal(await current.getAttribute('aria-invalid'), 'true')

  const themeToggle = page.getByRole('button', { name: 'Switch to dark theme' })
  await themeToggle.click()
  await page.locator('.bm-shell--dark').waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  const passwordCard = await page
    .locator('.sp-settings-section')
    .filter({ has: page.getByRole('heading', { name: 'Change password', exact: true }) })
    .boundingBox()
  assert.ok(
    passwordCard && passwordCard.x >= 0 && passwordCard.x + passwordCard.width <= 390,
    'password card must fit the mobile viewport',
  )

  mode = 'success'
  await current.fill('CurrentPassword123!')
  await page.getByRole('button', { name: 'Update password' }).click()
  const pending = page.getByRole('button', { name: 'Updating password…' })
  await pending.waitFor()
  assert.equal(await pending.isDisabled(), true)
  await page.locator('#username').waitFor()
  await page
    .getByRole('status')
    .getByText('Password changed. Sign in with your new password.')
    .waitFor()
  assert.equal(passwordRequests, 2)
  console.log('Branch Manager password browser flow passed with mocked APIs.')
} finally {
  await browser.close()
}
