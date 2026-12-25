// Node 24, dedicated isolated Chrome on 9227, DEMO production preview on 4173.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoPassword } from '../src/services/mock/data/demoUsers.ts'
import { adminProductAssets } from '../src/modules/admin/assets/productAssets.ts'
import { adminReferenceAssets } from '../src/modules/admin/assets/referenceAssets.ts'
import { adminAccessAssets } from '../src/modules/admin/assets/accessAssets.ts'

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
    `(() => { const scope = document.querySelector('dialog[open]'); const label = [...scope.querySelectorAll('label')].find(label => label.textContent.replace(/ \\*$/, '') === ${JSON.stringify(label)}); if (!label) throw new Error('Missing field: ' + ${JSON.stringify(label)}); const element = document.getElementById(label.htmlFor); Object.getOwnPropertyDescriptor(element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })) })()`,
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
  await setInput('#username', 'himath.kaveesha')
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
const folder = join(tmpdir(), 'aurevix-admin-references-review')
const screenshot = async (name, fullPage = true) => {
  const shot = await call('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: fullPage,
  })
  await writeFile(join(folder, name), Buffer.from(shot.data, 'base64'))
}
const assetMap = new Map(
  Object.values({ ...adminAccessAssets, ...adminProductAssets, ...adminReferenceAssets }).flatMap(
    (pair) => Object.values(pair).map((asset) => [asset.src, asset]),
  ),
)
const required = new Set(
    Object.values(adminReferenceAssets).flatMap((pair) =>
      Object.values(pair).map((asset) => asset.src),
    ),
  ),
  seen = new Set()

const references = async () => {
  await click('.av-product-taxonomy')
  await waitFor('!!document.querySelector(".av-reference-columns")')
}
const returnCatalog = async () => {
  await click('.av-reference-back')
  await waitFor('!!document.querySelector(".av-product-columns")')
}
const rowSelector = (kind, recordId) =>
  '.av-reference-section--' + kind + ' [data-reference-id="' + recordId + '"]'
const action = async (kind, recordId, choice) => {
  await click(rowSelector(kind, recordId) + ' .av-reference-trigger')
  await waitFor('!!document.querySelector(".av-reference-actions")')
  await button(choice)
  await pause(30)
}
const status = (kind, recordId) =>
  evaluate(
    'document.querySelector(' +
      JSON.stringify(rowSelector(kind, recordId) + ' .av-access-badge') +
      ').textContent',
  )
