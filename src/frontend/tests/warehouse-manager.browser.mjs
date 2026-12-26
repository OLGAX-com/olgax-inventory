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
const user = { id: randomUUID(), username: 'test-manager', roles: ['WarehouseManager'] }
const profile = {
  username: user.username,
  displayName: 'Test Manager',
  role: 'WarehouseManager',
  isActive: true,
  phone: '',
  email: 'manager@example.test',
  address: '',
  photo: '',
  employeeId: '',
  facility: '',
  facilityCode: '',
  assignedZones: '',
  shiftHours: '',
  joinedDate: '',
  themePreference: 'light',
  notificationsEnabled: true,
}
const workspace = {
  profile,
  overview: {
    summary: { totalSkus: 0, inStockCount: 0, lowStockCount: 0, outOfStockCount: 0 },
    inventory: [],
    shelfLocations: [],
    zones: [],
    recentLogs: [],
  },
  assignableStaff: [{ username: 'test-operator', displayName: 'Warehouse Operator' }],
  requests: [],
  pickingTasks: [
    {
      id: 'TEST-PICK',
      requestId: 'REQ-TEST',
      status: 'Pending',
      sku: 'ITEM-TEST',
      barcode: '007',
      department: 'Dry storage',
      assignedStaff: '',
      branchName: 'Test branch',
      branchCode: 'TEST',
      productName: 'Test item',
      batchNumber: 'B3',
      expiryDate: '',
      storageLocation: '',
      rackShelf: '',
      approvedQty: 3,
      pickedQty: 0,
      remainingQty: 3,
      progress: 0,
      fefoCompliant: false,
    },
  ],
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
try {
  const page = await browser.newPage({ viewport: { width: 1420, height: 960 } })
  page.setDefaultTimeout(7000)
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
    if (req.headers().authorization !== 'Bearer ' + token)
      errors.push('Missing authorization on ' + path)
    if (path === '/api/auth/me') return route.fulfill({ json: user })
    if (path === '/api/auth/me/settings')
      return route.fulfill({json: { ...user, fullName: profile.displayName, email: profile.email }})
    if (path === '/api/warehouse/picking-tasks/TEST-PICK/assign') {
      if (req.postDataJSON().staffName !== '@test-operator')
        errors.push('Expected an Identity username')
      workspace.pickingTasks[0].assignedStaff = req.postDataJSON().staffName
      return route.fulfill({ status: 204 })
    }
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
    if (path === '/api/warehouse/reports')
      return route.fulfill({
        json: {
          movementSeries: [],
          categoryBreakdown: [],
          snapshots: [],
          totalStockUnits: 0,
          inventoryValueLkr: 0,
          lowStockCount: 0,
          urgentLowStockCount: 0,
          expiredUnits: 0,
          affectedExpiredBatches: 0,
          branchFulfillmentPct: 0,
          stockMovementDeltaPct: 0,
          exceptionExposureLkr: 0,
        },
      })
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
          verifiedEmail: emailConfirmed ? profile.email : null,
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
  await page.locator('#username').fill(real ? user.username : 'sahiru.sheyan')
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  if (real) {
    const retry = page.getByRole('button', { name: 'Retry refresh' })
    await retry.waitFor()
    assert.equal(await page.locator('.wm-shell').count(), 0)
    rejectWorkspace = false
    await retry.click()
  }
  await page.locator('.wm-shell').waitFor()
  const nav = page.locator('.wm-nav-item')
  assert.equal(await nav.count(), 14)
  for (const label of await nav.allTextContents()) {
    const endpoint =
      real &&
      {
        Reports: 'reports',
        KPI: 'kpi/dashboard',
        Settings: 'email-verification/me',
        Chat: 'conversations',
      }[label.trim()]
    const ready =
      endpoint &&
      page.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/' + endpoint))
    await page.locator('.wm-nav').getByRole('button', { name: label.trim(), exact: true }).click()
    await page.locator('.wm-nav-item.active').filter({ hasText: label.trim() }).waitFor()
    if (ready) assert.ok((await ready).ok(), label + ' did not request live data')
    if (real && (await page.locator('.wm-fulfillment-tabs-bar').count())) {
      await page.locator('.wm-fulfillment-tab').filter({ hasText: 'Picking & Packing' }).click()
      await page.locator('.wm-staff-chip-btn').first().click()
      await page.locator('#pick-owner').selectOption('@test-operator')
      await page.getByRole('button', { name: 'Confirm Assignment' }).click()
      await page.locator('.wm-staff-chip-btn').filter({ hasText: '@test-operator' }).waitFor()
    }
    const view = await page.locator('.wm-main').innerText()
    if (real)
      assert.doesNotMatch(
        view,
        /sahiru\.sheyan|SKU-R25|Araliya Agro Mills|42,860|NaN|undefined|Invalid Date/i,
        label,
      )
    else assert.match(view, /Demo mode/)
    assert.deepEqual(errors, [], label)
  }
  if (real) {
    await page.locator('.wm-nav').getByRole('button', { name: 'Settings' }).click()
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
    assert.equal(await page.locator('.sp-email-address strong').textContent(), profile.email)
    await page.getByText('Workspace preferences', { exact: true }).click()
    const toggle = page.locator('.sp-notification-settings [role=switch]')
    await toggle.click()
    await page.getByText('Preference conflict', { exact: false }).first().waitFor()
    assert.equal(await toggle.isChecked(), true)
    await toggle.click()
    await page.locator('.sp-notification-settings [role=switch]:not(:checked)').waitFor()
    await page.locator('.wm-save-feedback').waitFor({ state: 'hidden' })
    assert.equal(preferences, 2)
    expired = true
    await toggle.click()
    await page.locator('#username').waitFor()
    const storage = await page.evaluate(() => JSON.stringify(localStorage))
    for (const secret of [originalToken, token, code, password])
      assert.ok(!storage.includes(secret))
    assert.ok(calls.includes('/api/warehouse/picking-tasks/TEST-PICK/assign'))
    assert.ok(!calls.some((path) => path.startsWith('/api/warehouse/chat')))
  } else assert.deepEqual(calls, [])
  assert.deepEqual(errors, [])
  console.log('Warehouse', mode, 'passed all 14 pages and mode isolation checks.')
} catch (error) {
  console.error('Requests:', calls, 'Page errors:', errors)
  throw error
} finally {
  await browser.close()
}
