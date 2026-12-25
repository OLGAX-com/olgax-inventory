// Node 24, dedicated isolated Chrome on 9227, DEMO production preview on 4173.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoPassword, demoUsers } from '../src/services/mock/data/demoUsers.ts'
import { adminProductAssets } from '../src/modules/admin/assets/productAssets.ts'
import { adminSettingsAssets } from '../src/modules/admin/assets/settingsAssets.ts'
import { adminAccessAssets } from '../src/modules/admin/assets/accessAssets.ts'

const targets = await (await fetch('http://127.0.0.1:9227/json')).json()
const demoAdmin = demoUsers.find((user) => user.role === 'Admin')
assert.ok(demoAdmin, 'Current Admin demo fixture is available')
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
    `(() => { const scope = document.querySelector('dialog[open]') || document; const label = [...scope.querySelectorAll('label')].find(label => label.textContent.replace(/ \\*$/, '') === ${JSON.stringify(label)}); if (!label) throw new Error('Missing field: ' + ${JSON.stringify(label)}); const element = document.getElementById(label.htmlFor); Object.getOwnPropertyDescriptor(element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })()`,
  )
const key = async (value, code, keyCode, modifiers = 0) => {
  const text = value === 'Enter' ? '\r' : undefined
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: value,
    code,
    windowsVirtualKeyCode: keyCode,
    modifiers,
    text,
    unmodifiedText: text,
  })
  await call('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: value,
    code,
    windowsVirtualKeyCode: keyCode,
    modifiers,
  })
}
const submit = async () => {
  await evaluate('document.querySelector("dialog[open] form").requestSubmit()')
  await pause(50)
}
const login = async () => {
  await waitFor('!!document.querySelector("#username")')
  await setInput('#username', demoAdmin.username)
  await setInput('#password', demoPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
}
const catalog = async () => {
  await evaluate('document.querySelectorAll(".av-admin-nav button")[1].click()')
  await waitFor('document.querySelectorAll(".av-product-rows > li").length > 0')
}
const names = () =>
  evaluate(
    '[...document.querySelectorAll(".av-product-name strong")].map(element => element.textContent)',
  )
const folder = join(tmpdir(), 'aurevix-admin-settings-review')
const screenshot = async (name, fullPage = true) => {
  const shot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: fullPage,
  })
  await writeFile(join(folder, name), Buffer.from(shot.data, 'base64'))
}
const assetMap = new Map(
  Object.values({ ...adminAccessAssets, ...adminProductAssets, ...adminSettingsAssets }).flatMap(
    (pair) => Object.values(pair).map((asset) => [asset.src, asset]),
  ),
)
const required = new Set(
    Object.values(adminSettingsAssets).flatMap((pair) =>
      Object.values(pair).map((asset) => asset.src),
    ),
  ),
  seen = new Set()

const openSettings = async () => {
  await evaluate('document.querySelectorAll(".av-admin-nav button")[5].click()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields")')
}
const profileValues = () =>
  evaluate(
    '[...document.querySelectorAll(".av-settings-profile-fields input")].map(input => input.value)',
  )
const switchValues = () =>
  evaluate(
    '[...document.querySelectorAll(".av-settings-notifications [role=switch]")].map(button => button.getAttribute("aria-checked"))',
  )
const save = async () => {
  await click('.av-settings-save')
  await waitFor('!!document.querySelector(".av-settings-confirm")')
}
const saveDirtyName = async () => {
  await field('Full name', (await profileValues())[0] + ' ')
  await save()
}
const close = async () => {
  await key('Escape', 'Escape', 27)
  await waitFor('!document.querySelector("dialog[open]")')
}
const choose = async (label) => {
  await evaluate(
    '[...document.querySelectorAll(".av-settings-appearance button")].find(button=>button.textContent===' +
      JSON.stringify(label) +
      ').click()',
  )
  await pause(30)
}
const media = async (dark) => {
  await call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }],
  })
  await pause(60)
}
const dark = () =>
  evaluate(
    'document.querySelector(".aurevix-admin").classList.contains("av-dashboard-layout--dark")',
  )
