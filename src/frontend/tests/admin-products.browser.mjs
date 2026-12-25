// Node 24, dedicated isolated Chrome on 9227, DEMO production preview on 4173.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoPassword } from '../src/services/mock/data/demoUsers.ts'
import { adminProductAssets } from '../src/modules/admin/assets/productAssets.ts'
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
const folder = join(tmpdir(), 'aurevix-admin-products-review')
const screenshot = async (name) => {
  const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  await writeFile(join(folder, name), Buffer.from(shot.data, 'base64'))
}
const assetMap = new Map(
  Object.values({ ...adminAccessAssets, ...adminProductAssets }).flatMap((pair) =>
    Object.values(pair).map((asset) => [asset.src, asset]),
  ),
)
const required = new Set(
    Object.values(adminProductAssets).flatMap((pair) =>
      Object.values(pair).map((asset) => asset.src),
    ),
  ),
  seen = new Set()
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
  await evaluate('localStorage.setItem("aurevix.purchasing.demo.v1", "catalog-must-preserve")')
  await catalog()
  assert.equal(await evaluate('location.hash'), '#/admin/products')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Products',
  )
  assert.equal(
    await evaluate('document.querySelector(".av-product-details h3").textContent'),
    'Coffee Beans',
  )
  assert.equal((await names()).length, 5)
  await click('.av-product-rows li:nth-child(2) button')
  assert.equal(
    await evaluate('document.querySelector(".av-product-details h3").textContent'),
    'Cleaning Liquid',
  )
  assert.match(
    await evaluate('document.querySelector(".av-product-details dl").textContent'),
    /Demo Care.*Demo Household Supplies/,
  )
  await evaluate('document.querySelector(".av-product-rows button").focus()')
  await key('ArrowDown', 'ArrowDown', 40)
  assert.equal(
    await evaluate('document.querySelector(".av-product-details h3").textContent'),
    'Cleaning Liquid',
  )
  await key('Home', 'Home', 36)
  assert.equal(
    await evaluate('document.querySelector(".av-product-details h3").textContent'),
    'Coffee Beans',
  )
  for (const query of ['Coffee', '250 g', 'SKU-COF-001-1KG', 'DEMO-COF-1']) {
    await setInput('.av-product-search input', query)
    assert.deepEqual(await names(), ['Coffee Beans'])
  }
  await click('.av-product-clear')
  await button('Filter')
  await field('Category', 'grocery')
  await field('Product Status', 'Active')
  await field('Variants', 'multiple')
  await button('Apply Filters')
  assert.deepEqual(await names(), ['Coffee Beans', 'Rice Bag', 'Cooking Oil'])
  await button('Filter')
  await field('Category', 'household')
  await key('Escape', 'Escape', 27)
  assert.equal((await names()).length, 3, 'Escape must discard filter draft')
  await button('Filter')
  await button('Reset')
  await button('Apply Filters')
  assert.equal((await names()).length, 5)
  await setInput('.av-product-search input', 'no-match')
  assert.equal((await names()).length, 0)
  assert.equal(await evaluate('!!document.querySelector(".av-product-details-actions")'), false)
  await click('.av-product-clear')
  await click('.av-product-taxonomy')
  await waitFor('!!document.querySelector(".av-reference-columns")')
  assert.equal(await evaluate('location.hash'), '#/admin/references')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Products',
  )
  await click('.av-reference-back')
  await waitFor('!!document.querySelector(".av-product-columns")')
  assert.equal(await evaluate('location.hash'), '#/admin/products')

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
      await pause(30)
      assert.ok(
        await evaluate('document.documentElement.scrollWidth <= innerWidth'),
        `Page overflow ${theme} ${width}`,
      )
      assert.equal(
        await evaluate(
          'getComputedStyle(document.querySelector(".av-product-rows button[aria-pressed=true]")).backgroundColor',
        ),
        theme === 'dark' ? 'rgb(25, 60, 101)' : 'rgb(234, 242, 255)',
      )
      const images = await evaluate(
        '[...document.querySelectorAll(".aurevix-admin img")].filter(image => image.getBoundingClientRect().width > 0).map(image => ({ src: image.getAttribute("src"), width: image.offsetWidth, height: image.offsetHeight, loaded: image.complete && image.naturalWidth > 0, ratio: image.getBoundingClientRect().width / image.getBoundingClientRect().height }))',
      )
      for (const image of images)
        if (assetMap.has(image.src)) {
          const asset = assetMap.get(image.src)
          assert.equal(image.loaded, true, image.src)
          assert.equal(image.width, asset.width, image.src)
          assert.equal(image.height, asset.height, image.src)
          assert.ok(Math.abs(image.ratio - asset.width / asset.height) < 0.01, image.src)
          if (required.has(image.src)) seen.add(image.src)
        }
      await screenshot(`catalog-${theme}-${width}.png`)
    }
    for (const [open, close, name] of [
      ['Add Product', 'Cancel', 'add'],
      ['Edit Product', 'Cancel', 'edit'],
      ['Manage Variants', 'Back', 'variants'],
      ['Filter', null, 'filters'],
    ]) {
      await button(open)
      await screenshot(`${name}-${theme}.png`)
      if (close) await button(close)
      else await key('Escape', 'Escape', 27)
    }
  }
  assert.deepEqual([...seen].sort(), [...required].sort())
  await button('Add Product')
  await submit()
  assert.equal(
    await evaluate('document.querySelector("dialog [role=alert]") === document.activeElement'),
    true,
  )
  await field('Product Name', 'Demo Review Product')
  await field('Product Code / SKU', 'SKU-COF-001')
  await field('Category', 'grocery')
  await field('Base Unit', 'kg')
  await submit()
  assert.match(
    await evaluate('document.querySelector("dialog [role=alert]").textContent'),
    /already belongs/,
  )
  await field('Product Code / SKU', 'DEMO-REVIEW')
  await field('Brand', 'demo-harvest')
  await field('Supplier', 'demo-grocery')
  await field('Packaging', 'Bag')
  await submit()
  await waitFor('!!document.querySelector(".av-product-form--variants")')
  await button('Back')
  assert.equal(
    await evaluate('document.querySelector(".av-product-fields input").value'),
    'Demo Review Product',
  )
  await submit()
  await button('+ Add Variant')
  await field('Variant size / label', '250 g')
  await field('Variant SKU', 'SKU-COF-001-250G')
  await submit()
  assert.match(
    await evaluate('document.querySelector("dialog [role=alert]").textContent'),
    /already belongs/,
  )
  await field('Variant SKU', 'DEMO-REVIEW-250G')
  await field('Barcode (optional)', 'DEMO-REVIEW-BARCODE')
  await button('Done')
  await button('+ Add Variant')
  await field('Variant size / label', '1 kg')
  await field('Variant SKU', 'demo-review-250g')
  await submit()
  assert.match(
    await evaluate('document.querySelector("dialog [role=alert]").textContent'),
    /already belongs/,
  )
  await field('Variant SKU', 'DEMO-REVIEW-1KG')
  await button('Done')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.deepEqual(await names(), ['Demo Review Product'])
  assert.match(
    await evaluate('document.querySelector(".av-product-pagination").textContent'),
    /6–6 of 6.*Page 2 of 2/,
  )
  assert.equal(
    await evaluate('document.querySelector(".av-product-details h3").textContent'),
    'Demo Review Product',
  )
  await button('Edit Product')
  await field('Product Name', 'Demo Edited Product')
  await field('Status', 'Inactive')
  await submit()
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.equal(
    await evaluate('document.querySelector(".av-product-details h3").textContent'),
    'Demo Edited Product',
  )
  assert.match(
    await evaluate('document.querySelector(".av-product-details-identity").textContent'),
    /Inactive/,
  )
  await button('Manage Variants')
  await button('+ Add Variant')
  await field('Variant size / label', 'Unsaved')
  await key('Escape', 'Escape', 27)
  assert.equal(
    await evaluate('document.querySelectorAll(".av-product-variant-cards li").length'),
    2,
  )
  await button('Filter')
  await field('Product Status', 'Inactive')
  await button('Apply Filters')
  assert.deepEqual(await names(), ['Demo Edited Product'])
  await click('.av-product-clear')
  await click('.av-product-pagination button:first-child')
  assert.equal((await names()).length, 5)
  await click('.av-product-pagination button:last-child')
  assert.equal((await names()).length, 1)
  await evaluate('document.querySelectorAll(".av-admin-nav button")[2].click()')
  await waitFor('!!document.querySelector(".av-access-user-table")')
  await click('.av-access-switch')
  await waitFor('!!document.querySelector(".av-access-role-catalog")')
  await catalog()
  assert.match(
    await evaluate('document.querySelector(".av-product-list-heading").textContent'),
    /6 DEMO PRODUCTS/,
  )
  await evaluate('document.querySelectorAll(".av-admin-nav button")[0].click()')
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  await catalog()
  assert.match(
    await evaluate('document.querySelector(".av-product-list-heading").textContent'),
    /6 DEMO PRODUCTS/,
  )
  await evaluate('document.querySelector(".av-dashboard-skip").focus()')
  await key('Enter', 'Enter', 13)
  assert.equal(await evaluate('location.hash'), '#/admin/products')
  assert.equal(await evaluate('document.activeElement.id'), 'admin-dashboard-content')
  await evaluate('history.back()')
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  await evaluate('history.forward()')
  await waitFor('!!document.querySelector(".av-product-columns")')
  for (const width of [320, 768]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 840,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await click('.av-admin-menu-toggle')
    assert.equal(
      await evaluate(
        'document.querySelector(".av-admin-menu-toggle").getAttribute("aria-expanded")',
      ),
      'true',
    )
    await click('.av-admin-menu-toggle')
    for (const open of ['Add Product', 'Edit Product', 'Manage Variants', 'Filter']) {
      await button(open)
      for (let tab = 0; tab < 14; tab++) {
        await key('Tab', 'Tab', 9)
        assert.equal(
          await evaluate('document.querySelector("dialog[open]").contains(document.activeElement)'),
          true,
        )
      }
      for (let tab = 0; tab < 9; tab++) {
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
      await screenshot(`${open.replaceAll(' ', '-').toLowerCase()}-responsive-${width}.png`)
      await key('Escape', 'Escape', 27)
      assert.equal(await evaluate('document.querySelectorAll("dialog[open]").length'), 0)
    }
  }
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'),
    'catalog-must-preserve',
  )
  await click('.av-admin-account summary')
  await click('.av-admin-account-menu button:last-child')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(await evaluate('location.hash'), '')
  await login()
  await waitFor('!!document.querySelector(".av-admin-nav")')
  await catalog()
  assert.match(
    await evaluate('document.querySelector(".av-product-list-heading").textContent'),
    /5 DEMO PRODUCTS/,
  )
  await call('Page.reload')
  await login()
  await waitFor('!!document.querySelector(".av-product-columns")')
  assert.equal((await names()).length, 5)
  assert.equal(api.length, 0)
  assert.deepEqual(errors, [])
  console.log(
    `PASS: Products/sidebar/history/Dashboard/Users/Roles navigation; selection + arrow keys; product/variant/SKU/barcode search; filter apply/reset/cancel; Add/Edit/variants + Back/validation/duplicate SKUs/atomic save/cancel; pagination; A08 boundary; 2 themes × 9 widths; all A07 and shared SVG geometries; 8 responsive dialog keyboard checks; storage isolation; fresh session/logout/reload reset; zero API requests. Screenshots: ${folder}`,
  )
} finally {
  if (previousStorage !== undefined)
    await evaluate(
      previousStorage === null
        ? 'localStorage.removeItem("aurevix.purchasing.demo.v1")'
        : `localStorage.setItem('aurevix.purchasing.demo.v1', ${JSON.stringify(previousStorage)})`,
    )
  ws.close()
}
