// Node 24, temporary Playwright Chromium, Demo production preview on 4173.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoPassword, demoUsers } from '../src/services/mock/data/demoUsers.ts'
import { adminAuditAssets } from '../src/modules/admin/assets/auditAssets.ts'
import { launchTestBrowser } from './playwright-browser.mjs'

const admin = demoUsers.find((user) => user.role === 'Admin')
const purchasing = demoUsers.find((user) => user.role === 'PurchasingManager')
assert.ok(admin && purchasing)
const browser = await launchTestBrowser()
const context = await browser.newContext()
const cdp = await context.newCDPSession(await context.newPage())
const api = [],
  errors = []
cdp.on('Network.requestWillBeSent', (event) => {
  if (new URL(event.request.url).pathname.startsWith('/api')) api.push(event.request.url)
})
cdp.on('Runtime.exceptionThrown', (event) => errors.push(event.exceptionDetails.text))
const call = (method, params = {}) => cdp.send(method, params)
const evaluate = async (expression) => {
  const result = await call('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
  return result.result.value
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const waitFor = async (expression) => {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (await evaluate(expression)) return
    await pause(50)
  }
  throw new Error(`Timed out: ${expression}`)
}
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
const button = (text) =>
  evaluate(
    `(() => { const scope = document.querySelector('dialog[open]') || document; const element = [...scope.querySelectorAll('button')].find(button => button.textContent.trim() === ${JSON.stringify(text)}); if (!element) throw new Error('Missing button: ' + ${JSON.stringify(text)}); element.click() })()`,
  )
const setInput = (selector, value) =>
  evaluate(
    `(() => { const element = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event('input', { bubbles: true })) })()`,
  )
const field = (label, value) =>
  evaluate(
    `(() => { const label = [...document.querySelector('dialog[open]').querySelectorAll('label')].find(label => label.textContent.replace(/ \\*$/, '') === ${JSON.stringify(label)}); if (!label) throw new Error('Missing field: ' + ${JSON.stringify(label)}); const element = document.getElementById(label.htmlFor); Object.getOwnPropertyDescriptor(element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })()`,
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
const close = () => key('Escape', 'Escape', 27)
const submit = async () => {
  await evaluate('document.querySelector("dialog[open] form").requestSubmit()')
  await pause(50)
}
const login = async () => {
  await waitFor('!!document.querySelector("#username")')
  await setInput('#username', admin.username)
  await setInput('#password', demoPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
}
const folder = join(tmpdir(), 'aurevix-admin-audit-review')
const screenshot = async (name, full = true) => {
  const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full })
  await writeFile(join(folder, name), Buffer.from(shot.data, 'base64'))
}
const assetMap = new Map(
  Object.values(adminAuditAssets).flatMap((pair) =>
    Object.values(pair).map((asset) => [asset.src, asset]),
  ),
)
const seen = new Set()
const checkAssets = async () => {
  await waitFor('[...document.querySelectorAll(".aurevix-admin img")].every(image=>image.complete)')
  const images = await evaluate(
    '[...document.querySelectorAll(".aurevix-admin img")].filter(image=>image.getBoundingClientRect().width>0).map(image=>({src:image.getAttribute("src"),loaded:image.complete&&image.naturalWidth>0,width:image.offsetWidth,height:image.offsetHeight}))',
  )
  for (const image of images) {
    assert.equal(image.loaded, true, image.src)
    if (assetMap.has(image.src)) {
      const asset = assetMap.get(image.src)
      assert.equal(image.width, asset.width)
      assert.equal(image.height, asset.height)
      seen.add(image.src)
    }
  }
}

const select = (selector, value) =>
  evaluate(
    '(()=>{const e=document.querySelector(' +
      JSON.stringify(selector) +
      ');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set.call(e,' +
      JSON.stringify(value) +
      ');e.dispatchEvent(new Event("change",{bubbles:true}))})()',
  )
const ids = () =>
  evaluate('[...document.querySelectorAll("[data-audit-id]")].map(e=>e.dataset.auditId)')
const audit = async () => {
  await click('.av-report-audit')
  await waitFor('document.querySelectorAll("[data-audit-id]").length > 0')
}
const reports = async () => {
  await click('.av-audit-reports')
  await waitFor('!!document.querySelector(".av-report-charts")')
}
let previousStorage
try {
  await mkdir(folder, { recursive: true })
  await call('Network.enable')
  await call('Runtime.enable')
  await call('Page.enable')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1070,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await call('Page.navigate', { url: 'about:blank' })
  await waitFor('location.href === "about:blank"')
  await call('Page.navigate', { url: 'http://127.0.0.1:4173/#/admin/reports' })
  await login()
  await waitFor('!!document.querySelector(".av-report-charts")')
  previousStorage = await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")')
  await evaluate('localStorage.setItem("aurevix.purchasing.demo.v1","a09-preserve-purchasing")')
  await audit()
  assert.equal(await evaluate('location.hash'), '#/admin/audit-logs')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Reports',
  )
  assert.equal(await evaluate('document.activeElement.id'), 'admin-dashboard-content')
  assert.deepEqual(await ids(), ['LOG-001', 'LOG-002', 'LOG-003', 'LOG-004', 'LOG-005'])
  assert.equal(
    await evaluate('document.querySelector("[data-audit-id][aria-pressed=true]").dataset.auditId'),
    'LOG-002',
  )
  assert.match(
    await evaluate('document.querySelector(".av-audit-details").textContent'),
    /LOG-002.*PRODUCT_VARIANT_UPDATED.*Demo Administrator.*ProductVariant.*PV-DEMO-008.*22 Oct 2026.*09:20 AM/s,
  )
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-audit-comparison dd")].map(e=>e.textContent)',
    ),
    ['250g', '250 g'],
  )
  await evaluate('history.back()')
  await waitFor('!!document.querySelector(".av-report-charts")')
  await evaluate('history.forward()')
  await waitFor('!!document.querySelector(".av-audit-events")')
  await reports()
  await audit()
  await click('.av-dashboard-skip')
  assert.equal(await evaluate('location.hash'), '#/admin/audit-logs')
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-audit-content input:not([type=search]),.av-audit-content textarea,.av-audit-content [contenteditable]").length',
    ),
    0,
  )
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll(".av-audit-content button")].some(e=>/^(Create|Edit|Delete|Add|Save)\\b/i.test(e.textContent.trim()))',
    ),
    false,
  )
  for (const theme of ['light', 'dark']) {
    if (
      (await evaluate(
        'document.querySelector(".aurevix-admin").classList.contains("av-dashboard-layout--dark")',
      )) !==
      (theme === 'dark')
    )
      await click('.av-admin-theme')
    for (const width of [320, 390, 600, 768, 900, 901, 1024, 1280, 1440]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: 1070,
        deviceScaleFactor: 1,
        mobile: false,
      })
      await evaluate('document.fonts.ready.then(()=>true)')
      await pause(35)
      assert.ok(
        await evaluate(
          'document.documentElement.scrollWidth <= document.documentElement.clientWidth',
        ),
        'Page overflow ' + theme + ' ' + width,
      )
      await checkAssets()
      await screenshot('audit-' + theme + '-' + width + '.png')
      assert.equal(
        await evaluate(
          'getComputedStyle(document.querySelector("[data-audit-id][aria-pressed=true]")).backgroundColor',
        ),
        theme === 'dark' ? 'rgb(25, 60, 101)' : 'rgb(234, 242, 255)',
      )
    }
  }
  assert.deepEqual([...seen].sort(), [...assetMap.keys()].sort())
  for (const [query, expected] of [
    ['warehouse staff', 'LOG-003'],
    ['PV-DEMO-008', 'LOG-002'],
    ['PRODUCT_VARIANT_UPDATED', 'LOG-002'],
    ['ProductVariant', 'LOG-002'],
    ['Demo Purchasing Officer', 'LOG-004'],
  ]) {
    await setInput('.av-audit-search input', query)
    assert.deepEqual(await ids(), [expected])
    assert.equal(
      await evaluate(
        'document.querySelector("[data-audit-id][aria-pressed=true]").dataset.auditId',
      ),
      expected,
    )
  }
  assert.equal(await evaluate('document.querySelector(".av-audit-comparison")===null'), true)
  assert.match(
    await evaluate('document.querySelector(".av-audit-no-comparison").textContent'),
    /not available.*No comparison is inferred/,
  )
  await setInput('.av-audit-search input', 'no-such-record')
  assert.equal(await evaluate('!!document.querySelector(".av-audit-empty")'), true)
  assert.match(
    await evaluate('document.querySelector(".av-audit-detail-empty").textContent'),
    /No event is selected/,
  )
  await button('Reset filters')
  await select('.av-audit-select select', 'inventory')
  assert.deepEqual(await ids(), ['LOG-003'])
  await select('.av-audit-select select', '')
  await select('.av-audit-select:last-child select', '24h')
  assert.deepEqual(await ids(), ['LOG-001', 'LOG-002'])
  await select('.av-audit-select:last-child select', 'all')
  await click('[aria-label="Next audit page"]')
  assert.deepEqual(await ids(), ['LOG-006', 'LOG-007', 'LOG-008', 'LOG-009', 'LOG-010'])
  await click('[data-audit-id="LOG-008"]')
  await select('.av-audit-select select', 'accounts')
  assert.equal(
    await evaluate('document.querySelector("[data-audit-id][aria-pressed=true]").dataset.auditId'),
    'LOG-008',
  )
  assert.match(
    await evaluate('document.querySelector(".av-audit-history footer").textContent'),
    /Page 1 of 1/,
  )
  await select('.av-audit-select select', '')
  assert.match(
    await evaluate('document.querySelector(".av-audit-history footer").textContent'),
    /Page 2 of 3/,
  )
  await click('[aria-label="Next audit page"]')
  assert.deepEqual(await ids(), ['LOG-011', 'LOG-012'])
  assert.equal(
    await evaluate('document.querySelector("[aria-label=\\"Next audit page\\"]").disabled'),
    true,
  )
  await select('.av-audit-select:last-child select', '7')
  assert.match(
    await evaluate('document.querySelector(".av-audit-history footer").textContent'),
    /Page 1 of 1/,
  )
  await evaluate('document.querySelector("[data-audit-id][aria-pressed=true]").focus()')
  await key('ArrowDown', 'ArrowDown', 40)
  assert.equal(await evaluate('document.activeElement.dataset.auditId'), 'LOG-002')
  await key('End', 'End', 35)
  assert.equal(await evaluate('document.activeElement.dataset.auditId'), 'LOG-005')
  await key('Home', 'Home', 36)
  assert.equal(await evaluate('document.activeElement.dataset.auditId'), 'LOG-001')
  await key('Enter', 'Enter', 13)
  assert.match(
    await evaluate('document.querySelector(".av-audit-details").textContent'),
    /USR-DEMO-014/,
  )
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await click('.av-audit-details-link')
  assert.equal(await evaluate('document.activeElement.id'), 'audit-record-details')
  assert.equal(await evaluate('location.hash'), '#/admin/audit-logs')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1070,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await reports()
  await click('.av-report-period')
  await click('.av-report-option-list button:first-child')
  await waitFor(
    'document.querySelector(".av-report-period").textContent.includes("Last 7") && !!document.querySelector(".av-report-charts")',
  )
  await audit()
  await reports()
  assert.match(await evaluate('document.querySelector(".av-report-period").textContent'), /Last 7/)
  await evaluate('document.querySelectorAll(".av-admin-nav button")[5].click()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields input")')
  await setInput('.av-settings-profile-fields input', 'Fictional audit navigation draft')
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }],
  })
  await evaluate('document.querySelectorAll(".av-settings-appearance button")[2].click()')
  await evaluate('document.querySelectorAll(".av-admin-nav button")[4].click()')
  await waitFor('!!document.querySelector(".av-report-charts")')
  await audit()
  await waitFor('!!document.querySelector(".av-dashboard-layout--dark")')
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'light' }],
  })
  await waitFor('!!document.querySelector(".av-dashboard-layout--light")')
  await click('.av-admin-theme')
  await waitFor('!!document.querySelector(".av-dashboard-layout--dark")')
  await evaluate('document.querySelectorAll(".av-admin-nav button")[5].click()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields input")')
  assert.equal(
    await evaluate('document.querySelector(".av-settings-profile-fields input").value'),
    'Fictional audit navigation draft',
  )
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-settings-appearance button")[1].getAttribute("aria-pressed")',
    ),
    'true',
  )
  await evaluate('document.querySelector(".av-settings-dirty button").click()')
  for (const [index, selector] of [
    [0, '.av-admin-kpis'],
    [1, '.av-product-columns'],
    [2, '.av-access-user-table'],
    [3, '.av-location-directories'],
    [4, '.av-report-charts'],
  ]) {
    await evaluate('document.querySelectorAll(".av-admin-nav button")[' + index + '].click()')
    await waitFor('!!document.querySelector(' + JSON.stringify(selector) + ')')
    if (index === 0) {
      assert.equal(await evaluate('!!document.querySelector(".av-admin-recent-activity")'), true)
      assert.equal(
        await evaluate(
          '[...document.querySelectorAll(".av-admin-recent-activity button,.av-admin-recent-activity a")].some(e=>/audit/i.test(e.textContent))',
        ),
        false,
      )
    }
  }
  await audit()
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'),
    'a09-preserve-purchasing',
  )
  await click('.av-admin-account summary')
  await click('.av-admin-account-menu button:last-child')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(await evaluate('location.hash'), '')
  await call('Page.navigate', { url: 'http://127.0.0.1:4173/#/admin/audit-logs' })
  await login()
  await waitFor('!!document.querySelector(".av-audit-events")')
  assert.equal(
    await evaluate('document.querySelector("[data-audit-id][aria-pressed=true]").dataset.auditId'),
    'LOG-002',
  )
  assert.equal(
    await evaluate('document.querySelector(".av-audit-select:last-child select").value'),
    '7',
  )
  await call('Page.reload')
  await login()
  await waitFor('!!document.querySelector(".av-audit-events")')
  assert.deepEqual(await ids(), ['LOG-001', 'LOG-002', 'LOG-003', 'LOG-004', 'LOG-005'])
  await click('.av-admin-account summary')
  await click('.av-admin-account-menu button:last-child')
  await waitFor('!!document.querySelector("#username")')
  await call('Page.navigate', { url: 'http://127.0.0.1:4173/#/admin/audit-logs' })
  await waitFor('!!document.querySelector("#username")')
  await setInput('#username', purchasing.username)
  await setInput('#password', demoPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
  await waitFor('!!document.querySelector(".p01")')
  assert.equal(await evaluate('!!document.querySelector(".aurevix-admin,.av-audit-events")'), false)
  await click('.p01-logout')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(api.length, 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS A09: A10 reciprocal/history/direct-route/skip navigation; Reports sidebar parent; actor/action/entity/record search; real timestamp periods and event filters; pagination/selection/details/comparison/unavailable/empty; read-only boundaries; A04 System/draft and A10 filter preservation; all Admin destinations; non-Admin deep-link denial; 2 themes × 9 widths; six SVG geometries; keyboard selection/mobile details; logout/reload/storage isolation; zero API requests. Screenshots: ' +
      folder,
  )
} finally {
  if (previousStorage !== undefined)
    await evaluate(
      previousStorage === null
        ? 'localStorage.removeItem("aurevix.purchasing.demo.v1")'
        : 'localStorage.setItem("aurevix.purchasing.demo.v1",' +
            JSON.stringify(previousStorage) +
            ')',
    )
  await browser.close()
}
