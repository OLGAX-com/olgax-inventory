import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const roles = [
  'Admin',
  'Supplier',
  'BranchManager',
  'BranchStaff',
  'WarehouseManager',
  'WarehouseStaff',
  'PurchasingManager',
]
const browser = await chromium.launch({
  headless: true,
  ...(process.env.AUREVIX_BROWSER_ARGS
    ? { args: JSON.parse(process.env.AUREVIX_BROWSER_ARGS) }
    : {}),
  ...(process.env.AUREVIX_BROWSER_PATH ? { executablePath: process.env.AUREVIX_BROWSER_PATH } : {}),
})

async function checkPortal(role) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(12000)
  const username = 'workspace-' + role.toLowerCase()
  const user = { id: username, username, roles: [role] }
  const profile = {
    username,
    name: 'Workspace account',
    displayName: 'Workspace account',
    theme: 'light',
    themePreference: 'light',
    notificationPreferences: [],
    company: '',
    phone: '',
    email: '',
    notifications: true,
    version: 0,
    role,
    isActive: true,
    address: '',
    photo: '',
    employeeId: '',
    facility: '',
    facilityCode: '',
    assignedZones: '',
    shiftHours: '',
    joinedDate: '',
    notificationsEnabled: true,
  }
  const errors = []
  const roleQueries = []
  let read = false
  let sent = false
  let cleared = 0
  const message = 'A shared chat test message'
  const contact = {
    id: 'private-peer',
    username: 'private-peer',
    displayName: 'Private Peer',
    role: role === 'Admin' ? 'Supplier' : 'Admin',
  }
  const conversation = {
    id: 'thread',
    contactId: contact.id,
    username: contact.username,
    displayName: contact.displayName,
    role: contact.role,
    lastMessageSequence: 1,
    lastMessagePreview: message,
    lastMessageAtUtc: '2026-12-16T10:00:00Z',
  }
  // Enough rows to force scrolling, including long previews and unread-free peers.
  const extraConversations = Array.from({ length: 9 }, (_, index) => ({
    ...conversation,
    id: `extra-thread-${index}`,
    contactId: `extra-peer-${index}`,
    username: `extra-peer-${index}`,
    displayName: `Extra contact ${index}`,
    lastMessageAtUtc: '2026-12-15T10:00:00Z',
    lastMessagePreview: 'Long message preview '.repeat(12),
    unreadCount: 0,
  }))
  page.on('pageerror', (error) => errors.push(error.message))
  try {
    await page.route('**/*', async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path === '/' || /^\/assets\/[\w.-]+\.(js|css)$/.test(path)) {
        const body = await readFile('dist' + (path === '/' ? '/index.html' : path))
        return route.fulfill({
          body,
          contentType:
            path === '/' ? 'text/html' : path.endsWith('.js') ? 'text/javascript' : 'text/css',
        })
      }
      if (!path.startsWith('/api/')) return route.abort()
      if (path === '/api/auth/login')
        return route.fulfill({
          json: {
            accessToken: 'browser-fixture-token',
            expiresAtUtc: new Date(Date.now() + 3600000).toISOString(),
          },
        })
      if (path === '/api/auth/me') return route.fulfill({ json: user })
      if (path === '/api/admin/access') return route.fulfill({ status: 204 })
      if (path === '/api/chat/conversations') {
        assert.equal(request.headers().authorization, 'Bearer browser-fixture-token')
        if (request.method() === 'POST') {
          assert.equal(request.postDataJSON().contactId, contact.username)
          return route.fulfill({ status: 200, json: { ...conversation, unreadCount: 0 } })
        }
        return route.fulfill({
          json: [
            {
              ...conversation,
              lastMessageSequence: sent ? 2 : 1,
              lastMessagePreview: cleared ? null : sent || message,
              clearedThroughSequence: cleared,
              unreadCount: read ? 0 : 1,
            },
            ...extraConversations,
          ],
        })
      }
      if (path === '/api/chat/contacts') {
        const requestedRole = new URL(request.url()).searchParams.get('role')
        roleQueries.push(requestedRole)
        const items = !requestedRole || requestedRole === contact.role ? [contact] : []
        return route.fulfill({
          json: { items, page: 1, pageSize: 20, totalCount: items.length, hasMore: false },
        })
      }
      if (path === '/api/chat/conversations/thread/clear') {
        assert.equal(request.method(), 'POST')
        cleared = sent ? 2 : 1
        return route.fulfill({ json: { clearedThroughSequence: cleared } })
      }
      if (path === '/api/chat/conversations/thread/read') {
        read = true
        return route.fulfill({ status: 204 })
      }
      if (path === '/api/chat/conversations/thread/messages') {
        const incoming = {
          id: 'message',
          sequence: 1,
          isMine: false,
          body: message,
          createdAtUtc: '2026-12-16T10:00:00Z',
        }
        if (request.method() === 'POST') {
          sent = request.postDataJSON().body
          return route.fulfill({
            status: 201,
            json: { ...incoming, id: 'reply', sequence: 2, isMine: true, body: sent },
          })
        }
        return route.fulfill({
          json: {
            messages: cleared
              ? []
              : sent
                ? [incoming, { ...incoming, id: 'reply', sequence: 2, isMine: true, body: sent }]
                : [incoming],
            hasMore: false,
            clearedThroughSequence: cleared,
          },
        })
      }
      if (path === '/api/purchasing/supplier-portal') {
        assert.equal(request.headers().authorization, 'Bearer browser-fixture-token')
        return route.fulfill({
          json: {
            profile,
            orders: [],
            proposals: [],
            contacts: [],
            drafts: [],
            events: [
              {
                id: 'supplier-response',
                incoming: true,
                dismissed: false,
                read: false,
                kind: 'Purchase order',
                reference: 'PO-FIXTURE',
                status: 'Accepted',
                text: 'Supplier accepted the order',
                at: '2026-12-16T10:00:00Z',
              },
              {
                id: 'outgoing',
                incoming: false,
                dismissed: false,
                read: false,
                kind: 'Purchase order',
                reference: 'OUTGOING-FIXTURE',
                status: 'Issued',
                text: 'Outgoing update',
                at: '2026-12-16T10:00:00Z',
              },
            ],
          },
        })
      }
      if (path === '/api/supplier/workspace')
        return route.fulfill({
          json: {
            profile,
            orders: [],
            proposals: [],
            contacts: [],
            events: [],
            drafts: null,
          },
        })
      if (path === '/api/warehouse/workspace')
        return route.fulfill({
          json: {
            profile,
            overview: {
              summary: { totalSkus: 0, inStockCount: 0, lowStockCount: 0, outOfStockCount: 0 },
              inventory: [],
              shelfLocations: [],
              zones: [],
              recentLogs: [],
            },
            requests: [],
            pickingTasks: [],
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
          },
        })
      return route.fulfill({
        status: 503,
        json: { message: 'Unrelated workspace intentionally unavailable' },
      })
    })
    await page.goto('http://127.0.0.1:5173/')
    await page.locator('#username').fill(username)
    await page.locator('#password').fill('browser-fixture-only')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    if (role === 'PurchasingManager') {
      // The draft service is deliberately offline. These pages use independent APIs.
      const sidebar = page.locator('.portal-sidebar')
      await sidebar.getByRole('button', { name: 'Branch Requests' }).click()
      await page.getByText('Supplier accepted the order', { exact: true }).waitFor()
      assert.equal(await page.locator('.sp-chat-page, .sp-chat-composer').count(), 0)
      assert.equal(await page.locator('h1').count(), 1)
      await sidebar.getByRole('button', { name: 'Settings' }).click()
      await page.getByRole('heading', { name: 'Change password', exact: true }).waitFor()
      assert.equal(await page.locator('h1').count(), 1)
      assert.equal(await page.locator('main main').count(), 0)
    }
    const nav = page
      .getByRole('navigation')
      .getByRole('button', { name: /^Chat(?:\s|$)/ })
      .filter({ visible: true })
    await nav.locator('.sp-chat-nav-unread').waitFor()
    const bell = page.locator('.portal-bell')
    await bell.locator('.portal-bell-count').waitFor()
    await bell.click()
    const panel = page.locator('.portal-notification-panel')
    await panel.getByText('Unread chat messages', { exact: true }).waitFor()
    assert.match(await panel.innerText(), /1 unread message/)
    if (role === 'PurchasingManager') {
      await panel.getByText('Purchase order PO-FIXTURE', { exact: true }).waitFor()
      assert.equal(
        await panel.getByText('Purchase order OUTGOING-FIXTURE', { exact: true }).count(),
        0,
      )
      assert.equal(await panel.locator('.portal-notification-dismiss').count(), 0)
    }
    await panel.getByRole('button', { name: 'Open Chat' }).click()
    await panel.waitFor({ state: 'hidden' })
    const chat = page.getByRole('region', { name: 'Private chat' })
    await chat.locator('.sp-chat-history').getByText(message, { exact: true }).waitFor()
    assert.equal(read, true)
    await nav.locator('.sp-chat-nav-unread').waitFor({ state: 'detached' })
    await bell.click()
    await panel.waitFor()
    assert.equal(await panel.getByText('Unread chat messages', { exact: true }).count(), 0)
    await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'hidden' })

    await chat.getByRole('button', { name: /New Private Chat/ }).click()
    const dialog = chat.getByRole('dialog')
    await dialog.getByPlaceholder('Search username or display name...').fill('Private Peer')
    const roleFilter = dialog.getByLabel('Filter contacts by role')
    const matchingRole = role === 'Admin' ? 'Supplier' : 'Admin'
    const nonMatchingRole = matchingRole === 'Admin' ? 'Supplier' : 'Admin'
    await roleFilter.selectOption(nonMatchingRole)
    await dialog.getByText('No active users match this search.').waitFor()
    await roleFilter.selectOption(matchingRole)
    await dialog.getByRole('button', { name: /Private Peer.*private-peer/i }).click()
    assert.ok(
      roleQueries.includes(matchingRole),
      'Role selection should be sent to the paginated contacts API',
    )
    await dialog.getByRole('button', { name: /Start Private Conversation/ }).click()
    await dialog.waitFor({ state: 'hidden' })
    await chat.getByRole('textbox', { name: 'Type a message' }).fill('Test reply')
    await chat.getByRole('button', { name: /^Send/ }).click()
    await chat.locator('.sp-chat-history').getByText('Test reply', { exact: true }).waitFor()
    assert.equal(sent, 'Test reply')
    assert.equal(await chat.getByText('Message sent.', { exact: true }).count(), 0)
    assert.equal(await page.getByRole('heading', { name: 'Private Chat', exact: true }).count(), 1)
    for (const selector of [
      '.sp-chat-page',
      '.sp-chat-directory',
      '.sp-chat-history',
      '.sp-chat-composer',
    ]) {
      assert.equal(await page.locator(selector).count(), 1, role + ' ' + selector)
    }
    // Every preview must remain within its own clickable row, even in a full directory.
    const checkContactRows = () =>
      chat.locator('.sp-chat-contacts').evaluate((list) => {
        const rows = Array.from(list.querySelectorAll(':scope > button'))
        const fits = rows.every((row, index) => {
          const bounds = row.getBoundingClientRect()
          const copy = row.querySelector('.sp-chat-contact-copy').getBoundingClientRect()
          const next = rows[index + 1]?.getBoundingClientRect()
          return (
            copy.top >= bounds.top - 1 &&
            copy.bottom <= bounds.bottom + 1 &&
            copy.right <= bounds.right + 1 &&
            (!next || bounds.bottom <= next.top + 1)
          )
        })
        return { count: rows.length, fits, scrollable: list.scrollHeight > list.clientHeight }
      })
    assert.deepEqual(await checkContactRows(), { count: 10, fits: true, scrollable: true })
    if (role === 'PurchasingManager') {
      assert.equal(
        await page.locator('.p-screen-P09 > .p01-eyebrow, .p-screen-P09 > .p01-subtitle').count(),
        0,
      )
      assert.equal(await page.locator('.portal-topbar').isVisible(), true)
    }
    const appearance = await chat.evaluate((element) => {
      const frame = element.closest('.sp-chat-workspace')
      const layout = element.querySelector('.sp-chat-layout')
      const composer = element.querySelector('.sp-chat-composer input')
      const title = element.querySelector('h1')
      return {
        frame: Boolean(frame),
        layoutHeight: Math.round(layout.getBoundingClientRect().height),
        layoutWidth: Math.round(layout.getBoundingClientRect().width),
        top: Math.round(element.getBoundingClientRect().top),
        font: getComputedStyle(title).fontFamily,
        fontSize: getComputedStyle(title).fontSize,
        inputHeight: Math.round(composer.getBoundingClientRect().height),
      }
    })
    assert.equal(appearance.frame, true)
    assert.equal(appearance.fontSize, '28px')
    assert.equal(appearance.inputHeight, 44)
    const clearButton = chat.getByRole('button', { name: 'Clear chat', exact: true })
    await clearButton.click()
    let confirmation = chat.getByRole('alertdialog')
    await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click()
    assert.equal(cleared, 0)
    await clearButton.click()
    confirmation = chat.getByRole('alertdialog')
    await confirmation.getByRole('button', { name: 'Clear chat', exact: true }).click()
    await confirmation.waitFor({ state: 'hidden' })
    await chat.getByText('No messages yet. Start a conversation below.', { exact: true }).waitFor()
    assert.equal(cleared, 2)
    assert.equal(await chat.locator('.sp-chat-bubble').count(), 0)
    await page.setViewportSize({ width: 390, height: 844 })
    await chat.getByRole('textbox', { name: 'Type a message' }).scrollIntoViewIfNeeded()
    const fitsViewport = await chat.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      return bounds.left >= 0 && bounds.right <= innerWidth + 1
    })
    assert.equal(fitsViewport, true, 'Chat should fit a mobile viewport')
    assert.deepEqual(await checkContactRows(), { count: 10, fits: true, scrollable: true })
    assert.deepEqual(errors, [])
    console.log(
      role + ' navigation, unread count, contact search, history, sending and clear passed',
    )
    return appearance
  } finally {
    await page.close()
  }
}

