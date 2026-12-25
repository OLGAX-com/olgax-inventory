import { demoPassword } from '../src/services/mock/data/demoUsers.ts'
// Requires a DEMO production preview on 4173 and headless Chrome debugging on 9227.
import { writeFile, mkdir, readdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const targets = await (await fetch('http://127.0.0.1:9227/json')).json()
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }))
let id = 0
const pending = new Map()
const api = []
const runtimeErrors = []
ws.addEventListener('message', (e) => {
  const r = JSON.parse(e.data)
  if (r.id) {
    const p = pending.get(r.id)
    pending.delete(r.id)
    r.error ? p.reject(new Error(JSON.stringify(r.error) + ' ' + p.method)) : p.resolve(r.result)
  } else if (r.method === 'Runtime.exceptionThrown')
    runtimeErrors.push(r.params.exceptionDetails.text)
  else if (
    r.method === 'Network.requestWillBeSent' &&
    new URL(r.params.request.url).pathname.startsWith('/api')
  )
    api.push(r.params.request.url)
})
const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id
    pending.set(n, { resolve, reject, method })
    ws.send(JSON.stringify({ id: n, method, params }))
  })
const evaluate = async (expression) => {
  const r = await call('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  })
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails))
  return r.result.value
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (expression) => {
  for (let n = 0; n < 100; n++) {
    if (await evaluate(expression)) return
    await pause(50)
  }
  throw new Error('Timed out: ' + expression)
}
const setInput = (selector, value, select = false) =>
  evaluate(
    `(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(${select ? 'HTMLSelectElement' : 'HTMLInputElement'}.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('${select ? 'change' : 'input'}',{bubbles:true}))})()`,
  )
