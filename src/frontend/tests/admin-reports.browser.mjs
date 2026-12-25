// Node 24; isolated Chrome :9227; DEMO production preview :4173. No backend.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoPassword } from '../src/services/mock/data/demoUsers.ts'
import { adminReportAssets } from '../src/modules/admin/assets/reportAssets.ts'

const targets = await (await fetch('http://127.0.0.1:9227/json')).json()
const ws = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }))
let id = 0
const pending = new Map(),
  api = [],
  errors = []
ws.addEventListener('message', (event) => {
  const reply = JSON.parse(event.data)
  if (reply.id) {
    const task = pending.get(reply.id)
    pending.delete(reply.id)
    reply.error ? task.reject(reply.error) : task.resolve(reply.result)
  } else if (
    reply.method === 'Network.requestWillBeSent' &&
    new URL(reply.params.request.url).pathname.startsWith('/api')
  )
    api.push(reply.params.request.url)
  else if (reply.method === 'Runtime.exceptionThrown')
    errors.push(reply.params.exceptionDetails.text)
})
const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const next = ++id
    pending.set(next, { resolve, reject })
    ws.send(JSON.stringify({ id: next, method, params }))
  })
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
  await setInput('#username', 'himath.kaveesha')
  await setInput('#password', demoPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
}
const folder = join(tmpdir(), 'aurevix-admin-reports-review')
const screenshot = async (name, full = true) => {
  const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full })
  await writeFile(join(folder, name), Buffer.from(shot.data, 'base64'))
}
const assetMap = new Map(
  Object.values(adminReportAssets).flatMap((pair) =>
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

const reports = async () => {
  await evaluate('document.querySelectorAll(".av-admin-nav button")[4].click()')
  await waitFor(
    '!!document.querySelector(".av-report-charts") || !!document.querySelector(".av-report-empty")',
  )
}
const option = (index) => click('.av-report-option-list button:nth-child(' + (index + 1) + ')')
const kpis = () =>
  evaluate(
    '[...document.querySelectorAll(".av-report-kpis [data-admin-kpi]")].map(element=>element.textContent)',
  )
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
  await call('Page.navigate', { url: 'http://127.0.0.1:4173/#/admin/dashboard' })
  await login()
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  // Earlier suites fill Chrome's bounded history; keep this test's three-entry chain isolated.
  await call('Page.resetNavigationHistory')
  previousStorage = await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")')
  await evaluate('localStorage.setItem("aurevix.purchasing.demo.v1","a10-preserve-purchasing")')
  await evaluate(
    '[...document.querySelectorAll(".av-admin-quick-action-grid button")].find(button=>button.textContent.includes("View reports")).click()',
  )
  await waitFor('!!document.querySelector(".av-report-charts")')
  assert.equal(await evaluate('location.hash'), '#/admin/reports')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Reports',
  )
  assert.deepEqual(await kpis(), ['1,284', '38', '12'])
  assert.equal(await evaluate('document.querySelectorAll(".av-report-bar").length'), 8)
  assert.match(
    await evaluate('document.querySelector(".av-report-low-stock-list").textContent'),
    /Central Warehouse15 itemsBranch 0111 itemsBranch 028 itemsHQ \/ Main Branch4 items/,
  )
  assert.equal(await evaluate('document.querySelector(".av-report-audit").disabled'), false)
  await click('.av-report-audit')
  await waitFor('!!document.querySelector(".av-audit-events")')
  assert.equal(await evaluate('location.hash'), '#/admin/audit-logs')
  await evaluate('history.back()')
  await waitFor(
    'location.hash === "#/admin/reports" && !!document.querySelector(".av-report-charts")',
  )
  await evaluate('history.back()')
  await waitFor(
    'location.hash === "#/admin/dashboard" && !!document.querySelector(".av-admin-kpis")',
  )
  await evaluate('history.forward()')
  await waitFor(
    'location.hash === "#/admin/reports" && !!document.querySelector(".av-report-charts")',
  )
  await click('.av-dashboard-skip')
  assert.equal(await evaluate('location.hash'), '#/admin/reports')
  assert.equal(await evaluate('document.activeElement.id'), 'admin-dashboard-content')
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
      await pause(30)
      assert.ok(
        await evaluate(
          'document.documentElement.scrollWidth <= document.documentElement.clientWidth',
        ),
        'Page overflow ' + theme + ' ' + width,
      )
      await checkAssets()
      await screenshot('reports-' + theme + '-' + width + '.png')
    }
    const heights = await evaluate(
      '[...document.querySelectorAll(".av-report-bar")].map(element=>element.getBoundingClientRect().height)',
    )
    for (const [index, expected] of [127.6, 92.4, 158.4, 123.2, 143, 105.6, 189.2, 156.2].entries())
      assert.ok(Math.abs(heights[index] - expected) < 1)
    for (const [selector, name] of [
      ['.av-report-period', 'period'],
      ['.av-report-location', 'locations'],
      ['.av-report-export', 'formats'],
    ]) {
      await click(selector)
      await screenshot(name + '-' + theme + '.png', false)
      await close()
      assert.equal(
        await evaluate(
          'document.activeElement.classList.contains(' + JSON.stringify(selector.slice(1)) + ')',
        ),
        true,
      )
    }
    await click('.av-report-period')
    await option(3)
    await screenshot('custom-' + theme + '.png', false)
    await button('Cancel')
    for (const [index, format] of ['PDF', 'CSV'].entries()) {
      await click('.av-report-export')
      await option(index)
      await waitFor('!!document.querySelector(".av-report-preview-data")')
      await screenshot(format + '-' + theme + '.png', false)
      await evaluate('document.querySelector(".av-report-preview-data").open=true')
      assert.match(
        await evaluate('document.querySelector(".av-report-preview-data").textContent'),
        /2026-09-28.*2026-10-27/,
      )
      if (format === 'CSV')
        assert.equal(
          await evaluate('document.querySelectorAll(".av-report-preview-table tbody tr").length'),
          12,
        )
      else
        assert.match(
          await evaluate('document.querySelector(".av-report-preview-data dl").textContent'),
          /Total products1284Low-stock items38Pending purchase orders12/,
        )
      await button('View export status →')
      await screenshot('export-status-' + theme + '.png', false)
      assert.match(
        await evaluate('document.querySelector(".av-report-export-status").textContent'),
        /No file was generated or queued/,
      )
      await button('Close preview')
      assert.equal(
        await evaluate('document.activeElement.classList.contains("av-report-export")'),
        true,
      )
    }
  }
  assert.deepEqual([...seen].sort(), [...assetMap.keys()].sort())
  await click('.av-report-period')
  await option(0)
  await waitFor(
    'document.querySelector(".av-report-period").textContent.includes("Last 7") && !!document.querySelector(".av-report-charts")',
  )
  await click('.av-report-location')
  await option(2)
  await waitFor(
    'document.querySelector(".av-report-location").textContent.includes("Branch 01") && !!document.querySelector(".av-report-charts")',
  )
  assert.deepEqual(await kpis(), ['850', '11', '3'])
  await click('.av-report-period')
  await option(3)
  await submit()
  assert.match(
    await evaluate('document.querySelector(".av-access-errors").textContent'),
    /valid start date.*valid end date/,
  )
  await field('Start Date', '2026-10-27')
  await field('End Date', '2026-10-01')
  await submit()
  assert.match(
    await evaluate('document.querySelector(".av-access-errors").textContent'),
    /on or after/,
  )
  await field('Start Date', '2026-10-01')
  await field('End Date', '2026-10-15')
  await submit()
  await waitFor(
    '!document.querySelector("dialog[open]") && !!document.querySelector(".av-report-charts")',
  )
  assert.match(
    await evaluate('document.querySelector(".av-report-scope").textContent'),
    /2026-10-01.*2026-10-15.*Branch 01/,
  )
  await click('.av-report-period')
  await option(3)
  await field('Start Date', '2030-01-01')
  await field('End Date', '2030-01-02')
  await button('Cancel')
  assert.match(
    await evaluate('document.querySelector(".av-report-scope").textContent'),
    /2026-10-01/,
  )
  await click('.av-report-period')
  await option(3)
  await field('Start Date', '2030-01-01')
  await field('End Date', '2030-01-02')
  await submit()
  await waitFor('!!document.querySelector(".av-report-empty")')
  assert.deepEqual(await kpis(), ['—', '—', '—'])
  assert.equal(await evaluate('document.querySelector(".av-report-export").disabled'), true)
  await button('Reset filters')
  await waitFor('!!document.querySelector(".av-report-charts")')
  assert.deepEqual(await kpis(), ['1,284', '38', '12'])
  await evaluate('document.querySelectorAll(".av-admin-nav button")[5].click()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields input")')
  await setInput('.av-settings-profile-fields input', 'Fictional A10 retained draft')
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }],
  })
  await evaluate('document.querySelectorAll(".av-settings-appearance button")[2].click()')
  await reports()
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
    'Fictional A10 retained draft',
  )
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-settings-appearance button")[1].getAttribute("aria-pressed")',
    ),
    'true',
  )
  await evaluate('document.querySelector(".av-settings-dirty button").click()')
  await evaluate('document.querySelectorAll(".av-admin-nav button")[3].click()')
  await waitFor('!!document.querySelector(".av-location-directories")')
  await click('[data-location-id="demo-branch-01"] .av-location-trigger')
  await button('Edit Location')
  await field('Location Name', 'Fictional Report Branch')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  await reports()
  assert.match(
    await evaluate('document.querySelector(".av-report-low-stock-list").textContent'),
    /Fictional Report Branch/,
  )
  await click('.av-report-location')
  assert.match(
    await evaluate('document.querySelector(".av-report-option-list").textContent'),
    /Fictional Report Branch/,
  )
  assert.doesNotMatch(
    await evaluate('document.querySelector(".av-report-option-list").textContent'),
    /Branch Storage|Overflow Location/,
  )
  await close()
  for (const width of [320, 768]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 840,
      deviceScaleFactor: 1,
      mobile: false,
    })
    for (const kind of ['period', 'location', 'export', 'custom', 'preview']) {
      await click(
        kind === 'location'
          ? '.av-report-location'
          : kind === 'export' || kind === 'preview'
            ? '.av-report-export'
            : '.av-report-period',
      )
      if (kind === 'custom') await option(3)
      if (kind === 'preview') {
        await option(1)
        await waitFor('!!document.querySelector(".av-report-preview-data")')
        await evaluate('document.querySelector(".av-report-preview-data").open=true')
      }
      for (let tab = 0; tab < 12; tab++) {
        await key('Tab', 'Tab', 9)
        assert.equal(
          await evaluate('document.querySelector("dialog[open]").contains(document.activeElement)'),
          true,
        )
      }
      for (let tab = 0; tab < 10; tab++) {
        await key('Tab', 'Tab', 9, 8)
        assert.equal(
          await evaluate('document.querySelector("dialog[open]").contains(document.activeElement)'),
          true,
        )
      }
      assert.ok(
        await evaluate(
          'document.querySelector("dialog[open]").scrollWidth <= document.querySelector("dialog[open]").clientWidth',
        ),
      )
      assert.ok(
        await evaluate(
          'document.documentElement.scrollWidth <= document.documentElement.clientWidth',
        ),
      )
      await screenshot(kind + '-responsive-' + width + '.png', false)
      await close()
    }
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1070,
    deviceScaleFactor: 1,
    mobile: false,
  })
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'),
    'a10-preserve-purchasing',
  )
  await click('.av-admin-account summary')
  await click('.av-admin-account-menu button:last-child')
  await login()
  await waitFor('!!document.querySelector(".av-admin-nav")')
  await reports()
  assert.deepEqual(await kpis(), ['1,284', '38', '12'])
  assert.doesNotMatch(
    await evaluate('document.querySelector(".av-report-low-stock-list").textContent'),
    /Fictional Report Branch/,
  )
  await call('Page.reload')
  await login()
  await waitFor('!!document.querySelector(".av-report-charts")')
  assert.deepEqual(await kpis(), ['1,284', '38', '12'])
  assert.equal(api.length, 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS A10: sidebar/Quick Action/history/skip; KPI/chart reconciliation; period/location/custom validation/cancel/reset/empty; PDF/CSV numeric previews/status/no files; A04 System/draft/header preservation; A06 shared locations; 2 themes × 9 widths; 10 responsive dialog keyboard checks; all six SVG geometries; logout/reload/storage isolation; zero API requests. Screenshots: ' +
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
  await call('Emulation.setEmulatedMedia', { features: [] })
  ws.close()
}