async function checkLiveExchange() {
  const api = new URL(process.env.AUREVIX_CHAT_TEST_API)
  assert.equal(api.hostname, '127.0.0.1')
  const from = process.env.AUREVIX_CHAT_TEST_SENDER
  const to = process.env.AUREVIX_CHAT_TEST_RECIPIENT
  const password = process.env.AUREVIX_CHAT_TEST_PASSWORD
  assert.ok(from && to && password)

  async function signIn(username) {
    const page = await browser.newPage()
    page.setDefaultTimeout(15000)
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname.startsWith('/api/')) {
        const response = await route.fetch({
          url: new URL(url.pathname + url.search, api).href,
          maxRedirects: 0,
        })
        return route.fulfill({ response })
      }
      if (url.pathname === '/' || /^\/assets\/[\w.-]+\.(js|css)$/.test(url.pathname)) {
        const body = await readFile('dist' + (url.pathname === '/' ? '/index.html' : url.pathname))
        return route.fulfill({
          body,
          contentType:
            url.pathname === '/'
              ? 'text/html'
              : url.pathname.endsWith('.js')
                ? 'text/javascript'
                : 'text/css',
        })
      }
      return route.abort()
    })
    await page.goto('http://127.0.0.1:5173/')
    await page.locator('#username').fill(username)
    await page.locator('#password').fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page
      .getByRole('navigation')
      .getByRole('button', { name: /^Chat(?:\s|$)/ })
      .filter({ visible: true })
      .click()
    return { page, chat: page.getByRole('region', { name: 'Private chat' }) }
  }

  async function send(chat, body) {
    await chat.getByRole('textbox', { name: 'Type a message' }).fill(body)
    await chat.getByRole('button', { name: /^Send/ }).click()
    await chat.locator('.sp-chat-history').getByText(body, { exact: true }).waitFor()
  }

  const sender = await signIn(from)
  await sender.chat.getByRole('button', { name: /New Private Chat/ }).click()
  const dialog = sender.chat.getByRole('dialog')
  await dialog.getByPlaceholder('Search username or display name...').fill(to)
  const contact = dialog.getByRole('button', { name: new RegExp(to, 'i') })
  assert.match(await contact.innerText(), /Supplier/)
  await contact.click()
  await dialog.getByRole('button', { name: /Start Private Conversation/ }).click()
  await send(sender.chat, 'Hello from the isolated Admin account')
  const recipient = await signIn(to)
  await recipient.chat
    .locator('.sp-chat-history')
    .getByText('Hello from the isolated Admin account', { exact: true })
    .waitFor()
  await send(recipient.chat, 'Reply from the isolated Supplier account')
  await sender.chat
    .locator('.sp-chat-history')
    .getByText('Reply from the isolated Supplier account', { exact: true })
    .waitFor()
  await recipient.page.close()
  await sender.page.close()

  const restored = await signIn(from)
  await restored.chat
    .locator('.sp-chat-history')
    .getByText('Reply from the isolated Supplier account', { exact: true })
    .waitFor()
  await restored.page.locator('.sp-chat-nav-unread').waitFor({ state: 'detached' })
  await restored.page.close()
  console.log('Live Admin and Supplier exchange, fresh login history and read cursor passed')
}

try {
  if (process.env.AUREVIX_CHAT_TEST_API) {
    await checkLiveExchange()
  } else {
    const results = []
    if (process.env.AUREVIX_BROWSER_SEQUENTIAL === '1') {
      for (const role of roles) results.push((await Promise.allSettled([checkPortal(role)]))[0])
    } else results.push(...(await Promise.allSettled(roles.map(checkPortal))))
    const failures = results.flatMap((result, index) =>
      result.status === 'rejected'
        ? [roles[index] + ' ' + String(result.reason).split('\n').slice(0, 6).join('\n')]
        : [],
    )
    if (failures.length) throw new AggregateError(failures)
    const reference = results[roles.indexOf('BranchManager')].value
    for (const [index, result] of results.entries()) {
      assert.equal(result.value.font, reference.font, roles[index] + ' chat font')
      assert.equal(result.value.layoutHeight, reference.layoutHeight, roles[index] + ' chat height')
      assert.ok(
        Math.abs(result.value.layoutWidth - reference.layoutWidth) <= 20,
        roles[index] + ' chat width',
      )
      assert.ok(
        Math.abs(result.value.top - reference.top) <= 4,
        roles[index] + ' chat vertical position',
      )
    }
  }
} finally {
  await browser.close()
}
