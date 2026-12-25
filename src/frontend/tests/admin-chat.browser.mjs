// Requires Demo preview :4173 and an isolated headless Chrome debug endpoint :9227.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { demoPassword } from '../src/services/mock/data/demoUsers.ts'

const targets = await (await fetch('http://127.0.0.1:9227/json')).json()
const ws = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }))
let sequence = 0
const pending = new Map(),
  api = [],
  errors = []
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  if (message.id) {
    const task = pending.get(message.id)
    pending.delete(message.id)
    message.error ? task.reject(message.error) : task.resolve(message.result)
  } else if (
    message.method === 'Network.requestWillBeSent' &&
    new URL(message.params.request.url).pathname.startsWith('/api')
  )
    api.push(message.params.request.url)
  else if (message.method === 'Runtime.exceptionThrown')
    errors.push(message.params.exceptionDetails.text)
})
const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++sequence
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })
const evaluate = async (expression) => {
  const result = await call('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  })
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
  return result.result.value
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const waitFor = async (expression) => {
  for (let index = 0; index < 120; index++) {
    if (await evaluate(expression)) return
    await pause(50)
  }
  throw new Error('Timed out: ' + expression)
}
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
const input = (selector, value, textarea = false) =>
  evaluate(
    `(() => { const element = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(${textarea ? 'HTMLTextAreaElement' : 'HTMLInputElement'}.prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event('input', { bubbles: true })) })()`,
  )
const key = async (key, code, keyCode, modifiers = 0) => {
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    modifiers,
  })
  await call('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    modifiers,
  })
}
const escape = () => key('Escape', 'Escape', 27)
const navigate = (index) =>
  evaluate(`document.querySelectorAll('.av-admin-nav button')[${index}].click()`)
const chat = async () => {
  await navigate(6)
  await waitFor('!!document.querySelector(".av-a11-workspace")')
}
const login = async (username = 'himath.kaveesha') => {
  await waitFor('!!document.querySelector("#username")')
  await input('#username', username)
  await input('#password', demoPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
}
const logout = async () => {
  await click('.av-admin-account summary')
  await click('.av-admin-account-menu button:last-child')
  await waitFor('!!document.querySelector("#username")')
}
const modal = async () => {
  await click('.av-a11-new')
  await waitFor('!!document.querySelector("dialog[open]")')
}
const lookup = async (query) => {
  await input('.av-a11-lookup-input input', query)
  await pause(35)
}
const composer = (text) => input('.av-a11-composer textarea', text, true)
const messageText = () => evaluate('document.querySelector(".av-a11-messages").textContent')
const count = () => evaluate('document.querySelectorAll(".av-a11-contacts > li").length')
const storage = () =>
  evaluate('JSON.stringify({local:{...localStorage},session:{...sessionStorage}})')
const folder = join(tmpdir(), 'aurevix-admin-chat-review')
const screenshot = async (name, full = true) => {
  const result = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: full,
  })
  await writeFile(join(folder, name), Buffer.from(result.data, 'base64'))
}
const width = (value) =>
  call('Emulation.setDeviceMetricsOverride', {
    width: value,
    height: 1070,
    deviceScaleFactor: 1,
    mobile: false,
  })
