// Requires a DEMO production preview on 4173 and headless Chrome debugging on 9227.
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { demoPassword, demoUsers } from '../src/services/mock/data/demoUsers.ts'

const targets = await (await fetch('http://127.0.0.1:9227/json')).json()
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }))
let id = 0
const pending = new Map()
const api = []
ws.addEventListener('message', (e) => {
  const r = JSON.parse(e.data)
  if (r.id) {
    const p = pending.get(r.id)
    pending.delete(r.id)
    r.error ? p.reject(r.error) : p.resolve(r.result)
  } else if (
    r.method === 'Network.requestWillBeSent' &&
    new URL(r.params.request.url).pathname.startsWith('/api')
  )
    api.push(r.params.request.url)
})
const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id
    pending.set(n, { resolve, reject })
    ws.send(JSON.stringify({ id: n, method, params }))
  })
const evaluate = async (expression) => {
  const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails))
  return r.result.value
}
try {
  await call('Network.enable')
  await call('Page.enable')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1360,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await call('Page.navigate', { url: 'http://127.0.0.1:4173/?purchasing-regression=' + Date.now() })
  for (let i = 0; i < 50; i++) {
    if (await evaluate("!!document.querySelector('#username')")) break
    await new Promise((r) => setTimeout(r, 100))
  }
  await evaluate('document.fonts.ready.then(()=>true)')
  const folder = process.env.TEMP + '/aurevix-purchasing-review/'
  await mkdir(folder, { recursive: true })
  const screenshot = async (name) => {
    const r = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
    await writeFile(folder + name, Buffer.from(r.data, 'base64'))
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
  await login('himath.kaveesha')
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length===5')
  assert.equal(await evaluate('!!document.querySelector(".p01")'), false)
  await evaluate('document.querySelector(".portal-logout").click()')
  for (const [role, shell, logout] of [
    ['BranchManager', '.bm-shell', '.bm-logout'],
    ['BranchStaff', '.bs-shell', '.bs-logout'],
    ['WarehouseManager', '.wm-root', '.wm-logout'],
    ['WarehouseStaff', '.aurevix-profile-card', '.aurevix-dashboard-header button'],
    ['Supplier', '.sp-shell', '.sp-logout'],
  ]) {
    await login(demoUsers.find((user) => user.role === role).username)
    await waitFor('!!document.querySelector(' + JSON.stringify(shell) + ')')
    assert.equal(await evaluate('!!document.querySelector(".p01, .aurevix-admin")'), false)
    if (role === 'WarehouseManager') {
      assert.equal(await evaluate('document.querySelectorAll(".wm-navigation button").length'), 12)
      assert.equal(await evaluate('document.querySelector(".wm-root").dataset.theme'), 'light')
      await evaluate(
        '[...document.querySelectorAll(".wm-header-btn")].find(button=>button.title.includes("dark mode")).click()',
      )
      assert.equal(await evaluate('document.querySelector(".wm-root").dataset.theme'), 'dark')
      for (let page = 0; page < 12; page++) {
        await evaluate('document.querySelectorAll(".wm-navigation button")[' + page + '].click()')
        await waitFor(
          'document.querySelectorAll(".wm-navigation button")[' +
            page +
            '].classList.contains("wm-active")',
        )
        assert.ok(
          (await evaluate('document.querySelector(".wm-content").textContent.trim()')).length > 0,
        )
        assert.equal(
          await evaluate(
            '!!document.querySelector(".av-a11-workspace,.av-audit-events,.p-chat-workspace")',
          ),
          false,
        )
      }
      assert.equal(await evaluate('!!document.querySelector(".wm-chat-frame")'), true)
      await evaluate(
        '[...document.querySelectorAll(".wm-header-btn")].find(button=>button.title.includes("light mode")).click()',
      )
      assert.equal(await evaluate('document.querySelector(".wm-root").dataset.theme'), 'light')
      await evaluate('document.querySelector(".wm-logout").click()')
      await waitFor('!!document.querySelector(".wm-modal")')
      await evaluate('document.querySelector(".wm-modal-footer button").click()')
      assert.equal(await evaluate('!!document.querySelector(".wm-root")'), true)
    }
    await evaluate('document.querySelector(' + JSON.stringify(logout) + ').click()')
    if (role === 'WarehouseManager') {
      await waitFor('!!document.querySelector(".wm-modal")')
      await evaluate('document.querySelector(".wm-modal-footer button:last-child").click()')
    }
    await waitFor('!!document.querySelector("#username")')
  }
  await login('demo.dinuki')
  await waitFor('document.querySelectorAll(".p01-order").length===4')
  assert.deepEqual(
    await evaluate('[...document.querySelectorAll("[data-metric]")].map(e=>Number(e.textContent))'),
    [12, 5, 3],
  )
  await setInput('#desktop-search', 'no-such-order')
  await waitFor('!!document.querySelector(".p01-empty")')
  assert.deepEqual(
    await evaluate('[...document.querySelectorAll("[data-metric]")].map(e=>Number(e.textContent))'),
    [12, 5, 3],
  )
  await evaluate('document.querySelector(".p01-clear").click()')
  await setInput('#desktop-status', 'Partially Received', true)
  await waitFor('document.querySelectorAll(".p01-order").length===3')
  await setInput('#desktop-supplier', 'sup-01', true)
  await waitFor('document.querySelectorAll(".p01-order").length===1')
  await evaluate('document.querySelector(".p01-clear").click()')
  await setInput('#desktop-month', '2026-09', true)
  await waitFor('document.querySelector(".p01-pagination").textContent.includes("of 6")')
  await evaluate('document.querySelector(".p01-clear").click()')
  await evaluate('document.querySelectorAll(".p01-pagination button")[1].click()')
  assert.match(await evaluate('document.querySelector(".p01-pagination").textContent'), /5-8 of 14/)
  await evaluate('document.querySelector(".p01-pagination button").click()')
  await screenshot('p01-desktop-light.png')
  await evaluate('document.querySelector(".p01-theme").click()')
  await pause(150)
  await screenshot('p01-desktop-dark.png')
  for (const width of [1440, 1280, 1024, 900, 768, 390, 320]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: width < 901 ? 1700 : 1360,
      deviceScaleFactor: 1,
      mobile: width < 901,
    })
    assert.equal(
      await evaluate('document.documentElement.scrollWidth<=innerWidth'),
      true,
      'Overflow at ' + width,
    )
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 1700,
    deviceScaleFactor: 1,
    mobile: true,
  })
  await screenshot('p01-mobile-dark.png')
  await evaluate('document.querySelector(".p01-theme").click()')
  await pause(150)
  await screenshot('p01-mobile-light.png')
  await evaluate('document.querySelector(".p01-mobile-filters").open=true')
  await setInput('#mobile-search', 'PO-2401')
  await waitFor('document.querySelectorAll(".p01-order").length===1')
  await evaluate('document.querySelector(".p01-clear").click()')
  assert.deepEqual(
    await evaluate(
      '[...document.images].filter(e=>e.getBoundingClientRect().width>0&&(!e.complete||!e.naturalWidth)).map(e=>e.src)',
    ),
    [],
  )
  await evaluate(
    'document.querySelector(".portal-open-nav").click();[...document.querySelectorAll(".portal-sidebar button")].find(e=>e.textContent==="Logout").click()',
  )
  await waitFor('!!document.querySelector("#username")')
  const { createServer } = await import('vite')
  process.env.VITE_APP_MODE = 'demo'
  const vite = await createServer({
    server: { host: '127.0.0.1', port: 4175, strictPort: true },
    plugins: [
      {
        name: 'p01-fixture',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (!req.url?.startsWith('/__p01-fixture')) return next()
            const html = await server.transformIndexHtml(
              req.url,
              '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/modules/purchasing/tests/fixture.tsx"></script></body></html>',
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
    for (const scenario of ['error', 'empty', 'real']) {
      await call('Page.navigate', {
        url: 'http://127.0.0.1:4175/__p01-fixture?scenario=' + scenario,
      })
      if (scenario === 'error') {
        await waitFor('!!document.querySelector(".p01-load-state[role=alert]")')
        await evaluate('document.querySelector(".p01-load-state button").click()')
        await waitFor('document.querySelectorAll(".p01-order").length===4')
      } else if (scenario === 'empty') {
        await waitFor('!!document.querySelector(".p01-empty")')
        assert.deepEqual(
          await evaluate(
            '[...document.querySelectorAll("[data-metric]")].map(e=>Number(e.textContent))',
          ),
          [0, 0, 0],
        )
      } else {
        await waitFor('!!document.querySelector(".p01-load-state[role=alert]")')
        assert.match(
          await evaluate('document.querySelector(".p01-load-state").textContent'),
          /Purchasing API is not connected/,
        )
        assert.equal(await evaluate('document.querySelectorAll(".p01-order").length'), 0)
      }
    }
    assert.equal(api.length, 0)
    console.log(
      'PASS: other roles; Warehouse Manager 12 destinations, Light/Dark, module isolation and logout cancel/confirm; Purchasing login/logout, filters, pagination, global counts, Light/Dark, responsive widths, loaded assets, error/retry, empty dataset, zero API requests.',
    )
  } finally {
    await vite.close()
    ws.close()
  }
} finally {
  ws.close()
}
