import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { demoUsers, demoPassword } from '../src/services/mock/data/demoUsers.ts'

const url = process.env.AUREVIX_FRONTEND_URL ?? 'http://127.0.0.1:5173'
const browser = await chromium.launch({
  headless: true,
  ...(process.env.AUREVIX_BROWSER_ARGS
    ? { args: JSON.parse(process.env.AUREVIX_BROWSER_ARGS) }
    : {}),
  ...(process.env.AUREVIX_BROWSER_PATH ? { executablePath: process.env.AUREVIX_BROWSER_PATH } : {}),
})
const output = process.env.AUREVIX_SCREENSHOT_DIR
if (output) await mkdir(output, { recursive: true })
const menus = {
  Admin: ['Dashboard', 'Products', 'Users & Roles', 'Branches', 'Reports', 'Settings', 'Chat'],
  BranchManager: [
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
  ],
  BranchStaff: ['Home', 'Scan', 'Requests', 'Exceptions', 'Profile', 'Settings', 'Chat'],
  WarehouseManager: [
    'Home',
    'Warehouse Inventory',
    'Request',
    'Stock Adjustments',
    'Storage Locations',
    'Exceptions',
    'SOP Audits',
    'KPI',
    'Staff Details',
    'History',
    'Reports',
    'Profile',
    'Settings',
    'Chat',
  ],
  WarehouseStaff: [
    'Home',
    'Scan Product',
    'SOP Audits',
    'KPI',
    'Locations',
    'Exceptions',
    'Profile',
    'Settings',
    'Chat',
  ],
  Supplier: [
    'Supplier Portal',
    'Purchase Order',
    'Proposal',
    'History',
    'Order Tracking',
    'Chat',
    'Profile',
    'Settings',
  ],
  PurchasingManager: [
    'Dashboard',
    'Low Stock & Replenishment',
    'Reports',
    'Draft Orders',
    'Order Management',
    'Quotations',
    'Branch Requests',
    'Draft History',
    'Chat',
    'Settings',
    'Tracking',
  ],
}