let priorStorage
try {
  await mkdir(folder, { recursive: true })
  await call('Network.enable')
  await call('Runtime.enable')
  await call('Page.enable')
  await width(1440)
  await call('Page.navigate', { url: 'http://127.0.0.1:4173/?a11=' + Date.now() + '#/admin/chat' })
  await login()
  await waitFor('!!document.querySelector(".av-a11-workspace")')
  priorStorage = await storage()
  await evaluate(
    'localStorage.setItem("aurevix.purchasing.demo.v1", "a11-preserve-purchasing"); localStorage.setItem("aurevix.purchasing.private-chat.v1:other-account", "a11-do-not-read-private-state")',
  )
  const unchangedStorage = await storage()
  assert.equal(await evaluate('location.hash'), '#/admin/chat')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Chat',
  )
  assert.equal(await count(), 4)
  assert.equal(await evaluate('document.querySelector(".av-a11-unread").textContent'), '2')
  assert.equal(await evaluate('document.querySelectorAll(".av-a11-messages > li").length'), 5)
  assert.match(
    await evaluate('document.querySelector(".av-a11-content").textContent'),
    /Fictional conversations.*Session memory only/s,
  )
  assert.match(
    await evaluate('document.querySelector(".av-a11-privacy").textContent'),
    /No end-to-end encryption/,
  )
  await screenshot('initial-chat-light-1440.png')
  for (const theme of ['light', 'dark']) {
    if (
      (await evaluate(
        'document.querySelector(".aurevix-admin").classList.contains("av-dashboard-layout--dark")',
      )) !==
      (theme === 'dark')
    )
      await click('.av-admin-theme')
    for (const value of [320, 390, 600, 768, 900, 901, 1024, 1280, 1440]) {
      await width(value)
      await evaluate('document.fonts.ready.then(()=>true)')
      await pause(30)
      assert.ok(
        await evaluate(
          'document.documentElement.scrollWidth <= document.documentElement.clientWidth',
        ),
        'Page overflow ' + theme + ' ' + value,
      )
      await waitFor(
        '[...document.querySelectorAll(".aurevix-admin img")].every(image=>image.complete && image.naturalWidth>0)',
      )
      assert.deepEqual(
        await evaluate(
          '[...document.querySelectorAll(".av-admin-nav button")].map(button=>button.disabled)',
        ),
        Array(7).fill(false),
      )
      await screenshot('chat-' + theme + '-' + value + '.png')
      if (value <= 600) {
        await click('[data-chat-contact="demo-BranchStaff"]')
        await waitFor(
          'getComputedStyle(document.querySelector(".av-a11-conversation")).display !== "none"',
        )
        await waitFor('document.activeElement.tagName === "TEXTAREA"')
        assert.ok(
          await evaluate('document.documentElement.scrollWidth <= innerWidth'),
          'Conversation overflow ' + value,
        )
        await screenshot('conversation-' + theme + '-' + value + '.png')
        await click('.av-a11-back')
        await waitFor(
          'getComputedStyle(document.querySelector(".av-a11-directory")).display !== "none"',
        )
        await waitFor(
          'document.activeElement.getAttribute("data-chat-contact") === "demo-BranchStaff"',
        )
      }
    }
    const geometry = await evaluate(
      'Object.fromEntries([".av-a11-directory",".av-a11-conversation",".av-a11-new"].map(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return [selector,[r.width,r.height]]}))',
    )
    assert.deepEqual(geometry, {
      '.av-a11-directory': [346, 684],
      '.av-a11-conversation': [746, 684],
      '.av-a11-new': [220, 44],
    })
    assert.ok(
      await evaluate(
        'document.querySelector(".av-a11-history").scrollHeight <= document.querySelector(".av-a11-history").clientHeight + 1',
      ),
      'All five sample bubbles fit at the desktop design size',
    )
    await modal()
    assert.equal(
      await evaluate('document.activeElement.matches(".av-a11-lookup-input input")'),
      true,
    )
    assert.equal(await evaluate('document.querySelector(".av-a11-start-submit").disabled'), true)
    await lookup('nimal')
    await waitFor('document.querySelectorAll(".av-a11-lookup-results li").length === 1')
    await screenshot('start-chat-' + theme + '.png', false)
    for (let i = 0; i < 12; i++) {
      await key('Tab', 'Tab', 9)
      assert.equal(
        await evaluate('document.querySelector("dialog[open]").contains(document.activeElement)'),
        true,
      )
    }
    for (let i = 0; i < 10; i++) {
      await key('Tab', 'Tab', 9, 8)
      assert.equal(
        await evaluate('document.querySelector("dialog[open]").contains(document.activeElement)'),
        true,
      )
    }
    await escape()
    await waitFor('!document.querySelector("dialog[open]")')
    await waitFor('document.activeElement.matches(".av-a11-new")')
  }
  await click('[data-chat-contact="demo-BranchStaff"]')
  await waitFor('!document.querySelector(".av-a11-unread")')
  await input('.av-a11-search input', 'nobody')
  assert.equal(await count(), 0)
  assert.match(
    await evaluate('document.querySelector(".av-a11-directory").textContent'),
    /No conversations match/,
  )
  await input('.av-a11-search input', '@NIMAL')
  assert.equal(await count(), 1)
  await input('.av-a11-search input', 'warehouse')
  assert.equal(await count(), 1)
  await input('.av-a11-search input', '')
  await evaluate('document.querySelector(".av-a11-contacts button").focus()')
  await key('ArrowDown', 'ArrowDown', 40)
  await waitFor('document.querySelector(".av-a11-recipient").textContent.includes("Sandeepa")')
  await key('End', 'End', 35)
  await waitFor('document.querySelector(".av-a11-recipient").textContent.includes("Demo Supplier")')
  await modal()
  await evaluate('document.querySelector("dialog form").requestSubmit()')
  assert.match(
    await evaluate('document.querySelector(".av-access-errors").textContent'),
    /registered username/,
  )
  await lookup('has spaces')
  assert.equal(await evaluate('document.querySelector(".av-a11-start-submit").disabled'), true)
  await lookup('himath.kaveesha')
  await waitFor('document.querySelector(".av-a11-lookup-summary").textContent.includes("yourself")')
  await lookup('not.registered')
  await waitFor('!!document.querySelector(".av-a11-no-results")')
  await lookup('dilini.fernando')
  await waitFor('!!document.querySelector(".av-a11-no-results")')
  await lookup('@NIMAL')
  await waitFor('document.querySelectorAll(".av-a11-lookup-results li").length === 1')
  await click('.av-a11-start-submit')
  await waitFor('!document.querySelector("dialog[open]")')
  assert.equal(await count(), 4)
  await waitFor('document.activeElement.tagName === "TEXTAREA"')
  await modal()
  await lookup('demo.')
  await waitFor('document.querySelectorAll(".av-a11-lookup-results li").length > 1')
  assert.equal(await evaluate('document.querySelector(".av-a11-start-submit").disabled'), true)
  await evaluate('document.querySelector(".av-a11-lookup-results button").focus()')
  await key('End', 'End', 35)
  assert.equal(
    await evaluate(
      'document.querySelector(".av-a11-lookup-results li:last-child button").getAttribute("aria-pressed")',
    ),
    'true',
  )
  await escape()
  assert.equal(await count(), 4)
  await modal()
  await lookup('demo.dinuki')
  await waitFor('document.querySelectorAll(".av-a11-lookup-results li").length === 1')
  await click('.av-a11-start-submit')
  await waitFor('!document.querySelector("dialog[open]")')
  assert.equal(await count(), 5)
  assert.equal(await evaluate('document.querySelectorAll(".av-a11-messages > li").length'), 0)
  assert.match(
    await evaluate('document.querySelector(".av-a11-history").textContent'),
    /No messages yet/,
  )
  await composer('   ')
  assert.equal(await evaluate('document.querySelector(".av-a11-composer button").disabled'), true)
  await evaluate('document.querySelector(".av-a11-composer").requestSubmit()')
  assert.match(await evaluate('document.querySelector(".av-a11-error").textContent'), /1–2,000/)
  await composer('  Fictional A11 review message  ')
  await evaluate(
    'document.querySelector(".av-a11-composer").requestSubmit(); document.querySelector(".av-a11-composer").requestSubmit()',
  )
  await waitFor('document.querySelectorAll(".av-a11-messages > li").length === 1')
  assert.equal(await evaluate('document.querySelector("textarea").value'), '')
  assert.match(await messageText(), /Fictional A11 review message.*Local only · not delivered/)
  assert.match(
    await evaluate('document.querySelector(".av-a11-feedback").textContent'),
    /Nothing was delivered/,
  )
  assert.match(
    await evaluate('document.querySelector(".av-a11-contacts li:first-child").textContent'),
    /Fictional A11 review message/,
  )
  await composer('Retained unsent draft')
  await navigate(5)
  await waitFor('!!document.querySelector(".av-settings-profile-fields input")')
  await input('.av-settings-profile-fields input', 'Fictional retained A11 settings draft')
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }],
  })
  await evaluate('document.querySelectorAll(".av-settings-appearance button")[2].click()')
  await chat()
  await waitFor('!!document.querySelector(".av-dashboard-layout--dark")')
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'light' }],
  })
  await waitFor('!!document.querySelector(".av-dashboard-layout--light")')
  assert.equal(await evaluate('document.querySelector("textarea").value'), 'Retained unsent draft')
  assert.match(await messageText(), /Fictional A11 review message/)
  await evaluate('history.back()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields input")')
  assert.equal(
    await evaluate('document.querySelector(".av-settings-profile-fields input").value'),
    'Fictional retained A11 settings draft',
  )
  await evaluate('history.forward()')
  await waitFor('!!document.querySelector(".av-a11-workspace")')
  await click('.av-admin-theme')
  await waitFor('!!document.querySelector(".av-dashboard-layout--dark")')
  await navigate(5)
  await waitFor('!!document.querySelector(".av-settings-appearance")')
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-settings-appearance button")[1].getAttribute("aria-pressed")',
    ),
    'true',
  )
  await chat()
  await click('.av-dashboard-skip')
  assert.equal(await evaluate('document.activeElement.id'), 'admin-dashboard-content')
  assert.equal(await evaluate('location.hash'), '#/admin/chat')
  // Merge regression: both session-owned features must survive reciprocal navigation.
  await navigate(4)
  await waitFor('!!document.querySelector(".av-report-charts")')
  await click('.av-report-period')
  await click('.av-report-option-list button:first-child')
  await waitFor(
    'document.querySelector(".av-report-period").textContent.includes("Last 7") && !!document.querySelector(".av-report-charts")',
  )
  await click('.av-report-audit')
  await waitFor('!!document.querySelector(".av-audit-events")')
  assert.equal(await evaluate('location.hash'), '#/admin/audit-logs')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Reports',
  )
  await input('.av-audit-search input', 'PV-DEMO-008')
  await waitFor('document.querySelectorAll("[data-audit-id]").length === 1')
  assert.match(
    await evaluate('document.querySelector(".av-audit-details").textContent'),
    /PV-DEMO-008/,
  )
  await chat()
  assert.equal(await evaluate('document.querySelector("textarea").value'), 'Retained unsent draft')
  assert.match(await messageText(), /Fictional A11 review message/)
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Chat',
  )
  await evaluate('history.back()')
  await waitFor('!!document.querySelector(".av-audit-events")')
  assert.equal(
    await evaluate('document.querySelector(".av-audit-search input").value'),
    'PV-DEMO-008',
  )
  assert.equal(
    await evaluate('document.querySelector("[data-audit-id][aria-pressed=true]").dataset.auditId'),
    'LOG-002',
  )
  await click('.av-audit-reports')
  await waitFor('!!document.querySelector(".av-report-charts")')
  assert.match(await evaluate('document.querySelector(".av-report-period").textContent'), /Last 7/)
  await click('.av-report-audit')
  await waitFor('!!document.querySelector(".av-audit-events")')
  await navigate(5)
  await waitFor('!!document.querySelector(".av-settings-appearance")')
  assert.equal(
    await evaluate('document.querySelector(".av-settings-profile-fields input").value'),
    'Fictional retained A11 settings draft',
  )
  await evaluate('document.querySelectorAll(".av-settings-appearance button")[2].click()')
  for (const theme of ['light', 'dark']) {
    await call('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: theme }],
    })
    await chat()
    await waitFor('!!document.querySelector(".av-dashboard-layout--' + theme + '")')
    await navigate(4)
    await waitFor('!!document.querySelector(".av-report-charts")')
    await click('.av-report-audit')
    await waitFor(
      '!!document.querySelector(".av-audit-events") && !!document.querySelector(".av-dashboard-layout--' +
        theme +
        '")',
    )
    assert.equal(
      await evaluate('document.querySelector(".av-audit-search input").value'),
      'PV-DEMO-008',
    )
  }
  await navigate(0)
  await waitFor('!!document.querySelector(".av-admin-recent-activity")')
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll(".av-admin-recent-activity button,.av-admin-recent-activity a")].some(element=>/audit/i.test(element.textContent))',
    ),
    false,
  )
  await chat()
  for (const value of [320, 768]) {
    await width(value)
    await modal()
    await lookup('nimal')
    await waitFor('document.querySelectorAll(".av-a11-lookup-results li").length === 1')
    assert.ok(
      await evaluate(
        'document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth',
      ),
    )
    for (let tab = 0; tab < 10; tab++) {
      await key('Tab', 'Tab', 9)
      assert.equal(
        await evaluate('document.querySelector("dialog").contains(document.activeElement)'),
        true,
      )
    }
    await screenshot('start-responsive-' + value + '.png', false)
    await escape()
  }
  await width(1440)
  assert.equal(await storage(), unchangedStorage)
  await logout()
  assert.equal(await evaluate('location.hash'), '')
  await login()
  await waitFor('!!document.querySelector(".av-admin-kpis")')
  await chat()
  assert.equal(await count(), 4)
  assert.doesNotMatch(await messageText(), /Fictional A11 review message/)
  assert.equal(await evaluate('document.querySelector("textarea").value'), '')
  await composer('Reload resets this draft')
  await call('Page.reload')
  await login()
  await waitFor('!!document.querySelector(".av-a11-workspace")')
  assert.equal(await count(), 4)
  assert.equal(await evaluate('document.querySelector("textarea").value'), '')
  // The same Admin deep link must never render A11 for a Purchasing session.
  await call('Page.navigate', {
    url: 'http://127.0.0.1:4173/?a11-isolation=' + Date.now() + '#/admin/chat',
  })
  await login('demo.dinuki')
  await waitFor('!!document.querySelector(".p01")')
  assert.equal(
    await evaluate('!!document.querySelector(".av-a11-workspace, .av-admin-nav")'),
    false,
  )
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.private-chat.v1:other-account")'),
    'a11-do-not-read-private-state',
  )

  // Isolated component entry exercises unavailable/error states without altering application auth.
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: { host: '127.0.0.1', port: 4175, strictPort: true },
    plugins: [
      {
        name: 'a11-browser-fixture',
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            if (!request.url?.startsWith('/__a11')) return next()
            const html = await server.transformIndexHtml(
              request.url,
              '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body><div id="root"></div><script type="module" src="/src/modules/admin/chat/tests/chatFixture.tsx"></script></body></html>',
            )
            response.setHeader('Content-Type', 'text/html')
            response.end(html)
          })
        },
      },
    ],
  })
  try {
    await vite.listen()
    for (const scenario of [
      'loading',
      'error',
      'empty',
      'search-error',
      'search-race',
      'send-error',
      'real',
      'unauthorized',
    ]) {
      await call('Page.navigate', { url: 'http://127.0.0.1:4175/__a11?scenario=' + scenario })
      if (scenario === 'real' || scenario === 'unauthorized') {
        await waitFor('!!document.querySelector(".av-admin-load-state[role=alert]")')
        assert.match(
          await evaluate('document.querySelector(".av-admin-load-state").textContent'),
          scenario === 'real' ? /unavailable in REAL mode/ : /Admin access is required/,
        )
        assert.equal(
          await evaluate(
            'document.querySelectorAll(".av-a11-contacts li, .av-a11-messages li").length',
          ),
          0,
        )
        assert.equal(await evaluate('document.querySelector(".av-a11-new").disabled'), true)
        await screenshot(scenario + '-unavailable.png')
        continue
      }
      if (scenario === 'loading')
        await waitFor('!!document.querySelector(".av-admin-load-state[role=status]")')
      if (scenario === 'error') {
        await waitFor('!!document.querySelector(".av-admin-load-state[role=alert]")')
        await click('.av-admin-load-state button')
      }
      await waitFor('!!document.querySelector(".av-a11-workspace")')
      if (scenario === 'empty') {
        assert.equal(await count(), 0)
        assert.match(
          await evaluate('document.querySelector(".av-a11-directory").textContent'),
          /No conversations yet/,
        )
        await screenshot('empty.png')
      }
      if (scenario === 'search-error') {
        await modal()
        await lookup('nimal')
        await waitFor(
          'document.querySelector(".av-a11-lookup-summary").textContent.includes("Fixture search failure")',
        )
        await click('dialog .av-access-secondary')
        await waitFor('document.querySelectorAll(".av-a11-lookup-results li").length===1')
        await escape()
      }
      if (scenario === 'search-race') {
        await modal()
        await lookup('nimal')
        await lookup('demo.dinuki')
        await pause(450)
        assert.equal(
          await evaluate(
            'document.querySelector(".av-a11-lookup-results").textContent.includes("demo.dinuki")',
          ),
          true,
        )
        assert.doesNotMatch(
          await evaluate('document.querySelector(".av-a11-lookup-results").textContent'),
          /Nimal/,
        )
        await escape()
      }
      if (scenario === 'send-error') {
        await composer('Retain failed message')
        await evaluate('document.querySelector(".av-a11-composer").requestSubmit()')
        await waitFor('!!document.querySelector(".av-a11-error")')
        assert.equal(
          await evaluate('document.querySelector("textarea").value'),
          'Retain failed message',
        )
        assert.equal(await evaluate('document.querySelectorAll(".av-a11-messages li").length'), 5)
      }
    }
  } finally {
    await vite.close()
  }
  assert.equal(api.length, 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS A11: direct/sidebar/history/skip navigation; Admin authorization/Purchasing isolation; directory and registered-only lookup; self/duplicate/invalid/no-results; modal cancel/focus/trapped Tab/arrows; unread/selection; local message validation/double-send suppression/previews/drafts; logout/reload resets; storage untouched; A04 drafts + Light/Dark/System/header override; A09/A11 state isolation and history, A10 reciprocal navigation/filters, correct sidebar parents, removed Dashboard Audit button; 9 widths × 2 themes + mobile conversation/back; Figma desktop geometry; loading/error/retry/empty/search race/search failure/send failure/REAL unavailable; zero API requests/runtime errors. Screenshots: ' +
      folder,
  )
} finally {
  if (priorStorage !== undefined) {
    await call('Page.navigate', { url: 'http://127.0.0.1:4173/?a11-cleanup' })
    await waitFor('!!document.querySelector("#username")')
    await evaluate(
      `(() => { const saved=${priorStorage}; localStorage.clear(); sessionStorage.clear(); for(const [key,value] of Object.entries(saved.local))localStorage.setItem(key,value); for(const [key,value] of Object.entries(saved.session))sessionStorage.setItem(key,value) })()`,
    )
  }
  await call('Emulation.setEmulatedMedia', { features: [] })
  ws.close()
}