const login = async (username) => {
  await waitFor('!!document.querySelector("#username")')
  await setInput('#username', username)
  await setInput('#password', demoPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
}
const folder = process.env.TEMP + '/aurevix-purchasing-complete-review/'
await mkdir(folder, { recursive: true })
const downloadsFolder = folder + 'downloads-' + Date.now()
await mkdir(downloadsFolder, { recursive: true })
const screenshot = async (name) => {
  const r = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  await writeFile(folder + name, Buffer.from(r.data, 'base64'))
}
const click = async (text) => {
  await evaluate(
    `(()=>{const e=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(text)} && e.getBoundingClientRect().width && !e.disabled);if(!e)throw new Error('Button missing: '+${JSON.stringify(text)});e.click()})()`,
  )
  await pause(80)
}
const route = async (screen, query = '') => {
  await evaluate(`location.hash=${JSON.stringify('#/purchasing/' + screen + query)}`)
  await waitFor(`!!document.querySelector('.p-screen-${screen}')`)
  await pause(100)
}
const setLabel = async (text, value) => {
  const selector = await evaluate(
    `(()=>{const e=[...document.querySelectorAll('label')].find(e=>e.textContent.trim().startsWith(${JSON.stringify(text)}))?.querySelector('input,select,textarea');if(!e)throw new Error('Label missing');e.id=e.id||'browser-test-field';return '#'+CSS.escape(e.id)})()`,
  )
  const tag = await evaluate(`document.querySelector(${JSON.stringify(selector)}).tagName`)
  if (tag === 'TEXTAREA')
    await evaluate(
      `(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    )
  else await setInput(selector, value, tag === 'SELECT')
}
const closeDialog = async () => {
  await waitFor('!!document.querySelector("dialog[open]")')
  await evaluate('document.querySelector(".p-dialog-close").click()')
  await pause(50)
}
try {
  await call('Network.enable')
  await call('Page.enable')
  await call('Runtime.enable')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1360,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await call('Page.navigate', { url: 'http://127.0.0.1:4173' })
  await waitFor('!!document.querySelector("#username")||!!document.querySelector(".p01")')
  await evaluate('localStorage.clear();location.reload()')
  await waitFor('!!document.querySelector("#username")')
  await setInput('#username', 'demo.dinuki')
  await setInput('#password', 'invalid-fictional-input')
  await evaluate('document.querySelector("form").requestSubmit()')
  await waitFor('!!document.querySelector("[role=alert]")')
  assert.equal(await evaluate('!!document.querySelector(".p01")'), false)
  await login('demo.dinuki')
  await waitFor('document.querySelectorAll(".p01-order").length===4')
  for (const screen of ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08']) {
    console.log('Screen', screen)
    await route(screen)
    for (const width of [320, 390, 768, 900, 1024, 1440]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: width < 901 ? 1700 : 1360,
        deviceScaleFactor: 1,
        mobile: width < 901,
      })
      await pause(30)
      assert.ok(
        (await evaluate('document.documentElement.scrollWidth')) <= width,
        screen + ' overflow ' + width,
      )
    }
    for (const width of [1440, 390]) {
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height: width === 390 ? 1700 : 1360,
        deviceScaleFactor: 1,
        mobile: width === 390,
      })
      for (const theme of ['light', 'dark']) {
        await evaluate(
          `(()=>{const e=document.querySelector('.p01');if(!e.classList.contains('p01--${theme}'))document.querySelector('.p01-theme').click()})()`,
        )
        await pause(80)
        await screenshot(screen + '-' + width + '-' + theme + '.png')
      }
    }
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1360,
    deviceScaleFactor: 1,
    mobile: false,
  })
  for (const [label, count] of [
    ['Awaiting PO approval', 5],
    ['Supplier replies', 3],
    ['Receipts to review', 3],
  ]) {
    await route('P01')
    await click('Review ' + label)
    await waitFor('!!document.querySelector(".p-screen-P08")')
    assert.match(
      await evaluate('document.querySelector(".p01-pagination").textContent'),
      new RegExp('of ' + count),
    )
    await click('Open selected order')
    await waitFor('!!document.querySelector(".p-screen-P05")')
  }
  await route('P04')
  await click('Save draft')
  assert.equal(await evaluate('document.querySelector("form").checkValidity()'), false)
  assert.equal(await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'), null)
  await route('P02')
  await setInput('input[type=search]:not(.p01-header-search input)', 'no-such-item')
  await waitFor('document.querySelector(".p01-empty")?.textContent.includes("No")')
  await setInput('input[type=search]:not(.p01-header-search input)', '')
  await click('Compare suppliers')
  await waitFor('!!document.querySelector(".p-screen-P06")')
  assert.ok(await evaluate('!!document.querySelector(".p-table tbody tr")'))
  await setLabel('Product', 'prd-oil')
  await click('Select offer')
  await click('Add selected offer to draft')
  await waitFor('!!document.querySelector(".p-draft-form")')
  assert.equal(
    await evaluate('new URLSearchParams(location.hash.split("?")[1]).has("alertId")'),
    false,
  )
  await route('P02')
  await click('Compare suppliers')
  await waitFor('!!document.querySelector(".p-screen-P06")')
  await evaluate('document.querySelector(".p-table input[type=checkbox]").click()')
  await click('Compare selected')
  await closeDialog()
  await click('Select offer')
  await click('Add selected offer to draft')
  await waitFor('!!document.querySelector(".p-draft-form")')
  assert.ok(await evaluate('document.querySelectorAll(".p-edit-lines input")[1].value'))
  await setInput('[aria-label="Quantity line 1"]', '3')
  await setLabel('Notes', 'Complete workflow test')
  await evaluate("location.hash='#/purchasing/P01'")
  await waitFor('!!document.querySelector("dialog[open]")')
  await click('Keep editing')
  assert.ok(await evaluate('!!document.querySelector(".p-draft-form")'))
  await click('+ Add product')
  assert.equal(await evaluate('document.querySelectorAll(".p-edit-lines>li").length'), 2)
  await evaluate('document.querySelectorAll(".p-edit-lines>li")[1].querySelector("button").click()')
  await click('+ Add product')
  await setInput(
    '[aria-label="Product line 2"]',
    await evaluate(`document.querySelector('[aria-label="Product line 1"]').value`),
    true,
  )
  await setInput('[aria-label="Unit price line 2"]', '100')
  await click('Save draft')
  await waitFor('document.activeElement?.id==="draft-errors"')
  assert.equal(
    await evaluate(
      `document.querySelector('[aria-label="Product line 2"]').getAttribute("aria-invalid")`,
    ),
    'true',
  )
  await evaluate(`document.querySelector('[aria-label="Remove line 2"]').click()`)
  await click('Save draft')
  await waitFor('!!document.querySelector(".p-screen-P05")')
  await closeDialog()
  const savedId = await evaluate('new URLSearchParams(location.hash.split("?")[1]).get("orderId")')
  assert.match(savedId, /local-po-/)
  assert.equal(
    await evaluate('document.querySelectorAll(".p-restricted button:not(:disabled)").length'),
    0,
  )
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1700,
    deviceScaleFactor: 1,
    mobile: true,
  })
  await click('Edit draft')
  await waitFor('!!document.querySelector(".p-draft-form")')
  await setLabel('Notes', 'Edited workflow test')
  await click('Save draft')
  await waitFor('!!document.querySelector(".p-screen-P05")')
  await closeDialog()
  await call('Page.reload')
  await login('demo.dinuki')
  await waitFor(
    'document.querySelector(".p-screen-P05")?.textContent.includes("Edited workflow test")',
  )
  await click('View history')
  await waitFor('!!document.querySelector(".p-screen-P08")')
  assert.ok(
    await evaluate('document.querySelector(".p-record-list").textContent.includes("DEMO-")'),
  )
  await route('P07')
  await setLabel('Local review note', 'Fictional review saved')
  await click('Save review note')
  await closeDialog()
  await call('Page.reload')
  await login('demo.dinuki')
  await waitFor('document.querySelector("textarea")?.value==="Fictional review saved"')
  for (const screen of ['P06', 'P07', 'P08']) {
    await route(screen)
    await setInput('main input[type=search]', 'no-such-record')
    await waitFor('!!document.querySelector(".p01-empty")')
    await setInput('main input[type=search]', '')
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1360,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await route('P03')
  await setLabel('Report status', 'Draft')
  assert.match(
    await evaluate('document.querySelector(".p-report-preview").textContent'),
    /4 filtered records/,
  )
  await setLabel('Report status', '')
  await call('Browser.setDownloadBehavior', {
    behavior: 'allow',
    downloadPath: downloadsFolder.replaceAll('/', String.fromCharCode(92)),
    eventsEnabled: true,
  })
  await click('Export report CSV')
  await closeDialog()
  let downloads = []
  for (let i = 0; i < 60; i++) {
    downloads = await readdir(downloadsFolder)
    if (downloads.some((name) => name.endsWith('.csv'))) break
    await pause(100)
  }
  assert.ok(downloads.some((name) => name.endsWith('.csv')))
  assert.match(
    await readFile(downloadsFolder + '/' + downloads.find((name) => name.endsWith('.csv')), 'utf8'),
    /Order count/,
  )
  await evaluate('document.querySelector(".p01-profile").open=true')
  await click('Reset Demo Data')
  await waitFor('!!document.querySelector("dialog[open]")')
  await evaluate(
    '[...document.querySelectorAll("dialog button")].find(e=>e.textContent==="Reset Demo Data").click()',
  )
  await waitFor('!!document.querySelector(".p-screen-P01")')
  assert.deepEqual(
    await evaluate('[...document.querySelectorAll("[data-metric]")].map(e=>Number(e.textContent))'),
    [12, 5, 3],
  )
  assert.equal(await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'), null)
  await evaluate('document.querySelector(".p01-notifications").click()')
  await waitFor(
    'document.querySelector(".portal-notification-panel")?.textContent.includes("Read-only fictional inbox")',
  )
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  })
  await waitFor('!document.querySelector(".portal-notification-panel")')
  await evaluate('localStorage.setItem("aurevix.purchasing.demo.v1","invalid");location.reload()')
  await login('demo.dinuki')
  await waitFor('!!document.querySelector(".p-storage-warning")')
  assert.equal(await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'), 'invalid')
  await evaluate('localStorage.removeItem("aurevix.purchasing.demo.v1");location.reload()')
  await login('demo.dinuki')
  await waitFor('!!document.querySelector(".p01-order")')
  await evaluate('document.querySelector(".p01-logout").click()')
  await waitFor('!!document.querySelector("#username")')
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: { host: '127.0.0.1', port: 4175, strictPort: true },
    plugins: [
      {
        name: 'purchasing-workspace-fixture',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (!req.url?.startsWith('/__workspace-fixture')) return next()
            const html = await server.transformIndexHtml(
              req.url,
              '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body><div id="root"></div><script type="module" src="/src/modules/purchasing/tests/workspaceFixture.tsx"></script></body></html>',
            )
            res.setHeader('Content-Type', 'text/html')
            res.end(html)
          })
        },
      },
    ],
  })
  try {
    await vite.listen()
    for (const scenario of ['error', 'loading', 'empty', 'real']) {
      await call('Page.navigate', {
        url: 'http://127.0.0.1:4175/__workspace-fixture?scenario=' + scenario,
      })
      if (scenario === 'error') {
        await waitFor('!!document.querySelector(".p01-load-state[role=alert]")')
        await click('Retry')
        await waitFor('!!document.querySelector(".p01-order")')
      }
      if (scenario === 'loading') {
        await waitFor('!!document.querySelector(".p01-load-state[role=status]")')
        await waitFor('!!document.querySelector(".p01-order")')
      }
      if (scenario === 'real') {
        await waitFor('!!document.querySelector(".p01-load-state[role=alert]")')
        assert.match(
          await evaluate('document.body.textContent'),
          /No demo data is used in REAL mode/,
        )
        assert.equal(await evaluate('document.querySelectorAll(".p01-order").length'), 0)
      }
      if (scenario === 'empty') {
        await waitFor('!!document.querySelector(".p01-empty")')
        for (const screen of ['P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08']) {
          await route(screen)
          assert.ok(await evaluate('!!document.querySelector("main")'))
          assert.equal(await evaluate('!!document.querySelector("vite-error-overlay")'), false)
        }
      }
    }
  } finally {
    await vite.close()
  }
  assert.deepEqual(runtimeErrors, [])
  assert.equal(api.length, 0)
  console.log(
    'PASS: all eight screens; 6 viewport widths; 32 theme screenshots; empty filters; low-stock ? comparison ? create/edit draft ? details ? history; persisted drafts/notes; reset; notifications; corrupt storage; logout; CSV download; loading/error/retry/empty/REAL states; zero API requests.',
  )
} finally {
  ws.close()
}