try {
  for (const [role, items] of Object.entries(menus)) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await context.newPage()
    const errors = [],
      apiCalls = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.route(
      (url) => url.pathname.startsWith('/api/'),
      (route) => {
        apiCalls.push(route.request().url())
        return route.abort()
      },
    )
    await page.goto(url)
    await page.locator('#username').fill(demoUsers.find((user) => user.role === role).username)
    await page.locator('#password').fill(demoPassword)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    const sidebar = page.locator('.portal-sidebar')
    const topbar = page.locator('.portal-topbar')
    await sidebar.waitFor({ state: 'visible' })
    assert.equal(await topbar.count(), 1, role)
    assert.equal(await sidebar.count(), 1, role)
    const nav = sidebar.locator('.portal-nav-item')
    assert.deepEqual(await nav.locator('.portal-nav-label').allTextContents(), items, role)
    assert.equal(await nav.first().getAttribute('aria-current'), 'page', role)
    const sidebarWidth = await sidebar.evaluate((el) =>
      Math.round(el.getBoundingClientRect().width),
    )
    assert.equal(sidebarWidth, 248, role)
    if (output) await page.screenshot({ path: join(output, role + '-desktop.png') })
    for (let i = 1; i < items.length; i++) {
      await nav.nth(i).click()
      await page.waitForFunction(
        (label) =>
          document.querySelector('.portal-nav-item[aria-current="page"] .portal-nav-label')
            ?.textContent === label,
        items[i],
      )
    }
    await nav.first().click()

    const themeButton = topbar.locator('.portal-icon-button:not(.portal-open-nav)')
    await themeButton.click()
    await page.waitForFunction(() => !!document.querySelector('.portal-chrome--dark'))
    await themeButton.click()
    await page.waitForFunction(() => !!document.querySelector('.portal-chrome--light'))
    {
      await topbar.locator('input[type=search]').fill('Settings')
      await topbar
        .locator('.portal-search-results button')
        .getByText('Settings', { exact: true })
        .click()
      await page.waitForFunction(
        () =>
          document.querySelector('.portal-nav-item[aria-current="page"] .portal-nav-label')
            ?.textContent === 'Settings',
      )
      await nav.first().click()
    }
    for (const width of [1200, 1024, 901, 900, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      const headerBox = await topbar.boundingBox()
      assert.ok(
        headerBox.x >= -1 && headerBox.x + headerBox.width <= width + 1,
        role + ' topbar width ' + width,
      )
      assert.equal(
        await topbar.locator('input[type=search]').isVisible(),
        true,
        role + ' search visibility at ' + width,
      )
      assert.equal(
        await topbar.locator('.portal-bell').isVisible(),
        true,
        role + ' bell visibility at ' + width,
      )
      if (width > 900) continue
      assert.equal(await sidebar.isVisible(), false, role)
      await topbar.getByRole('button', { name: 'Open navigation' }).click()
      await sidebar.waitFor({ state: 'visible' })
      if (output && width === 390)
        await page.screenshot({ path: join(output, role + '-mobile-menu.png') })
      assert.equal(
        await topbar.getByRole('button', { name: 'Open navigation' }).getAttribute('aria-expanded'),
        'true',
      )
      await page.keyboard.press('Escape')
      await sidebar.waitFor({ state: 'hidden' })
      await topbar.getByRole('button', { name: 'Open navigation' }).click()
      await sidebar.getByRole('button', { name: 'Close navigation' }).click()
      await sidebar.waitFor({ state: 'hidden' })
      await topbar.getByRole('button', { name: 'Open navigation' }).click()
      await nav.getByText('Settings', { exact: true }).click()
      await sidebar.waitFor({ state: 'hidden' })
      await page.waitForFunction(
        () =>
          document.querySelector('.portal-nav-item[aria-current="page"] .portal-nav-label')
            ?.textContent === 'Settings',
      )
      await topbar.getByRole('button', { name: 'Open navigation' }).click()
      await nav.first().click()
      await sidebar.waitFor({ state: 'hidden' })
    }
    const bell = topbar.locator('.portal-bell')
    const panel = page.locator('.portal-notification-panel')
    const account = topbar.locator('.portal-profile-button')
    const accountMenu = topbar.locator('.portal-account-menu')
    const support = page.locator('.portal-support-dialog')
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await bell.click()
      await panel.waitFor()
      assert.equal(await bell.getAttribute('aria-expanded'), 'true', role)
      const bounds = await panel.boundingBox()
      assert.ok(
        bounds.x >= -1 && bounds.x + bounds.width <= width + 1,
        role + ' notification bounds at ' + width,
      )
      assert.equal(
        await panel
          .locator('h2')
          .textContent()
          .then((t) => t.startsWith('Notifications')),
        true,
        role,
      )
      if (output && width !== 320)
        await page.screenshot({ path: join(output, role + '-notifications-' + width + '.png') })
      await account.click()
      await panel.waitFor({ state: 'hidden' })
      await accountMenu.waitFor()
      const menuBounds = await accountMenu.boundingBox()
      assert.ok(
        menuBounds.x >= -1 && menuBounds.x + menuBounds.width <= width + 1,
        role + ' account bounds',
      )
      assert.equal(
        await accountMenu.locator('.portal-account-identity strong').textContent(),
        demoUsers.find((user) => user.role === role).username,
        role,
      )
      assert.deepEqual(
        await accountMenu.locator('button').allTextContents(),
        role === 'PurchasingManager'
          ? ['View Profile', 'Settings', 'Private Chat', 'Reset Demo Data', 'Logout']
          : ['View Profile', 'Settings', 'Private Chat', 'Logout'],
        role,
      )
      await accountMenu.getByRole('button', { name: 'Settings', exact: true }).click()
      await page.waitForFunction(
        () =>
          document.querySelector('.portal-nav-item[aria-current="page"] .portal-nav-label')
            ?.textContent === 'Settings',
      )
      await account.click()
      await accountMenu.getByRole('button', { name: 'Private Chat', exact: true }).click()
      await page.waitForFunction(
        () =>
          document.querySelector('.portal-nav-item[aria-current="page"] .portal-nav-label')
            ?.textContent === 'Chat',
      )
      await account.click()
      await accountMenu.waitFor()
      await accountMenu.getByRole('button', { name: 'View Profile' }).click()
      await accountMenu.waitFor({ state: 'hidden' })
      await page.waitForFunction(
        (label) =>
          document.querySelector('.portal-nav-item[aria-current="page"] .portal-nav-label')
            ?.textContent === label,
        ['Admin', 'PurchasingManager'].includes(role) ? 'Settings' : 'Profile',
      )
      if (width <= 900) await topbar.getByRole('button', { name: 'Open navigation' }).click()
      await sidebar.getByRole('button', { name: 'Get Support', exact: true }).click()
      await support.waitFor({ state: 'visible' })
      const helpBounds = await support.boundingBox()
      assert.ok(
        helpBounds.x >= -1 && helpBounds.x + helpBounds.width <= width + 1,
        role + ' support bounds',
      )
      if (output && width === 390)
        await page.screenshot({ path: join(output, role + '-support.png') })
      await support.getByRole('button', { name: 'Open Chat' }).click()
      await support.waitFor({ state: 'hidden' })
      await page.waitForFunction(
        () =>
          document.querySelector('.portal-nav-item[aria-current="page"] .portal-nav-label')
            ?.textContent === 'Chat',
      )
      if (width <= 900) await sidebar.waitFor({ state: 'hidden' })
      // Escape closes the unified popover without affecting navigation.
      await bell.click()
      await page.keyboard.press('Escape')
      await panel.waitFor({ state: 'hidden' })
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await bell.click()
    if (['BranchManager', 'BranchStaff', 'WarehouseManager', 'WarehouseStaff'].includes(role)) {
      const mark = panel.getByRole('button', { name: 'Mark all as read' })
      if (await mark.isEnabled()) {
        await mark.click()
        await page.waitForFunction(() => !document.querySelector('.portal-bell-count'))
      }
    }
    if (role === 'Supplier') {
      const dismiss = panel.locator('.portal-notification-dismiss').first()
      const count = await panel.locator('.portal-notification-item').count()
      assert.ok(count > 0)
      await dismiss.click()
      await page.waitForFunction(
        (expected) => document.querySelectorAll('.portal-notification-item').length === expected,
        count - 1,
      )
    }
    await page.keyboard.press('Escape')
    await themeButton.click()
    await page.waitForFunction(() => !!document.querySelector('.portal-chrome--dark'))
    await bell.click()
    await panel.waitFor()
    assert.equal(
      await panel.evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(25, 36, 54)',
      role + ' dark notifications',
    )
    await page.keyboard.press('Escape')
    await topbar.locator('.portal-profile-button').click()
    await topbar
      .locator('.portal-account-menu')
      .getByRole('button', { name: 'Logout', exact: true })
      .click()
    await page.locator('#username').waitFor()
    assert.deepEqual(apiCalls, [], role + ' Demo must not make API requests')
    assert.deepEqual(errors, [], role + ' browser errors')
    console.log(
      role +
        ': role menu, every route, mobile drawer, theme, search, notification, support, profile and logout passed',
    )
    await context.close()
  }
} finally {
  await browser.close()
}
