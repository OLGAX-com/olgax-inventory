// Run after building the selected mode. Serve only dist files and in-memory API responses.
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const mode = process.env.VITE_APP_MODE
assert.ok(['demo', 'real'].includes(mode), 'Set VITE_APP_MODE to match the built frontend.')
const real = mode === 'real'
const browser = await chromium.launch({
  headless: true,
  ...(process.env.AUREVIX_BROWSER_PATH ? { executablePath: process.env.AUREVIX_BROWSER_PATH } : {}),
})
let token = randomUUID()
const originalToken = token
const code = String(randomInt(100000, 1000000))
let emailConfirmed = false
const user = { id: randomUUID(), username: 'test-staff', roles: ['WarehouseStaff'] }
const profile = {
  username: user.username,
  displayName: 'Test Staff',
  role: 'WarehouseStaff',
  isActive: true,
  phone: '',
  email: 'staff@example.test',
  address: '',
  photo: '',
  employeeId: '',
  facility: '',
  facilityCode: '',
  assignedZones: '',
  shiftHours: '',
  joinedDate: '',
  firstName: '',
  lastName: '',
  middleName: '',
  birth: '',
  nic: '',
  city: '',
  province: '',
  gender: '',
  age: '',
  homeTown: '',
  themePreference: 'light',
  notificationsEnabled: true,
}
const task = {
  id: 'TASK-TEST',
  requestId: 'REQ-100',
  sku: 'ITEM-TEST',
  productName: 'Delivery test item',
  barcode: '02345',
  status: 'Pending',
  approvedQty: 4,
  pickedQty: 0,
  remainingQty: 4,
  branchName: 'Test branch',
}
const item = {
  sku: task.sku,
  barcode: task.barcode,
  name: task.productName,
  category: 'Test',
  zoneName: 'Test zone',
  rack: 'Test rack',
  bin: 'Test bin',
  stockQty: 12,
  version: 5,
  staffStorageStatus: 'Stored',
  batchNumber: 'B1',
  expiryDate: '',
}
const workspace = {
  profile,
  overview: {
    summary: { totalSkus: 0, inStockCount: 0, lowStockCount: 0, outOfStockCount: 0 },
    inventory: [item],
    shelfLocations: [],
    zones: [],
    recentLogs: [],
  },
  requests: [],
  pickingTasks: [task],
  adjustments: [],
  exceptions: [],
  staff: [],
  notifications: [],
  conversations: [],
  instructions: [],
  sopScorecards: [],
  sopFindings: [],
  staffTasks: [],
  relocationTasks: [],
}
const calls = []
const errors = []
let rejectWorkspace = true
let preferences = 0
let expired = false
let failedPick = false
let confirmations = 0
try {
  const page = await browser.newPage({ viewport: { width: 1420, height: 960 } })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/' || /^\/assets\/[\w.-]+\.(js|css)$/.test(path)) {
      const file = path === '/' ? '/index.html' : path
      return route.fulfill({
        body: await readFile('dist' + file),
        contentType: path.endsWith('.js')
          ? 'text/javascript'
          : path.endsWith('.css')
            ? 'text/css'
            : 'text/html',
      })
    }
    if (!path.startsWith('/api/')) return route.abort()
    calls.push(path)
    if (!real) return route.abort()
    if (path === '/api/auth/login')
      return route.fulfill({
        json: {
          accessToken: token,
          expiresAtUtc: new Date(Date.now() + 3600000).toISOString(),
        },
      })
    if (path === '/api/auth/warehouse-session' && req.method() === 'POST') {
      assert.equal(req.headers()['x-aurevix-restore'], '1')
      return route.fulfill({
        json: {
          user,
          accessToken: token,
          expiresAtUtc: new Date(Date.now() + 3600000).toISOString(),
        },
      })
    }
    if (req.headers().authorization !== 'Bearer ' + token)
      errors.push('Missing authorization on ' + path)
    if (path === '/api/auth/me') return route.fulfill({ json: user })
    if (path === '/api/auth/me/settings')
      return route.fulfill({json: { ...user, fullName: profile.displayName, email: profile.email }})
    if (path === '/api/warehouse/workspace') {
      if (rejectWorkspace) return route.fulfill({ status: 503, json: {} })
      return route.fulfill({ json: workspace })
    }
    if (path === '/api/warehouse/preferences' && req.method() === 'PUT') {
      preferences++
      if (expired) return route.fulfill({ status: 401, json: {} })
      if (preferences === 1)
        return route.fulfill({ status: 409, json: { message: 'Preference conflict' } })
      Object.assign(profile, req.postDataJSON())
      return route.fulfill({ json: profile })
    }
    if (path.startsWith('/api/warehouse/picking-tasks/' + task.id + '/')) {
      const action = path.split('/').pop()
      if (action === 'start') task.status = 'In Progress'
      else if (action === 'confirm-qty') {
        confirmations++
        const input = req.postDataJSON()
        if (input.barcode !== task.barcode || input.pickedQty !== 4)
          errors.push('Invalid confirmation')
        if (!failedPick) {
          failedPick = true
          return route.fulfill({ status: 409, json: { message: 'Review the count' } })
        }
        task.pickedQty = 4
        task.status = 'Picked'
      } else if (action === 'start-packing') task.status = 'Packing'
      else if (action === 'complete-packing') task.status = 'Packed'
      else errors.push('Unexpected pick action ' + action)
      return route.fulfill({ status: 204 })
    }
    if (path === '/api/warehouse/inventory/ITEM-TEST/stock') {
      const input = req.postDataJSON()
      if (input.version !== item.version || input.stockQty !== 10)
        errors.push('Wrong stock version or count')
      item.stockQty = input.stockQty
      item.version++
      return route.fulfill({ json: item })
    }
    if (path === '/api/warehouse/kpi/dashboard')
      return route.fulfill({
        json: {
          mode: 'real',
          dataSourceAvailable: false,
          missingSources: [],
          metrics: [],
          alerts: [],
          trends: [],
          overallScore: null,
          warehouseName: 'Central Warehouse',
          warehouseId: 'WH_001',
          generatedAt: '',
        },
      })
    if (path === '/api/chat/conversations') return route.fulfill({ json: [] })
    if (path === '/api/auth/email-verification/me')
      return route.fulfill({
        json: {
          maskedEmail: 'm***@example.test',
          emailRegistered: true,
          emailConfirmed,
          codePending: false,
          resendCooldownSeconds: 0,
        },
      })
    if (path === '/api/auth/email-verification/me/send')
      return route.fulfill({
        json: {
          maskedEmail: 'm***@example.test',
          resendCooldownSeconds: 60,
        },
      })
    if (path === '/api/auth/email-verification/me/verify') {
      if (req.postDataJSON().code !== code) return route.fulfill({ status: 400, json: {} })
      emailConfirmed = true
      token = randomUUID()
      return route.fulfill({
        json: { accessToken: token, expiresAtUtc: new Date(Date.now() + 3600000).toISOString() },
      })
    }
    errors.push('Unexpected request to ' + path)
    return route.fulfill({ status: 404, json: {} })
  })

  await page.goto('http://127.0.0.1:5173/')
  const demoInfo = page.locator('.aurevix-login-demo-info')
  assert.equal(await demoInfo.count(), real ? 0 : 1)
  const password = real ? randomUUID() : await demoInfo.locator('p code').textContent()
  await page
    .locator('#username')
    .fill(
      real
        ? user.username
        : await demoInfo
            .locator('li')
            .filter({ hasText: 'Warehouse Staff' })
            .locator('code')
            .textContent(),
    )
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  if (real) {
    const retry = page.getByRole('button', { name: 'Retry refresh' })
    await retry.waitFor()
    assert.equal(await page.locator('.ws-shell').count(), 0)
    rejectWorkspace = false
    await retry.click()
  }
  await page.locator('.ws-shell').waitFor()
  const sidebar = page.getByRole('navigation', { name: 'Warehouse Staff navigation' })
  const nav = sidebar.locator('.portal-nav-item')
  assert.equal(await page.locator('.portal-topbar').count(), 1)
  assert.equal(await page.locator('.portal-sidebar').count(), 1)
  assert.equal(await nav.count(), 9)
  const button = (name) => page.getByRole('button', { name, exact: true })
  if (real) {
    await button('Start picking').click()
    await page.getByLabel('Scan item barcode').fill('wrong')
    await page.getByLabel('Total picked').fill('4')
    await button('Confirm quantity').click()
    await page.getByText('Barcode does not match this task.').waitFor()
    assert.equal(confirmations, 0)
    await page.getByLabel('Scan item barcode').fill(task.barcode)
    await button('Confirm quantity').click()
    await page.getByText('Review the count').waitFor()
    assert.equal(await page.getByLabel('Total picked').inputValue(), '4')
    await button('Confirm quantity').click()
    await button('Start packing').click()
    await button('Complete packing').click()
    await page.getByText('Awaiting manager dispatch.').waitFor()
    assert.equal(confirmations, 2)
    const search = page.getByRole('searchbox', { name: 'Global search' })
    await search.fill(item.barcode)
    await page.locator('.portal-search-results button').filter({ hasText: item.sku }).click()
    await sidebar.locator('[aria-current="page"]').filter({ hasText: 'Scan Product' }).waitFor()
    assert.equal(await page.getByLabel('NEW STOCK BALANCE').inputValue(), String(item.stockQty))
    assert.equal(await search.inputValue(), '')
  }
  for (const label of await nav.locator('.portal-nav-label').allTextContents()) {
    const endpoint =
      real &&
      { KPI: 'kpi/dashboard', Settings: 'email-verification/me', Chat: 'conversations' }[
        label.trim()
      ]
    const ready =
      endpoint &&
      page.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/' + endpoint))
    await sidebar.getByRole('button', { name: label.trim(), exact: true }).click()
    await sidebar.locator('[aria-current="page"]').filter({ hasText: label.trim() }).waitFor()
    if (ready) assert.ok((await ready).ok(), label + ' did not request live data')
    if (real && label.trim() === 'Scan Product') {
      const query = page.getByPlaceholder('SKU or barcode', { exact: true })
      await query.fill('invalid')
      await button('Identify Product').click()
      await page.getByText(/No unique inventory match/).waitFor()
      await query.fill(item.sku)
      await button('Identify Product').click()
      await page.getByRole('button', { name: /Back to Scan/ }).click()
      await page.getByLabel('NEW STOCK BALANCE').fill('10')
      await button('Confirm stock update').click()
      await page.getByText('Stock updated', { exact: true }).waitFor()
      await page.getByRole('button', { name: /Back to Scan/ }).click()
      assert.equal(item.stockQty, 10)
    }
    if (real && label.trim() === 'SOP Audits') {
      for (const tab of await page.getByRole('tab').all()) await tab.click()
      await button('View checklist').click()
      await page.getByText('No checklist items recorded.').waitFor()
      await button('Done').click()
    }
    assert.equal(
      await page.locator('.ws-facility-banner').count(),
      ['Profile', 'Settings', 'Chat'].includes(label.trim()) ? 0 : 1,
    )
    if (label === 'Chat') {
      await page.locator('.ws-content > .sp-chat-workspace .sp-chat-page').waitFor()
      assert.equal(
        await page.getByRole('heading', { name: 'Private Chat', exact: true }).count(),
        1,
      )
    }
    const view = await page.locator('.ws-content').innerText()
    if (real)
      assert.doesNotMatch(
        view,
        /SOP-WH-019|SKU-CL04|SKU-R25|Kapila Gamage|Araliya Agro Mills|Sahiru Sheyan|18 Nov, 16:40|42,860|NaN|undefined|Invalid Date/i,
        label,
      )
    else assert.match(view, /Demo mode/)
    assert.deepEqual(errors, [], label)
  }
  if (real) {
    await sidebar.getByRole('button', { name: 'Settings' }).click()
    await page.locator('#sp-email-heading').waitFor()
    assert.equal(await page.locator('input[type=email]').first().isEditable(), false)
    await page.getByRole('button', { name: 'Send Verification Code' }).click()
    await page.getByRole('button', { name: /Resend Verification Code in/ }).waitFor()
    await page.getByLabel('Six-digit verification code').fill(code)
    const refreshed = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/warehouse/workspace') &&
        response.request().headers().authorization === 'Bearer ' + token &&
        token !== originalToken,
    )
    await page.getByRole('button', { name: 'Verify Email' }).click()
    assert.ok((await refreshed).ok())
    await page.locator('.sp-email-badge.is-verified').waitFor()
    await page.getByText('Workspace preferences', { exact: true }).click()
    const toggle = page.locator('.sp-notification-settings [role=switch]')
    await toggle.click()
    await page.getByText('Preference conflict', { exact: false }).first().waitFor()
    assert.equal(await toggle.isChecked(), true)
    await toggle.click()
    await page.locator('.sp-notification-settings [role=switch]:not(:checked)').waitFor()
    await page.locator('.ws-save-feedback').waitFor({ state: 'hidden' })
    assert.equal(preferences, 2)
    await page.getByRole('button', { name: /Dark.*Easy on the eyes/ }).click()
    await page.locator('.ws-shell--dark').waitFor()
    assert.equal(preferences, 3)
    await page.reload()
    await page.locator('.ws-shell--dark').waitFor()
    await page.getByText('Awaiting manager dispatch.').waitFor()
    assert.ok(calls.includes('/api/auth/warehouse-session'))
    await page.locator('.portal-bell').click()
    await page.getByText('Warehouse notifications are turned off in Settings.').waitFor()
    await button('Close notifications').click()
    await sidebar.getByRole('button', { name: 'Settings' }).click()
    await page.locator('.sp-email-badge.is-verified').waitFor()
    assert.equal(await toggle.isChecked(), false)
    assert.equal(preferences, 3)
    expired = true
    await toggle.click()
    await page.locator('#username').waitFor()
    const storage = await page.evaluate(() => JSON.stringify(localStorage))
    for (const secret of [originalToken, token, code, password])
      assert.ok(!storage.includes(secret))
    assert.ok(!calls.some((path) => path.startsWith('/api/warehouse/chat')))
  } else assert.deepEqual(calls, [])
  assert.deepEqual(errors, [])
  console.log('Warehouse', mode, 'passed all 9 staff pages and mode isolation checks.')
} catch (error) {
  console.error('Requests:', calls, 'Page errors:', errors)
  throw error
} finally {
  await browser.close()
}
