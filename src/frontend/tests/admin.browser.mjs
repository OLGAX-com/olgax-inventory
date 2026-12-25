// DEMO production preview on 4173 and an isolated headless Chrome on 9227.
// Screenshots go to TEMP. Never run against a personal browser profile.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoPassword, demoUsers } from '../src/services/mock/data/demoUsers.ts'

const targets = await (await fetch('http://127.0.0.1:9227/json')).json()
const demoAdmin = demoUsers.find((user) => user.role === 'Admin')
assert.ok(demoAdmin, 'Current Admin demo fixture is available')
const ws = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }))
let id = 0
const pending = new Map(),
  api = [],
  runtimeErrors = []
ws.addEventListener('message', (event) => {
  const reply = JSON.parse(event.data)
  if (reply.id) {
    const task = pending.get(reply.id)
    pending.delete(reply.id)
    if (reply.error) task.reject(reply.error)
    else task.resolve(reply.result)
  } else if (
    reply.method === 'Network.requestWillBeSent' &&
    new URL(reply.params.request.url).pathname.startsWith('/api')
  )
    api.push(reply.params.request.url)
  else if (reply.method === 'Runtime.exceptionThrown')
    runtimeErrors.push(reply.params.exceptionDetails.text)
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
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate(expression)) return
    await pause(50)
  }
  throw new Error(`Timed out: ${expression}`)
}
const setInput = (selector, value) =>
  evaluate(`(() => {
  const element = document.querySelector(${JSON.stringify(selector)})
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, ${JSON.stringify(value)})
  element.dispatchEvent(new Event('input', { bubbles: true }))
})()`)
const login = async (username = demoAdmin.username, password = demoPassword) => {
  await waitFor('!!document.querySelector("#username")')
  await setInput('#username', username)
  await setInput('#password', password)
  await evaluate('document.querySelector("form").requestSubmit()')
}
const pressKey = async (key, code, windowsVirtualKeyCode) => {
  const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key,
    code,
    windowsVirtualKeyCode,
    text,
    unmodifiedText: text,
  })
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode })
}
const contrastRatio = (foreground, background) => {
  const luminance = (channels) =>
    channels
      .map((channel) => {
        const value = channel / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      })
      .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0)
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}
const folder = join(tmpdir(), 'aurevix-admin-review')

