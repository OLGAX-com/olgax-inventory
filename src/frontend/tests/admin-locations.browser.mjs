// Node 24; isolated Chrome :9227; DEMO production preview :4173. No backend.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoPassword } from '../src/services/mock/data/demoUsers.ts'
import { adminLocationAssets } from '../src/modules/admin/assets/locationAssets.ts'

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
const branches = async () => {
  await evaluate('document.querySelectorAll(".av-admin-nav button")[3].click()')
  await waitFor('document.querySelectorAll(".av-location-row").length > 0')
}
const row = (id) => `[data-location-id="${id}"]`
const menu = async (id) => {
  await click(row(id) + ' .av-location-trigger')
  await waitFor('!!document.querySelector(".av-location-menu[open]")')
}
const folder = join(tmpdir(), 'aurevix-admin-locations-review')
const screenshot = async (name, full = true) => {
  const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full })
  await writeFile(join(folder, name), Buffer.from(shot.data, 'base64'))
}
const assetMap = new Map(
  Object.values(adminLocationAssets).flatMap((pair) =>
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
  await call('Page.navigate', { url: 'http://127.0.0.1:4173' })
  await login()
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  previousStorage = await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")')
  await evaluate('localStorage.setItem("aurevix.purchasing.demo.v1","a06-preserve-purchasing")')
  await evaluate(
    '[...document.querySelectorAll(".av-admin-quick-action-grid button")].find(button=>button.textContent.includes("Manage branches")).click()',
  )
  await waitFor('!!document.querySelector(".av-location-directories")')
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
  assert.equal(await evaluate('document.querySelectorAll(".av-location-row").length'), 6)
  await evaluate('history.back()')
  await waitFor('!!document.querySelector(".av-admin-kpis")')
  await evaluate('history.forward()')
  await waitFor('!!document.querySelector(".av-location-directories")')
  const locationHash = await evaluate('location.hash')
  await click('.av-dashboard-skip')
  assert.equal(await evaluate('location.hash'), locationHash)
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
        `Page overflow ${theme} ${width}`,
      )
      await checkAssets()
      await screenshot(`locations-${theme}-${width}.png`)
    }
    await button('Add Location')
    await checkAssets()
    await screenshot(`add-${theme}.png`, false)
    await button('Cancel')
    for (const [id, name] of [
      ['demo-hq', 'active'],
      ['demo-storage', 'storage'],
      ['demo-overflow', 'planned'],
    ]) {
      await menu(id)
      await screenshot(`menu-${name}-${theme}.png`, false)
      assert.equal(
        await evaluate('document.activeElement.textContent.trim()'),
        name === 'active'
          ? 'View Location Details'
          : name === 'storage'
            ? 'View Sub-location Details'
            : 'View Planned Facility',
      )
      await key('End', 'End', 35)
      assert.equal(
        await evaluate('document.activeElement.textContent.trim()'),
        name === 'planned'
          ? 'Review Activation'
          : name === 'storage'
            ? 'Deactivate Sub-location'
            : 'Deactivate Location',
      )
      await close()
      assert.equal(
        await evaluate('document.activeElement.getAttribute("aria-label")'),
        `Actions for ${id === 'demo-hq' ? 'HQ / Main Branch' : id === 'demo-storage' ? 'Branch Storage' : 'Overflow Location'}`,
      )
    }
    await menu('demo-hq')
    await button('Deactivate Location')
    await screenshot(`deactivate-${theme}.png`, false)
    await button('Review Requirements')
    assert.match(
      await evaluate('document.querySelector(".av-location-review").textContent'),
      /Active stockUnavailableOpen requestsUnavailableAssigned staffUnavailable.*No location was deactivated/,
    )
    await button('Close')
    assert.match(
      await evaluate(`document.querySelector(${JSON.stringify(row('demo-hq'))}).textContent`),
      /Active/,
    )
  }
  assert.deepEqual([...seen].sort(), [...assetMap.keys()].sort())
  for (const [id, action, content] of [
    ['demo-hq', 'View Location Details', 'HQ-001'],
    ['demo-storage', 'View Parent Branch', 'Branch 01'],
    ['demo-hq', 'View Assigned Staff', 'Staff assignments unavailable'],
    ['demo-hq', 'View Inventory', 'Inventory data unavailable'],
    ['demo-overflow', 'Review Activation', 'Activation review unavailable'],
  ]) {
    await menu(id)
    await button(action)
    assert.match(
      await evaluate('document.querySelector(".av-location-details").textContent'),
      new RegExp(content),
    )
    await button('Close')
  }
  await button('Add Location')
  await submit()
  assert.match(
    await evaluate('document.querySelector(".av-access-errors").textContent'),
    /location name.*Select Branch/,
  )
  await field('Location Name', ' branch   01 ')
  await field('Location Type', 'Branch')
  await submit()
  assert.match(
    await evaluate('document.querySelector(".av-access-errors").textContent'),
    /already exists/,
  )
  await field('Location Name', 'Demo Review Branch')
  await field('Location Type', 'Storage')
  await submit()
  assert.match(
    await evaluate('document.querySelector(".av-access-errors").textContent'),
    /parent branch/,
  )
  await field('Location Type', 'Branch')
  await field('Location Address', 'Fictional review address')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  const newId = await evaluate(
    '[...document.querySelectorAll(".av-location-row")].find(row=>row.textContent.includes("Demo Review Branch")).dataset.locationId',
  )
  assert.equal(await evaluate('document.querySelectorAll(".av-location-row").length'), 7)
  assert.match(
    await evaluate('document.querySelector(".av-location-planned").textContent'),
    /Demo Review Branch/,
  )
  await menu(newId)
  await button('Edit Planned Details')
  await field('Location Name', 'Demo Edited Branch')
  await evaluate(
    '[...document.querySelectorAll(".av-location-status input")].find(input=>input.value==="Active").click()',
  )
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.match(
    await evaluate(
      'document.querySelector(".av-location-directory .av-location-count").textContent',
    ),
    /4 Active Branches/,
  )
  assert.match(
    await evaluate('document.querySelector(".av-location-hierarchy").textContent'),
    /Demo Edited Branch/,
  )
  await menu(newId)
  await button('Edit Location')
  assert.equal(await evaluate('document.querySelector("input[value=Planned]").disabled'), true)
  assert.equal(
    await evaluate(`document.querySelector('select option[value=${newId}]') === null`),
    true,
    'self parent is excluded',
  )
  await field('Location Name', 'Discarded Name')
  await button('Cancel')
  await menu(newId)
  await button('View Location Details')
  assert.match(
    await evaluate('document.querySelector(".av-location-details").textContent'),
    /Demo Edited Branch.*Fictional review address/,
  )
  await button('Close')
  await menu('demo-overflow')
  await button('Assign Parent Location')
  await field('Parent Location (optional)', 'demo-branch-02')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  await menu('demo-overflow')
  await button('View Planned Facility')
  assert.match(
    await evaluate('document.querySelector(".av-location-details").textContent'),
    /ParentBranch 02/,
  )
  await button('Close')
  await button('Add Location')
  await field('Location Name', 'Demo Review Storage')
  await field('Location Type', 'Storage')
  await field('Parent Branch', 'demo-branch-02')
  await evaluate(
    '[...document.querySelectorAll(".av-location-status input")].find(input=>input.value==="Active").click()',
  )
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  const storageId = await evaluate(
    '[...document.querySelectorAll(".av-location-row")].find(row=>row.textContent.includes("Demo Review Storage")).dataset.locationId',
  )
  assert.match(
    await evaluate(
      'document.querySelector(".av-location-warehouses .av-location-count").textContent',
    ),
    /1 Active Warehouse/,
  )
  await menu(storageId)
  await button('Edit Storage Details')
  await field('Parent Branch', 'demo-branch-01')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  await menu(storageId)
  await button('View Parent Branch')
  assert.match(
    await evaluate('document.querySelector(".av-location-details").textContent'),
    /BR-001/,
  )
  await button('Close')
  await menu(storageId)
  await button('Deactivate Sub-location')
  await button('Cancel')
  assert.equal(await evaluate('document.querySelectorAll(".av-location-row").length'), 8)
  for (const width of [320, 768]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 840,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await button('Add Location')
    assert.equal(await evaluate('document.activeElement.tagName'), 'INPUT')
    for (let tab = 0; tab < 15; tab++) {
      await key('Tab', 'Tab', 9)
      assert.equal(
        await evaluate('document.querySelector("dialog[open]").contains(document.activeElement)'),
        true,
      )
    }
    for (let tab = 0; tab < 12; tab++) {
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
      'No page overflow while a responsive dialog is open',
    )
    await evaluate('document.querySelector("dialog[open]").scrollTop=0')
    await screenshot(`add-responsive-${width}.png`, false)
    await close()
    assert.match(await evaluate('document.activeElement.textContent'), /Add Location/)
    await menu('demo-storage')
    await key('ArrowDown', 'ArrowDown', 40)
    assert.equal(await evaluate('document.activeElement.textContent'), 'Edit Storage Details')
    await close()
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1070,
    deviceScaleFactor: 1,
    mobile: false,
  })
  for (const [index, destination] of [
    [0, '.av-admin-kpis'],
    [1, '.av-product-columns'],
    [2, '.av-access-user-table'],
  ]) {
    await evaluate(`document.querySelectorAll('.av-admin-nav button')[${index}].click()`)
    await waitFor(`!!document.querySelector('${destination}')`)
    await branches()
    assert.match(
      await evaluate(
        'document.querySelector(".av-location-directory .av-location-count").textContent',
      ),
      /4 Active Branches/,
    )
  }
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'),
    'a06-preserve-purchasing',
  )
  await click('.av-admin-account summary')
  await click('.av-admin-account-menu button:last-child')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(await evaluate('location.hash'), '')
  await login()
  await waitFor('!!document.querySelector(".av-admin-nav")')
  await branches()
  assert.equal(await evaluate('document.querySelectorAll(".av-location-row").length'), 6)
  assert.match(
    await evaluate(
      'document.querySelector(".av-location-directory .av-location-count").textContent',
    ),
    /3 Active Branches/,
  )
  await call('Page.reload')
  await login()
  await waitFor('!!document.querySelector(".av-location-directories")')
  assert.equal(await evaluate('document.querySelectorAll(".av-location-row").length'), 6)
  assert.equal(api.length, 0)
  assert.deepEqual(errors, [])
  console.log(
    `PASS A06: sidebar/Quick Action/history/skip navigation; derived counts/hierarchy; all action menus/details/parent/staff/inventory/activation boundaries; review-only deactivation; Add/Edit validation/duplicates/cancel/status/parent assignment; navigation/logout/reload isolation; 2 themes × 9 widths; keyboard dialogs/menus/focus; all 10 SVG geometries; zero API requests. Screenshots: ${folder}`,
  )
} finally {
  if (previousStorage !== undefined)
    await evaluate(
      previousStorage === null
        ? 'localStorage.removeItem("aurevix.purchasing.demo.v1")'
        : `localStorage.setItem("aurevix.purchasing.demo.v1", ${JSON.stringify(previousStorage)})`,
    )
  ws.close()
}
