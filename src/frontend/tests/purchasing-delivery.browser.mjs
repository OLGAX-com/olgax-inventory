// Requires a DEMO production preview on 4173 and headless Chrome debugging on 9227.
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { demoPassword } from '../src/services/mock/data/demoUsers.ts'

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
const folder = process.env.TEMP + '/aurevix-p11-review/'
await mkdir(folder, { recursive: true })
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
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await call('Page.navigate', { url: 'http://127.0.0.1:4173' })
  await evaluate('location.reload()')
  await login('demo.dinuki')
  await waitFor('!!document.querySelector(".p01-order")')
  await click('Delivery Tracking')
  await waitFor('document.querySelectorAll("[data-delivery-metric]").length===4')
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll("[data-delivery-metric]")].map(e=>Number(e.textContent))',
    ),
    [4, 1, 3, 1],
  )
  for (const theme of ['light', 'dark']) {
    await evaluate(
      `(()=>{if(!document.querySelector('.p01').classList.contains('p01--${theme}'))document.querySelector('.p01-theme').click()})()`,
    )
    await pause(60)
    await evaluate(`document.querySelector('[aria-label="View tracking DEL-202"]').click()`)
    await closeDialog()
    assert.equal(await evaluate('visualViewport.scale'), 1)
    await screenshot('p11-' + theme + '.png')
    const geometry = await evaluate(
      '[...document.querySelectorAll(".p11-desktop .p01-icon")].map(e=>({width:e.width,height:e.height,naturalWidth:e.naturalWidth,naturalHeight:e.naturalHeight}))',
    )
    assert.ok(geometry.length >= 8)
    assert.ok(
      geometry.every(
        (e) => e.width === e.naturalWidth && e.height === e.naturalHeight && e.width > 0,
      ),
    )
    for (const id of ['DEL-202', 'DEL-188', 'DEL-185', 'DEL-182']) {
      await evaluate(`document.querySelector('[aria-label="View tracking ${id}"]').click()`)
      await waitFor('!!document.querySelector("dialog[open]")')
      assert.ok(await evaluate(`document.querySelector('dialog').textContent.includes('${id}')`))
      assert.equal(
        await evaluate('getComputedStyle(document.querySelector(".p-dialog-icon")).display'),
        'none',
      )
      assert.equal(
        await evaluate(
          'Math.round(document.querySelector("dialog").getBoundingClientRect().width)',
        ),
        562,
      )
      if (id === 'DEL-188')
        assert.match(await evaluate('document.querySelector("dialog").textContent'), /2 damaged/)
      await screenshot(id + '-' + theme + '.png')
      await closeDialog()
    }
    for (const id of ['INV-718', 'INV-717']) {
      await evaluate(`document.querySelector('[aria-label="View invoice ${id}"]').click()`)
      await waitFor('!!document.querySelector("dialog[open]")')
      assert.equal(
        await evaluate(
          'Math.round(document.querySelector("dialog").getBoundingClientRect().width)',
        ),
        654,
      )
      assert.match(
        await evaluate('document.querySelector("dialog").textContent'),
        /Final payable totalNot established/,
      )
      await screenshot(id + '-' + theme + '.png')
      await closeDialog()
    }
  }
  assert.ok((await evaluate('document.documentElement.scrollWidth')) <= 1440)
  await setInput('.p01-header-search input', 'no-matching-delivery')
  await waitFor(
    'document.querySelector(".p11-deliveries").textContent.includes("No deliveries match")',
  )
  assert.equal(await evaluate('document.querySelectorAll(".p11-deliveries tbody tr").length'), 0)
  await setInput('.p01-header-search input', 'DEL-188')
  assert.equal(await evaluate('document.querySelectorAll(".p11-deliveries tbody tr").length'), 1)
  await setInput('.p01-header-search input', '')
  await route('P05', '?orderId=demo-po-2398')
  await click('View delivery tracking')
  await waitFor('!!document.querySelector(".p-screen-P11")')
  assert.match(await evaluate('document.querySelector(".p11-selected").textContent'), /DEL-188/)
  await click('View purchase order PO-2398')
  await waitFor('!!document.querySelector(".p-screen-P05")')
  await click('Review delivery invoice')
  await waitFor('!!document.querySelector(".p-screen-P11")')
  assert.match(await evaluate('document.querySelector(".p11-selected").textContent'), /DEL-188/)
  await route('P11', '?deliveryId=UNKNOWN')
  await waitFor('document.body.textContent.includes("No tracking record exists")')
  await route('P11')
  await evaluate(`document.querySelector('[aria-label="View tracking DEL-202"]').click()`)
  await waitFor('!!document.querySelector("dialog[open]")')
  await call('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  })
  await waitFor('!document.querySelector("dialog[open]")')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  })
  await route('P01')
  assert.ok(await evaluate('document.documentElement.scrollWidth<=390'))
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll(".portal-sidebar button")].some(e=>e.textContent.includes("Tracking"))',
    ),
    true,
  )
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await evaluate('document.querySelector(".p01-logout").click()')
  await waitFor('!!document.querySelector("#username")')
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: { host: '127.0.0.1', port: 4175, strictPort: true },
    plugins: [
      {
        name: 'p11-fixture',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (!req.url?.startsWith('/__delivery-fixture')) return next()
            const html = await server.transformIndexHtml(
              req.url,
              '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/src/modules/purchasing/tests/deliveryFixture.tsx"></script></body></html>',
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
    for (const scenario of ['loading', 'error', 'empty', 'real']) {
      await call('Page.navigate', {
        url: 'http://127.0.0.1:4175/__delivery-fixture?scenario=' + scenario,
      })
      if (scenario === 'loading') {
        await waitFor('document.body.textContent.includes("Loading delivery records")')
        await waitFor('!!document.querySelector("[data-delivery-metric]")')
      }
      if (scenario === 'error') {
        await waitFor('document.body.textContent.includes("Could not load demo delivery")')
        await screenshot('p11-error.png')
        await click('Retry delivery tracking')
        await waitFor('!!document.querySelector("[data-delivery-metric]")')
      }
      if (scenario === 'empty') {
        await waitFor('document.body.textContent.includes("No delivery records available")')
        await screenshot('p11-empty.png')
        assert.deepEqual(
          await evaluate(
            '[...document.querySelectorAll("[data-delivery-metric]")].map(e=>Number(e.textContent))',
          ),
          [0, 0, 0, 0],
        )
      }
      if (scenario === 'real') {
        await waitFor('document.body.textContent.includes("No mock fallback")')
        assert.equal(
          await evaluate('document.querySelectorAll("[data-delivery-metric]").length'),
          0,
        )
      }
    }
  } finally {
    await vite.close()
  }
  assert.deepEqual(api, [])
  assert.deepEqual(runtimeErrors, [])
  console.log(
    'PASS P11: desktop Light/Dark screenshots; every tracking/invoice dialog; exact asset geometry; metrics; search/empty; PO links; missing record; Escape; mobile navigation preserved; logout; loading/error/retry; REAL unavailable; zero API requests. ' +
      folder,
  )
} finally {
  ws.close()
}