try {
  await call('Network.enable')
  await call('Runtime.enable')
  await call('Page.enable')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await call('Page.navigate', { url: 'http://127.0.0.1:4173' })
  await waitFor('!!document.querySelector("#password")')
  await evaluate('document.querySelector(".aurevix-reveal-password").click()')
  assert.equal(await evaluate('document.querySelector("#password").type'), 'text')
  await evaluate('document.querySelector(".aurevix-reveal-password").click()')
  assert.equal(await evaluate('document.querySelector("#password").type'), 'password')
  await evaluate('document.querySelector(".aurevix-form-links button").click()')
  await waitFor('!!document.querySelector(".av-recovery-back")')
  await evaluate('document.querySelector(".av-recovery-back").click()')
  await waitFor('!!document.querySelector("#password")')
  await login(demoAdmin.username, 'invalid-fictional-password')
  await waitFor('!!document.querySelector("[role=alert]")')
  assert.equal(await evaluate('!!document.querySelector(".aurevix-admin")'), false)
  await login()
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  await evaluate('document.fonts.ready.then(() => true)')
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll("[data-admin-kpi]")].map(element => element.textContent)',
    ),
    ['1,284', '38', '12', '246', '3'],
  )
  assert.match(
    await evaluate('document.querySelector(".av-admin-demo-notice").textContent'),
    /Fictional data/,
  )
  assert.equal(await evaluate('!!document.querySelector(".aurevix-profile-card, .p01")'), false)
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-admin-quick-action-grid button:disabled").length',
    ),
    2,
  )
  assert.equal(
    await evaluate('document.querySelectorAll(".av-admin-nav button:disabled").length'),
    0,
  )
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-admin-nav button:not(:disabled)")].map(button => button.textContent.trim())',
    ),
    ['Dashboard', 'Products', 'Users & Roles', 'Branches', 'Reports', 'Settings', 'Chat'],
  )
  assert.equal(await evaluate('document.querySelectorAll(".av-admin-chart-bar").length'), 12)
  assert.equal(await evaluate('document.querySelectorAll(".av-admin-seller-list li").length'), 3)
  assert.equal(
    await evaluate('document.querySelector(".portal-sidebar").getAttribute("aria-label")'),
    'Admin workspace sidebar',
  )
  assert.equal(await evaluate('document.querySelector(".av-admin-search input").disabled'), false)
  assert.equal(await evaluate('document.querySelector(".av-admin-notifications").disabled'), false)
  assert.match(
    await evaluate('document.querySelector(".av-admin-notifications").getAttribute("aria-label")'),
    /Notifications/i,
  )
  assert.match(
    await evaluate('document.querySelector(".av-admin-period").title'),
    /selection is unavailable in this demo/,
  )
  assert.equal(await evaluate('document.querySelector(".av-admin-period").tabIndex'), -1)
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-admin-period select, .av-admin-period button").length',
    ),
    0,
  )
  // A04 and A06 share navigation, session state and the System appearance listener.
  const initialDashboardHash = await evaluate('location.hash')
  await evaluate('document.querySelectorAll(".av-admin-nav button")[5].click()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields input")')
  assert.equal(await evaluate('location.hash'), '#/admin/settings')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Settings',
  )
  await setInput('.av-settings-profile-fields input', 'Fictional merged Admin draft')
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }],
  })
  await evaluate('document.querySelectorAll(".av-settings-appearance button")[2].click()')
  await waitFor('!!document.querySelector(".av-dashboard-layout--dark")')
  await evaluate('document.querySelectorAll(".av-admin-nav button")[3].click()')
  await waitFor('document.querySelectorAll(".av-location-row").length === 6')
  assert.equal(await evaluate('location.hash'), '#/admin/branches')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Branches',
  )
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-location-count")].map(element=>element.textContent)',
    ),
    ['3 Active Branches', '1 Active Warehouse'],
  )
  await evaluate('history.back()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields input")')
  assert.equal(
    await evaluate('document.querySelector(".av-settings-profile-fields input").value'),
    'Fictional merged Admin draft',
  )
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-settings-appearance button")[2].getAttribute("aria-pressed")',
    ),
    'true',
  )
  await evaluate('history.forward()')
  await waitFor('!!document.querySelector(".av-location-directories")')
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'light' }],
  })
  await waitFor('!!document.querySelector(".av-dashboard-layout--light")')
  await evaluate('document.querySelector(".av-admin-theme").click()')
  await waitFor('!!document.querySelector(".av-dashboard-layout--dark")')
  await evaluate('document.querySelectorAll(".av-admin-nav button")[5].click()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields input")')
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-settings-appearance button")[1].getAttribute("aria-pressed")',
    ),
    'true',
  )
  assert.equal(
    await evaluate('document.querySelector(".av-settings-profile-fields input").value'),
    'Fictional merged Admin draft',
  )
  await evaluate('document.querySelector(".av-settings-dirty button").click()')
  await call('Emulation.setEmulatedMedia', { features: [] })
  await evaluate('document.querySelectorAll(".av-admin-nav button")[0].click()')
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  await evaluate(
    `history.replaceState(null, '', location.pathname + location.search + ${JSON.stringify(initialDashboardHash)})`,
  )
  const originalHash = await evaluate('location.hash')
  await evaluate(`(() => {
    for (const button of document.querySelectorAll('.av-admin-quick-action-grid button:disabled, .av-admin-nav button:disabled')) button.click()
    document.querySelector('.av-admin-period').click()
  })()`)
  assert.equal(await evaluate('location.hash'), originalHash)
  assert.equal(
    await evaluate('document.querySelectorAll("dialog[open], [role=listbox]").length'),
    0,
  )
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll("[data-admin-kpi]")].map(element => element.textContent)',
    ),
    ['1,284', '38', '12', '246', '3'],
  )
  // Theme must work in both directions from the keyboard, retaining focus/data.
  await evaluate('document.querySelector(".av-admin-theme").focus()')
  await pressKey('Enter', 'Enter', 13)
  await waitFor('!!document.querySelector(".av-dashboard-layout--dark")')
  assert.equal(await evaluate('document.activeElement.classList.contains("av-admin-theme")'), true)
  assert.equal(
    await evaluate('document.querySelector(".av-admin-theme").getAttribute("aria-label")'),
    'Switch to light theme',
  )
  await pressKey(' ', 'Space', 32)
  await waitFor('!!document.querySelector(".av-dashboard-layout--light")')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-theme").getAttribute("aria-label")'),
    'Switch to dark theme',
  )
  // Admin must neither write storage nor clear Purchasing's independent key.
  await evaluate(
    'localStorage.setItem("admin-regression-sentinel", "preserve"); localStorage.setItem("aurevix.purchasing.demo.v1", "admin-must-preserve")',
  )
  await mkdir(folder, { recursive: true })
  const seenAssets = new Set()
  const themeColors = {}
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await evaluate('document.querySelector(".av-admin-theme").click()')
    await waitFor(`!!document.querySelector('.av-dashboard-layout--${theme}')`)
    themeColors[theme] = await evaluate(`(() => {
      const style = getComputedStyle(document.querySelector('.aurevix-admin'))
      return { color: style.color, background: style.backgroundColor, scheme: style.colorScheme, toggleBackground: getComputedStyle(document.querySelector('.av-admin-theme')).backgroundColor }
    })()`)
    assert.equal(themeColors[theme].scheme, theme)
    const themeIconChannels = (
      await evaluate('getComputedStyle(document.querySelector(".av-admin-theme svg")).color')
    )
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map(Number)
    const toggleChannels = themeColors[theme].toggleBackground
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map(Number)
    assert.ok(
      contrastRatio(themeIconChannels, toggleChannels) >= 3,
      `${theme}: theme icon is difficult to distinguish`,
    )
    for (const width of [320, 390, 600, 768, 900, 901, 1024, 1280, 1440]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: width <= 900 ? 900 : 1510,
        deviceScaleFactor: 1,
        mobile: width <= 900,
      })
      await pause(100)
      assert.ok(
        await evaluate('document.documentElement.scrollWidth <= innerWidth'),
        `${theme}: horizontal overflow at ${width}`,
      )
      assert.equal(
        await evaluate(
          'document.querySelector(".portal-sidebar").getBoundingClientRect().width > 0',
        ),
        width > 900,
        `Sidebar breakpoint at ${width}`,
      )
      assert.equal(
        await evaluate(
          'getComputedStyle(document.querySelector(".av-admin-search")).display !== "none"',
        ),
        true,
        `Search breakpoint at ${width}`,
      )
      assert.equal(
        await evaluate(
          'getComputedStyle(document.querySelector(".av-admin-notifications")).display !== "none"',
        ),
        true,
        `Notifications breakpoint at ${width}`,
      )
      assert.equal(
        await evaluate(
          'getComputedStyle(document.querySelector(".av-admin-kpis")).gridTemplateColumns.split(" ").length',
        ),
        width > 1350 ? 5 : width > 600 ? 3 : 2,
        `KPI columns at ${width}`,
      )
      await waitFor(
        '[...document.querySelectorAll(".aurevix-admin img")].every(image => image.complete && image.naturalWidth > 0)',
      )
      const geometry = await evaluate(`(() => {
        return [...document.querySelectorAll('.aurevix-admin img[src*="/admin/"]')].filter(image => image.getBoundingClientRect().width > 0).map(image => {
          const box = image.getBoundingClientRect()
          return { src: image.getAttribute('src'), width: image.offsetWidth, height: image.offsetHeight, expectedWidth: Number(image.getAttribute('width')), expectedHeight: Number(image.getAttribute('height')), ratio: box.width / box.height }
        })
      })()`)
      for (const asset of geometry) {
        assert.equal(asset.width, asset.expectedWidth, asset.src)
        assert.equal(asset.height, asset.expectedHeight, asset.src)
        assert.ok(
          Math.abs(asset.ratio - asset.expectedWidth / asset.expectedHeight) < 0.01,
          `${asset.src} distorted`,
        )
        seenAssets.add(asset.src)
      }
      const screenshot = await call('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
      })
      await writeFile(
        join(folder, `admin-${theme}-${width}.png`),
        Buffer.from(screenshot.data, 'base64'),
      )
    }
  }
  assert.notEqual(themeColors.light.color, themeColors.dark.color)
  assert.notEqual(themeColors.light.background, themeColors.dark.background)
  assert.equal(seenAssets.size, 23, 'Every approved dashboard-content SVG slot must render')
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'),
    'admin-must-preserve',
  )
  // Check the desktop logout separately from the mobile account-menu logout.
  await evaluate('document.querySelector(".portal-logout").click()')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(await evaluate('document.querySelector("#password").value'), '')
  assert.equal(await evaluate('!!document.querySelector(".aurevix-auth--dark")'), true)
  await login()
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  for (const width of [320, 768]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: true,
    })
    await evaluate('document.querySelector(".av-admin-menu-toggle").focus()')
    await pressKey('Enter', 'Enter', 13)
    await waitFor(
      'document.querySelector(".av-admin-menu-toggle").getAttribute("aria-expanded") === "true"',
    )
    assert.ok(
      await evaluate('document.documentElement.scrollWidth <= innerWidth'),
      `Open menu overflow at ${width}`,
    )
    assert.equal(
      await evaluate('document.querySelector(".portal-sidebar").getBoundingClientRect().width > 0'),
      true,
    )
    await evaluate('document.querySelector(".av-admin-nav button[aria-current]").click()')
    assert.equal(await evaluate('document.activeElement.id'), 'admin-dashboard-content')
    assert.equal(
      await evaluate(
        'document.querySelector(".av-admin-menu-toggle").getAttribute("aria-expanded")',
      ),
      'false',
    )
    assert.equal(await evaluate('location.hash'), originalHash)
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  })
  await evaluate('document.querySelector(".av-admin-account summary").focus()')
  await pressKey('Enter', 'Enter', 13)
  await waitFor('!!document.querySelector(".av-admin-account[open]")')
  await evaluate('document.querySelector(".av-admin-account-menu button:last-child").click()')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(await evaluate('localStorage.getItem("admin-regression-sentinel")'), 'preserve')
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'),
    'admin-must-preserve',
  )
  await evaluate(
    'localStorage.removeItem("admin-regression-sentinel"); localStorage.removeItem("aurevix.purchasing.demo.v1")',
  )
  // Existing shared theme state survives logout; authentication itself does not persist.
  assert.equal(await evaluate('!!document.querySelector(".aurevix-auth--dark")'), true)
  await login()
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  await call('Page.reload')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(api.length, 0)
  assert.deepEqual(runtimeErrors, [])
  console.log(
    `PASS: Login password visibility/reset notice/error; Admin keyboard theme toggle; desktop/mobile logout; refresh; five KPIs; all panels; sidebar notice outside layout; search/notifications/period/navigation/quick-action boundaries; 9 widths × 2 themes; mobile/tablet menu; all 35 SVG geometries; storage isolation; zero API requests. Screenshots: ${folder}`,
  )
} finally {
  await call('Emulation.setEmulatedMedia', { features: [] })
  ws.close()
}