const close = async () => {
  await key('Escape', 'Escape', 27)
  await waitFor('!document.querySelector("dialog[open]")')
}
let previousStorage
try {
  await mkdir(folder, { recursive: true })
  await call('Network.enable')
  await call('Runtime.enable')
  await call('Page.enable')
  await call('Page.bringToFront')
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
  await evaluate('localStorage.setItem("aurevix.purchasing.demo.v1", "a08-preserve-purchasing")')
  await catalog()
  await references()
  assert.equal(await evaluate('location.hash'), '#/admin/references')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Products',
  )
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-reference-list")].map(list => list.querySelectorAll("[data-reference-id]").length)',
    ),
    [5, 6, 5],
  )
  await returnCatalog()
  await evaluate('history.back()')
  await waitFor('!!document.querySelector(".av-reference-columns")')
  await evaluate('history.forward()')
  await waitFor('!!document.querySelector(".av-product-columns")')
  await references()
  await evaluate('document.querySelectorAll(".av-admin-nav button")[1].click()')
  await waitFor('!!document.querySelector(".av-product-columns")')
  await references()
  for (const [kind, query, expected] of [
    ['categories', 'CAT-002', 'Household'],
    ['brands', 'gamma', 'Brand Gamma'],
    ['units', '1,000 g', 'Kilogram'],
  ]) {
    const scope = '.av-reference-section--' + kind
    await setInput(scope + ' input', query)
    assert.deepEqual(
      await evaluate(
        '[...document.querySelectorAll(' +
          JSON.stringify(scope + ' .av-reference-record-copy strong') +
          ')].map(e => e.textContent)',
      ),
      [expected],
    )
    await setInput(scope + ' input', 'not-a-record')
    assert.equal(
      await evaluate('!!document.querySelector(' + JSON.stringify(scope + ' [role=status]') + ')'),
      true,
    )
    await setInput(scope + ' input', '')
  }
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
      await evaluate('document.fonts.ready.then(() => true)')
      await pause(35)
      assert.ok(
        await evaluate('document.documentElement.scrollWidth <= innerWidth'),
        'A08 overflow ' + theme + '/' + width,
      )
      assert.equal(
        await evaluate('getComputedStyle(document.querySelector(".aurevix-admin")).colorScheme'),
        theme,
      )
      await waitFor(
        '[...document.querySelectorAll(".aurevix-admin img")].every(image => image.complete && image.naturalWidth > 0)',
      )
      const images = await evaluate(
        '[...document.querySelectorAll(".aurevix-admin img")].filter(image => image.getBoundingClientRect().width > 0).map(image => ({ src: image.getAttribute("src"), width: image.offsetWidth, height: image.offsetHeight, ratio: image.getBoundingClientRect().width / image.getBoundingClientRect().height }))',
      )
      for (const image of images)
        if (assetMap.has(image.src)) {
          const asset = assetMap.get(image.src)
          assert.equal(image.width, asset.width)
          assert.equal(image.height, asset.height)
          assert.ok(Math.abs(image.ratio - asset.width / asset.height) < 0.01)
          if (required.has(image.src)) seen.add(image.src)
        }
      if (width === 1440) {
        const back = await evaluate(
          '(()=>{const e=document.querySelector(".av-reference-back"),r=e.getBoundingClientRect(),s=getComputedStyle(e);return {x:r.x,y:r.y,width:r.width,height:r.height,color:s.color,background:s.backgroundColor,radius:s.borderRadius}})()',
        )
        assert.equal(back.width, 276)
        assert.equal(back.height, 37)
        assert.equal(back.x, 1136)
        assert.ok(Math.abs(back.y - 171) < 2, JSON.stringify(back))
        assert.equal(back.background, theme === 'dark' ? 'rgb(25, 60, 101)' : 'rgb(234, 242, 255)')
        assert.equal(back.color, theme === 'dark' ? 'rgb(96, 165, 250)' : 'rgb(37, 99, 235)')
        assert.equal(back.radius, '8px')
      }
      await screenshot('references-' + theme + '-' + width + '.png')
    }
    for (const label of ['category', 'brand', 'unit']) {
      await button('Add ' + label)
      const images = await evaluate(
        '[...document.querySelectorAll("dialog img")].map(image => ({src:image.getAttribute("src"),width:image.offsetWidth,height:image.offsetHeight}))',
      )
      for (const image of images) {
        const asset = assetMap.get(image.src)
        assert.ok(asset)
        assert.equal(image.width, asset.width)
        assert.equal(image.height, asset.height)
        seen.add(image.src)
      }
      await screenshot('add-' + label + '-' + theme + '.png')
      await button('Cancel')
    }
    for (const [kind, id] of [
      ['categories', 'grocery'],
      ['brands', 'alpha'],
      ['units', 'pcs'],
    ]) {
      await click(rowSelector(kind, id) + ' .av-reference-trigger')
      await screenshot('menu-' + kind + '-' + theme + '.png')
      await click('.av-reference-menu-close')
      assert.equal(
        await evaluate('document.activeElement.classList.contains("av-reference-trigger")'),
        true,
      )
    }
  }
  assert.deepEqual([...seen].sort(), [...required].sort())
  const created = {}
  for (const [kind, label, duplicateName, duplicateCode] of [
    ['categories', 'Category', 'Grocery', 'cat-001'],
    ['brands', 'Brand', 'Brand Alpha', 'br-001'],
    ['units', 'Unit', 'Kilogram', 'kg'],
  ]) {
    await button('Add ' + label.toLowerCase())
    await submit()
    assert.equal(await evaluate('document.activeElement.getAttribute("role")'), 'alert')
    await field(label + ' Name', duplicateName.toUpperCase())
    await field(label + ' Code', duplicateCode)
    if (kind === 'units') await field('Measurement Type', 'Weight')
    await submit()
    assert.match(
      await evaluate('document.querySelector("dialog [role=alert]").textContent'),
      /name already exists.*code already exists/,
    )
    await field(label + ' Name', 'Demo Review ' + label)
    await field(label + ' Code', 'REVIEW-' + label.toUpperCase())
    await field(
      kind === 'units' ? 'Conversion (optional)' : 'Description (optional)',
      kind === 'units' ? '1 demo unit = 100 g' : 'Fictional review reference',
    )
    await submit()
    await waitFor('!document.querySelector("dialog[open]")')
    created[kind] = await evaluate(
      '[...document.querySelectorAll(' +
        JSON.stringify('.av-reference-section--' + kind + ' [data-reference-id]') +
        ')].find(e=>e.querySelector("strong").textContent===' +
        JSON.stringify('Demo Review ' + label) +
        ').dataset.referenceId',
    )
    await action(kind, created[kind], kind === 'units' ? 'View Unit Details' : 'View Details')
    assert.match(await evaluate('document.querySelector("dialog dl").textContent'), /Demo Review/)
    await close()
    await action(kind, created[kind], 'Edit ' + label)
    await field(label + ' Name', 'Demo Edited ' + label)
    await button('Cancel')
    assert.match(
      await evaluate(
        'document.querySelector(' +
          JSON.stringify(rowSelector(kind, created[kind])) +
          ').textContent',
      ),
      /Demo Review/,
    )
    await action(kind, created[kind], 'Edit ' + label)
    await field(label + ' Name', 'Demo Edited ' + label)
    await submit()
    await waitFor('!document.querySelector("dialog[open]")')
    await action(kind, created[kind], 'Deactivate ' + label)
    await button('Cancel')
    assert.equal(await status(kind, created[kind]), 'Active')
    await action(kind, created[kind], 'Deactivate ' + label)
    await button('Deactivate')
    await waitFor('!document.querySelector("dialog[open]")')
    assert.equal(await status(kind, created[kind]), 'Inactive')
  }
  await returnCatalog()
  await button('Add Product')
  const options = await evaluate(
    '[...document.querySelectorAll(".av-product-fields option")].map(e=>e.textContent).join(" ")',
  )
  assert.ok(!options.includes('Demo Edited'))
  await button('Cancel')
  await references()
  for (const [kind, label] of [
    ['categories', 'Category'],
    ['brands', 'Brand'],
    ['units', 'Unit'],
  ]) {
    await action(kind, created[kind], 'Activate ' + label)
    await button('Activate')
    await waitFor('!document.querySelector("dialog[open]")')
    assert.equal(await status(kind, created[kind]), 'Active')
  }
  for (const [kind, id, label] of [
    ['categories', 'grocery', 'Category'],
    ['brands', 'demo-harvest', 'Brand'],
    ['units', 'kg', 'Unit'],
  ]) {
    await action(kind, id, kind === 'units' ? 'View Product Usage' : 'View Linked Products')
    assert.ok((await evaluate('document.querySelectorAll(".av-reference-details li").length')) > 0)
    await close()
    await action(kind, id, 'Deactivate ' + label)
    assert.equal(
      await evaluate('document.querySelector("dialog h2").textContent'),
      'Deactivation blocked',
    )
    await close()
    assert.equal(await status(kind, id), 'Active')
    await action(kind, id, 'Edit ' + label)
    await click('dialog input[type=radio][value=Inactive]')
    await submit()
    assert.match(
      await evaluate('document.querySelector("dialog [role=alert]").textContent'),
      /Cannot deactivate/,
    )
    await button('Cancel')
  }
  await action('units', 'kg', 'Edit Unit')
  await field('Measurement Type', 'Volume')
  await submit()
  assert.match(
    await evaluate('document.querySelector("dialog [role=alert]").textContent'),
    /Cannot change the measurement type/,
  )
  await field('Measurement Type', 'Weight')
  await field('Conversion (optional)', '1 kg = 1,000 g (demo note)')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.match(
    await evaluate(
      'document.querySelector(' + JSON.stringify(rowSelector('units', 'kg')) + ').textContent',
    ),
    /demo note/,
  )
  await action('categories', 'grocery', 'Edit Category')
  await field('Category Name', 'Grocery Updated')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  await returnCatalog()
  assert.match(
    await evaluate('document.querySelector(".av-product-details dl").textContent'),
    /Grocery Updated/,
  )
  await button('Add Product')
  await field('Product Name', 'Demo Integrated Product')
  await field('Product Code / SKU', 'DEMO-A08-INTEGRATION')
  await field('Category', created.categories)
  await field('Brand', created.brands)
  await field('Base Unit', created.units)
  await submit()
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.deepEqual(await names(), ['Demo Integrated Product'])
  await references()
  for (const [kind, label] of [
    ['categories', 'Category'],
    ['brands', 'Brand'],
    ['units', 'Unit'],
  ]) {
    await action(
      kind,
      created[kind],
      kind === 'units' ? 'View Product Usage' : 'View Linked Products',
    )
    assert.match(
      await evaluate('document.querySelector(".av-reference-details ul").textContent'),
      /Demo Integrated Product/,
    )
    await close()
    await action(kind, created[kind], 'Deactivate ' + label)
    assert.equal(
      await evaluate('document.querySelector("dialog h2").textContent'),
      'Deactivation blocked',
    )
    await close()
  }
  await evaluate('document.querySelectorAll(".av-admin-nav button")[2].click()')
  await waitFor('!!document.querySelector(".av-access-user-table")')
  await click('.av-access-switch')
  await waitFor('!!document.querySelector(".av-access-role-catalog")')
  await catalog()
  await references()
  assert.match(
    await evaluate('document.querySelector(".av-reference-columns").textContent'),
    /Grocery Updated/,
  )
  await evaluate('document.querySelectorAll(".av-admin-nav button")[0].click()')
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  await catalog()
  await references()
  await evaluate('document.querySelector(".av-dashboard-skip").focus()')
  await key('Enter', 'Enter', 13)
  assert.equal(await evaluate('location.hash'), '#/admin/references')
  assert.equal(await evaluate('document.activeElement.id'), 'admin-dashboard-content')
  for (const width of [320, 768]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 840,
      deviceScaleFactor: 1,
      mobile: false,
    })
    for (const label of ['category', 'brand', 'unit']) {
      await button('Add ' + label)
      for (let tab = 0; tab < 12; tab++) {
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
      assert.ok(
        await evaluate(
          '(()=>{const r=document.querySelector("dialog[open]").getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight})()',
        ),
      )
      await evaluate('document.querySelector("dialog").scrollTop=0')
      await screenshot('add-' + label + '-responsive-' + width + '.png', false)
      await close()
      assert.equal(
        await evaluate('document.activeElement.classList.contains("av-reference-add")'),
        true,
      )
    }
    await click(rowSelector('categories', 'grocery') + ' .av-reference-trigger')
    await key('Tab', 'Tab', 9)
    await key('ArrowDown', 'ArrowDown', 40)
    assert.equal(await evaluate('document.activeElement.textContent'), 'Edit Category')
    await key('End', 'End', 35)
    assert.equal(await evaluate('document.activeElement.textContent'), 'Deactivate Category')
    await close()
  }
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'),
    'a08-preserve-purchasing',
  )
  await click('.av-admin-account summary')
  await click('.av-admin-account-menu button:last-child')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(await evaluate('location.hash'), '')
  await login()
  await waitFor('!!document.querySelector(".av-admin-nav")')
  await catalog()
  await references()
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-reference-list")].map(list=>list.querySelectorAll("[data-reference-id]").length)',
    ),
    [5, 6, 5],
  )
  assert.match(
    await evaluate('document.querySelector(".av-reference-section--categories").textContent'),
    /Grocery/,
  )
  assert.doesNotMatch(
    await evaluate('document.querySelector(".av-reference-columns").textContent'),
    /Demo Edited/,
  )
  await call('Page.reload')
  await login()
  await waitFor('!!document.querySelector(".av-reference-columns")')
  assert.equal(api.length, 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS: A07/A08/back/sidebar/history/skip navigation; all searches; forms required/duplicate names and codes/edit/cancel; inactive choices excluded; activation/deactivation and linked-product protections; stable reference edits reflected in A07; new product linked to new references; optional conversions + measurement protection; session/logout/reload isolation; 2 themes × 9 widths; Figma back-button geometry/colors; all 14 A08 SVGs; 6 responsive dialog keyboard checks; action keyboard/focus; zero API requests. Screenshots: ' +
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
  ws.close()
}
