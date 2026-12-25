// Requires the Real production preview and temporary accounts on the disposable API.
import assert from 'node:assert/strict'
import { launchTestBrowser } from './playwright-browser.mjs'

const {
  AUREVIX_BROWSER_ADMIN_USERNAME: admin,
  AUREVIX_BROWSER_ADMIN_PASSWORD: adminPassword,
  AUREVIX_BROWSER_OTHER_USERNAME: other,
  AUREVIX_BROWSER_OTHER_PASSWORD: otherPassword,
} = process.env
assert.ok(admin && adminPassword && other && otherPassword, 'Supply disposable test accounts.')

const origin = 'http://127.0.0.1:4174'
const auditPath = '/api/admin/audit-events'
const isList = (url) => new URL(url).pathname === auditPath
const browser = await launchTestBrowser()
try {
  const page = await browser.newPage()
  const waitText = (selector, text) =>
    page.waitForFunction(
      ([selector, text]) => document.querySelector(selector)?.textContent.includes(text),
      [selector, text],
    )
  const login = async (target, username, password) => {
    await target.goto(`${origin}/#/admin/audit-logs`)
    await target.locator('#username').waitFor()
    const reply = target.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/auth/login',
    )
    await target.evaluate(
      ({ username, password }) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        for (const [id, value] of [
          ['username', username],
          ['password', password],
        ]) {
          const input = document.getElementById(id)
          setter.call(input, value)
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
        document.querySelector('form').requestSubmit()
      },
      { username, password },
    )
    const response = await reply
    assert.equal(response.status(), 200)
    return (await response.json()).accessToken
  }

  await page.goto(`${origin}/#/admin/audit-logs`)
  await page.locator('#username').waitFor()
  assert.equal(await page.locator('.av-audit-content').count(), 0)
  const token = await login(page, admin, adminPassword)
  await waitText('#audit-record-details', 'LoginSucceeded')
  assert.equal(await page.locator('[data-audit-id^="LOG-"]').count(), 0)
  assert.match(await page.locator('#audit-record-details').innerText(), /succeeded/)
  const headers = { Authorization: `Bearer ${token}` }
  const rejected = await page.request.post(`${origin}/api/auth/login`, {
    data: { username: 'unknown-browser-account', password: 'invalid-browser-password' },
  })
  assert.equal(rejected.status(), 401)
  for (let index = 0; index < 7; index++) {
    const reply = await page.request.put(`${origin}/api/admin/account-settings/profile`, {
      headers,
      data: { fullName: `Temporary audit browser edit ${index}-${Date.now()}`, phoneNumber: '' },
    })
    assert.equal(reply.status(), 204)
  }
  const search = page.getByRole('searchbox', {
    name: 'Search audit events by actor, record ID, action or entity',
  })
  await search.fill('Sign-in rejected')
  await waitText('#audit-record-details', 'LoginRejected')
  assert.match(await page.locator('#audit-record-details').innerText(), /Unknown/)
  assert.match(await page.locator('#audit-record-details').innerText(), /rejected/)
  assert.doesNotMatch(
    await page.locator('#audit-record-details').innerText(),
    /unknown-browser-account|invalid-browser-password/,
  )
  await page.getByRole('combobox', { name: 'Audit event type' }).selectOption('accounts')
  await page.getByRole('combobox', { name: 'Audit time period' }).selectOption('24h')
  await search.fill('Profile updated')
  await waitText('#audit-record-details', 'Changed fields')
  assert.match(await page.locator('#audit-record-details').innerText(), /Full name/)
  assert.doesNotMatch(
    await page.locator('#audit-record-details').innerText(),
    /Temporary audit browser edit/,
  )
  assert.equal(await page.locator('[data-audit-id]').count(), 5)
  await page.getByRole('button', { name: 'Next audit page' }).click()
  await waitText('.av-audit-history footer', 'Page 2')
  await page.getByRole('button', { name: 'Previous audit page' }).click()
  await waitText('.av-audit-history footer', 'Page 1')
  await search.fill('no such audit event')
  await waitText('.av-audit-empty', 'No matching events')
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await page.locator('[data-audit-id]').first().waitFor()

  await page.evaluate(() => {
    location.hash = '#/admin/settings'
  })
  await page.locator('.av-settings-appearance').waitFor()
  for (const [choice, scheme] of [
    ['Light', 'light'],
    ['Dark', 'dark'],
    ['System', 'dark'],
  ]) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.getByRole('button', { name: choice, exact: true }).click()
    await page.evaluate(() => {
      location.hash = '#/admin/audit-logs'
    })
    await page.locator('[data-audit-id]').first().waitFor()
    await page.waitForFunction(
      (scheme) =>
        document
          .querySelector('.aurevix-admin')
          ?.classList.contains('av-dashboard-layout--' + scheme),
      scheme,
    )
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `No overflow at ${width}px with ${choice}`,
      )
    }
    if (choice === 'System') {
      await page.emulateMedia({ colorScheme: 'light' })
      await page.waitForFunction(() =>
        document.querySelector('.aurevix-admin')?.classList.contains('av-dashboard-layout--light'),
      )
    } else {
      await page.evaluate(() => {
        location.hash = '#/admin/settings'
      })
      await page.locator('.av-settings-appearance').waitFor()
    }
  }

  // Inject one outage, then retry the backed endpoint.
  await page.route(
    (url) => isList(url),
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  )
  await search.fill('Signed in')
  await waitText('.av-audit-content [role=alert]', 'Audit & Activity Logs unavailable')
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await waitText('#audit-record-details', 'LoginSucceeded')

  // Hold an older request while a newer filter completes.
  let release
  let markStarted
  const started = new Promise((resolve) => {
    markStarted = resolve
  })
  const held = new Promise((resolve) => {
    release = resolve
  })
  await page.route(
    (url) => isList(url) && url.searchParams.get('search') === 'hold-old-query',
    async (route) => {
      markStarted()
      await held
      await route.fulfill({ status: 503 }).catch(() => {})
    },
    { times: 1 },
  )
  await search.fill('hold-old-query')
  try {
    await Promise.race([
      started,
      page.waitForTimeout(5_000).then(() => {
        throw new Error('Older query did not start.')
      }),
    ])
    await search.fill('Profile updated')
    await waitText('#audit-record-details', 'ProfileUpdated')
  } finally {
    release()
  }
  assert.equal(await page.locator('.av-audit-content [role=alert]').count(), 0)

  await page.getByRole('button', { name: 'Reports & Analytics' }).click()
  await page.getByRole('heading', { name: 'Reports & Analytics', exact: true }).waitFor()
  await page.goBack({ waitUntil: 'commit' })
  await waitText('#audit-record-details', 'ProfileUpdated')
  await page.goForward({ waitUntil: 'commit' })
  await page.getByRole('button', { name: /View Audit & Activity Logs/ }).click()
  await waitText('#audit-record-details', 'ProfileUpdated')

  const otherPage = await browser.newPage()
  const otherToken = await login(otherPage, other, otherPassword)
  await otherPage.locator('.aurevix-profile-card').waitFor()
  assert.equal(await otherPage.locator('.av-audit-content').count(), 0)
  assert.equal(
    (
      await otherPage.request.get(`${origin}${auditPath}`, {
        headers: { Authorization: `Bearer ${otherToken}` },
      })
    ).status(),
    403,
  )
  assert.equal(
    (
      await otherPage.request.post(`${origin}/api/auth/logout`, {
        headers: { Authorization: `Bearer ${otherToken}` },
      })
    ).status(),
    204,
  )
  await otherPage.close()

  await search.fill('Admin access denied')
  await waitText('#audit-record-details', 'AdminAccessDenied')
  assert.match(await page.locator('#audit-record-details').innerText(), /denied/)
  await search.fill('Signed out')
  await waitText('#audit-record-details', 'LogoutSucceeded')
  assert.match(await page.locator('#audit-record-details').innerText(), /succeeded/)

  assert.equal((await page.request.post(`${origin}/api/auth/logout`, { headers })).status(), 204)
  assert.equal((await page.request.get(`${origin}${auditPath}`, { headers })).status(), 401)
  await search.fill('session revoked')
  await page.locator('#username').waitFor()
  assert.equal(await page.locator('.av-audit-content').count(), 0)
  console.log(
    'PASS Real A09: PostgreSQL-backed login/profile/logout/denial outcomes, unknown actor redaction, filters, pagination, details, empty/reset, retry, stale-query protection, Admin authorization, revoked JWT rejection, session clearing, Light/Dark/System, four widths, and A10/history navigation. Simulated checks: outage and delayed response.',
  )
} finally {
  await browser.close()
}