let previousStorage
try {
  await mkdir(folder, { recursive: true })
  await call('Network.enable')
  await call('Runtime.enable')
  await call('Page.enable')
  await call('Page.bringToFront')
  await media(false)
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1070,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await call('Page.navigate', { url: 'http://127.0.0.1:4173' })
  await login()
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  previousStorage = await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")')
  await evaluate('localStorage.setItem("aurevix.purchasing.demo.v1", "a04-preserve-purchasing")')
  await openSettings()
  assert.equal(await evaluate('location.hash'), '#/admin/settings')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Settings',
  )
  assert.deepEqual(await profileValues(), ['Demo Administrator', 'admin@example.test', ''])
  assert.deepEqual(await switchValues(), ['true', 'true', 'true', 'false'])
  assert.equal(await evaluate('document.querySelector(".av-settings-save").disabled'), true)
  await evaluate('history.back()')
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  await evaluate('history.forward()')
  await waitFor('!!document.querySelector(".av-settings-profile")')
  for (const theme of ['light', 'dark']) {
    await choose(theme === 'dark' ? 'Dark' : 'Light')
    for (const width of [320, 390, 600, 768, 900, 901, 1024, 1280, 1440]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: 1070,
        deviceScaleFactor: 1,
        mobile: false,
      })
      await evaluate('document.fonts.ready.then(() => true)')
      await pause(35)
      await evaluate('document.getElementById("admin-dashboard-content").focus()')
      assert.ok(
        await evaluate('document.documentElement.scrollWidth <= innerWidth'),
        'Settings overflow ' + theme + '/' + width,
      )
      assert.equal(await dark(), theme === 'dark')
      await waitFor(
        '[...document.querySelectorAll(".aurevix-admin img")].every(image => image.complete && image.naturalWidth > 0)',
      )
      const images = await evaluate(
        '[...document.querySelectorAll(".aurevix-admin img")].filter(image=>image.getBoundingClientRect().width>0).map(image=>({src:image.getAttribute("src"),width:image.offsetWidth,height:image.offsetHeight,ratio:image.getBoundingClientRect().width/image.getBoundingClientRect().height}))',
      )
      for (const image of images)
        if (assetMap.has(image.src)) {
          const asset = assetMap.get(image.src)
          assert.equal(image.width, asset.width, image.src)
          assert.equal(image.height, asset.height, image.src)
          assert.ok(Math.abs(image.ratio - asset.width / asset.height) < 0.01)
          if (required.has(image.src)) seen.add(image.src)
        }
      if (width === 1440) {
        const rects = await evaluate(
          '[...document.querySelectorAll(".av-settings-panel")].map(panel=>{const r=panel.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})',
        )
        assert.ok(Math.abs(rects[0].x - 304) < 1)
        assert.ok(Math.abs(rects[0].y - 258) < 2, JSON.stringify(rects))
        assert.ok(Math.abs(rects[0].width - 529) < 1)
        assert.ok(Math.abs(rects[1].x - 856) < 1)
        assert.ok(Math.abs(rects[1].width - 555) < 1)
        assert.equal(rects[0].height, 572)
        assert.equal(rects[1].height, 572)
      }
      await screenshot('settings-' + theme + '-' + width + '.png')
    }
    await click('.av-settings-password-toggle')
    await screenshot('password-' + theme + '.png')
    await close()
    assert.equal(
      await evaluate('document.activeElement.classList.contains("av-settings-password-toggle")'),
      true,
    )
    await saveDirtyName()
    assert.equal(
      await evaluate(
        'getComputedStyle(document.querySelector(".av-settings-confirm-label")).color',
      ),
      theme === 'dark' ? 'rgb(74, 222, 128)' : 'rgb(33, 134, 91)',
    )
    await screenshot('saved-' + theme + '.png')
    await button('Close preview')
    await pause(30)
    assert.equal(await evaluate('document.querySelector(".av-settings-save").disabled'), true)
    assert.equal(await evaluate('document.activeElement !== document.body'), true)
  }
  assert.deepEqual([...seen].sort(), [...required].sort())
  await choose('System')
  await media(false)
  assert.equal(await dark(), false)
  await media(true)
  assert.equal(await dark(), true)
  await save()
  await button('Close preview')
  for (const screen of ['dashboard', 'products', 'references', 'users', 'roles']) {
    await evaluate('location.hash=' + JSON.stringify('#/admin/' + screen))
    await waitFor(
      screen === 'dashboard'
        ? 'document.querySelectorAll("[data-admin-kpi]").length === 5'
        : '!!document.querySelector(".av-admin-access--' + screen + '")',
    )
    await media(false)
    assert.equal(await dark(), false)
    await media(true)
    assert.equal(await dark(), true)
  }
  await openSettings()
  assert.equal(
    await evaluate(
      'document.querySelector(".av-settings-appearance [aria-pressed=true]").textContent',
    ),
    'System',
  )
  await field('Full name', 'Demo Draft Retained')
  await evaluate('document.querySelectorAll(".av-settings-notifications [role=switch]")[0].click()')
  await catalog()
  await openSettings()
  assert.equal((await profileValues())[0], 'Demo Draft Retained')
  assert.equal((await switchValues())[0], 'false')
  await click('.av-settings-dirty button')
  assert.equal((await profileValues())[0], 'Demo Administrator')
  assert.equal((await switchValues())[0], 'true')
  await click('.av-admin-theme')
  assert.equal(await dark(), false)
  await media(false)
  await media(true)
  assert.equal(await dark(), false)
  assert.equal(
    await evaluate(
      'document.querySelector(".av-settings-appearance [aria-pressed=true]").textContent',
    ),
    'Light',
  )
  await click('.av-settings-dirty button')
  assert.equal(await dark(), true)
  await field('Full name', '')
  await field('Work email', 'invalid')
  await field('Phone (optional)', 'call-me')
  await click('.av-settings-save')
  await pause(30)
  assert.equal(await evaluate('document.activeElement.getAttribute("role")'), 'alert')
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-settings-profile-fields [aria-invalid=true]").length',
    ),
    3,
  )
  assert.equal(await evaluate('!!document.querySelector(".av-settings-confirm")'), false)
  await field('Full name', 'Demo Edited Administrator')
  await field('Work email', 'edited@settings.example')
  await field('Phone (optional)', '+94 112345678')
  await evaluate('document.querySelectorAll(".av-settings-notifications [role=switch]")[3].focus()')
  await key(' ', 'Space', 32)
  assert.equal((await switchValues())[3], 'true')
  await evaluate('document.querySelectorAll(".av-settings-notifications [role=switch]")[0].focus()')
  await key('Enter', 'Enter', 13)
  assert.equal((await switchValues())[0], 'false')
  await save()
  assert.equal(
    await evaluate('document.querySelector(".av-settings-confirm-label").textContent'),
    'SUCCESS · DEMO',
  )
  assert.match(
    await evaluate('document.querySelector(".av-settings-confirm header").textContent'),
    /Preference saved.*demonstration only.*Actual persistence requires U14 and API work/,
  )
  await close()
  assert.equal(await evaluate('document.querySelector(".av-settings-save").disabled'), true)
  await catalog()
  await openSettings()
  assert.deepEqual(await profileValues(), [
    'Demo Edited Administrator',
    'edited@settings.example',
    '+94 112345678',
  ])
  assert.deepEqual(await switchValues(), ['false', 'true', 'true', 'true'])
  await click('.av-settings-password-toggle')
  assert.equal(await evaluate('document.activeElement.type'), 'password')
  await submit()
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".av-settings-password input[aria-invalid=true]").length',
    ),
    3,
  )
  const fictionalCurrent = crypto.randomUUID(),
    fictionalNew = 'aA1!' + crypto.randomUUID()
  await field('Current Password', fictionalCurrent)
  await field('New Password', 'x')
  await field('Confirm New Password', 'x')
  await submit()
  assert.match(
    await evaluate('document.querySelector("dialog [role=alert]").textContent'),
    /uppercase.*lowercase.*number.*symbol/,
  )
  await field('New Password', fictionalNew)
  await field('Confirm New Password', fictionalNew + 'different')
  await submit()
  assert.match(
    await evaluate('document.querySelector("dialog [role=alert]").textContent'),
    /do not match/,
  )
  await field('Confirm New Password', fictionalNew)
  await submit()
  assert.match(
    await evaluate('document.querySelector("dialog [role=alert]").textContent'),
    /Password changes are unavailable.*no password was changed/,
  )
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-settings-password input")].map(input=>input.value)',
    ),
    ['', '', ''],
  )
  assert.equal(await evaluate('!!document.querySelector(".av-settings-confirm")'), false)
  await close()
  await click('.av-settings-password-toggle')
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-settings-password input")].map(input=>input.value)',
    ),
    ['', '', ''],
  )
  await field('Current Password', crypto.randomUUID())
  await close()
  await click('.av-settings-password-toggle')
  assert.equal(await evaluate('document.querySelector(".av-settings-password input").value'), '')
  await close()
  await evaluate('document.querySelector(".av-dashboard-skip").focus()')
  await key('Enter', 'Enter', 13)
  assert.equal(await evaluate('location.hash'), '#/admin/settings')
  assert.equal(await evaluate('document.activeElement.id'), 'admin-dashboard-content')
  for (const width of [320, 768]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 840,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await click('.av-settings-password-toggle')
    for (let tab = 0; tab < 14; tab++) {
      await key('Tab', 'Tab', 9)
      assert.equal(
        await evaluate('document.querySelector("dialog[open]").contains(document.activeElement)'),
        true,
      )
    }
    for (let tab = 0; tab < 8; tab++) {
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
    await screenshot('password-responsive-' + width + '.png', false)
    await close()
    await saveDirtyName()
    await screenshot('saved-responsive-' + width + '.png', false)
    await close()
  }
  await choose('Light')
  await click('.av-admin-account summary')
  await click('.av-admin-account-menu button:last-child')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(await evaluate('location.hash'), '')
  await login()
  await waitFor('!!document.querySelector(".av-admin-nav")')
  await openSettings()
  assert.deepEqual(await profileValues(), ['Demo Administrator', 'admin@example.test', ''])
  assert.deepEqual(await switchValues(), ['true', 'true', 'true', 'false'])
  await call('Page.reload')
  await login()
  await waitFor('!!document.querySelector(".av-settings-profile-fields")')
  assert.deepEqual(await profileValues(), ['Demo Administrator', 'admin@example.test', ''])
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'),
    'a04-preserve-purchasing',
  )
  assert.equal(api.length, 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS: Settings/sidebar/history/skip navigation; fictional profile/required/email/phone validation; dirty/discard + drafts retained across Admin navigation; all four notification switches + keyboard; demo Save confirmation and memory save/reset; Light/Dark/System + OS changes across every Admin page and header override; password required/policy/mismatch/unavailable + cleared fields and no success; 2 themes × 9 widths; Figma panel geometry; all 14 A04 SVGs/native sizes; responsive password/confirmation keyboard dialogs; logout/reload reset; storage isolation; zero API requests. Screenshots: ' +
      folder,
  )
} finally {
  if (previousStorage !== undefined)
    await evaluate(
      previousStorage === null
        ? 'localStorage.removeItem("aurevix.purchasing.demo.v1")'
        : 'localStorage.setItem("aurevix.purchasing.demo.v1", ' +
            JSON.stringify(previousStorage) +
            ')',
    )
  await call('Emulation.setEmulatedMedia', { features: [] })
  ws.close()
}
