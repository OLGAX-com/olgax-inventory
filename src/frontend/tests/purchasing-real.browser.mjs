// REAL production bundle on port 4174; dedicated headless Chrome on 9227.
// API responses are intercepted synthetic fixtures; no backend is contacted.
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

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
const waitFor = async (expression) => {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(expression)) return
    await new Promise((r) => setTimeout(r, 50))
  }
  throw new Error(`Timed out: ${expression}`)
}
try {
  await call('Network.enable')
  await call('Page.enable')
  await call('Page.bringToFront')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1070,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await call('Page.navigate', { url: 'http://127.0.0.1:4174' })
  await waitFor("!!document.querySelector('#username')")
  await evaluate('document.fonts.ready.then(()=>true)')
  const folder = process.env.TEMP + '/aurevix-purchasing-final-review/'
  await mkdir(folder, { recursive: true })
  const screenshot = async (name) => {
    const r = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
    await writeFile(folder + name, Buffer.from(r.data, 'base64'))
  }

  assert.equal(await evaluate("document.querySelector('.aurevix-login-demo-info') === null"), true)
  await screenshot('login-real-light.png')
  let expired = false
  const role = process.env.AUREVIX_TEST_ROLE || 'PurchasingManager'
  ws.addEventListener('message', async (e) => {
    const r = JSON.parse(e.data)
    if (r.method !== 'Fetch.requestPaused') return
    const { requestId, request } = r.params
    const path = new URL(request.url).pathname
    const credentials = path.endsWith('/login') ? JSON.parse(request.postData) : null
    const offline = path.endsWith('/login') && credentials.password === 'offline-test-input'
    const rejected = path.endsWith('/login') && credentials.password === 'wrong'
    const adminAccess = path.endsWith('/admin/access')
    const status = offline
      ? 503
      : rejected || (path.endsWith('/me') && expired)
        ? 401
        : adminAccess
          ? role === 'Admin'
            ? 204
            : 403
          : path.endsWith('/logout')
            ? 204
            : 200
    const body = path.endsWith('/login')
      ? offline
        ? { message: 'Unable to complete login.' }
        : rejected
          ? { message: 'Invalid username or password.' }
          : {
              accessToken: 'test-only-token',
              expiresAtUtc: '2030-01-01T00:00:00Z',
              user: { id: 'fixture', username: 'fixture-user', roles: [role] },
            }
      : { id: 'fixture', username: 'fixture-user', roles: [role] }
    const responseHeaders =
      status === 204 ? [] : [{ name: 'Content-Type', value: 'application/json' }]
    await call('Fetch.fulfillRequest', {
      requestId,
      responseCode: status,
      responseHeaders,
      body: status === 204 ? '' : Buffer.from(JSON.stringify(body)).toString('base64'),
    })
  })
  await call('Fetch.enable', { patterns: [{ urlPattern: '*/api/*', requestStage: 'Request' }] })
  const fill = async (password) =>
    evaluate(
      `(()=>{const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;for(const [id,value] of ${JSON.stringify(
        [
          ['username', 'fixture-user'],
          ['password', password],
        ],
      )}){const e=document.getElementById(id);setter.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}))}document.querySelector('form').requestSubmit()})()`,
    )
  await fill('offline-test-input')
  await waitFor(
    "document.querySelector('[role=alert]')?.textContent.includes('Unable to complete login')",
  )
  assert.equal(await evaluate("!!document.querySelector('.aurevix-admin')"), false)
  await fill('wrong')
  await new Promise((r) => setTimeout(r, 150))
  assert.match(
    await evaluate("document.querySelector('[role=alert]').textContent"),
    /Invalid username/,
  )
  assert.equal(await evaluate("document.querySelector('.aurevix-login-demo-info') === null"), true)
  await fill('test-only-input')
  await new Promise((r) => setTimeout(r, 150))
  if (role === 'Admin') {
    assert.equal(await evaluate("!!document.querySelector('.aurevix-admin')"), true)
    assert.ok(api.filter((url) => url.endsWith('/admin/access')).length >= 1)
    await evaluate("document.querySelector('.av-admin-theme').click()")
    assert.equal(
      await evaluate(
        'document.querySelector(".aurevix-admin").classList.contains("av-dashboard-layout--dark")',
      ),
      true,
    )
    await evaluate("document.querySelector('.av-admin-theme').click()")
    assert.equal(
      await evaluate(
        'document.querySelector(".aurevix-admin").classList.contains("av-dashboard-layout--dark")',
      ),
      false,
    )
  } else {
    assert.equal(await evaluate("!!document.querySelector('.aurevix-profile-card')"), true)
    assert.equal(api.filter((url) => url.endsWith('/admin/access')).length, 0)
  }
  assert.equal(await evaluate("!!document.querySelector('.p01')"), false)
  if (role !== 'Admin') {
    assert.equal(await evaluate("!!document.querySelector('.aurevix-admin')"), false)
    await evaluate("location.hash='#/admin/settings'")
    await new Promise((r) => setTimeout(r, 100))
    assert.equal(await evaluate("!!document.querySelector('.aurevix-admin')"), false)
    await evaluate("history.replaceState(null,'',location.pathname+location.search)")
    await evaluate("document.querySelector('.aurevix-profile-card button').click()")
    await waitFor("!!document.querySelector('[role=status]')")
    assert.match(
      await evaluate("document.querySelector('[role=status]').textContent"),
      /Verified: fixture-user/,
    )
  }
  if (role === 'Admin') {
    await evaluate("location.hash='#/admin/settings'")
    await waitFor("!!document.querySelector('.av-admin-access--settings')")
  }
  await call('Page.reload')
  await waitFor("!!document.querySelector('#username')")
  assert.equal(await evaluate("!!document.querySelector('.aurevix-admin')"), false)
  await fill('test-only-input')
  await waitFor(
    role === 'Admin'
      ? "!!document.querySelector('.av-admin-access--settings')"
      : "!!document.querySelector('.aurevix-profile-card')",
  )
  await evaluate(
    role === 'Admin'
      ? "document.querySelector('.av-admin-account summary').click();document.querySelector('.av-admin-account-menu button:last-child').click()"
      : "document.querySelector('.aurevix-dashboard-header button').click()",
  )
  await waitFor("!!document.querySelector('#username')")
  assert.equal(api.filter((url) => url.endsWith('/logout')).length, 1)
  if (role === 'Admin') assert.equal(await evaluate('location.hash'), '')
  await evaluate("location.hash='#/admin/users'")
  await new Promise((r) => setTimeout(r, 100))
  assert.equal(await evaluate("!!document.querySelector('.aurevix-admin')"), false)
  await evaluate("history.replaceState(null,'',location.pathname+location.search)")
  await fill('test-only-input')
  await waitFor(
    role === 'Admin'
      ? "!!document.querySelector('.aurevix-admin')"
      : "!!document.querySelector('.aurevix-profile-card')",
  )
  expired = true
  await evaluate("window.dispatchEvent(new Event('focus'))")
  await waitFor("!!document.querySelector('#username')")
  assert.match(
    await evaluate("document.querySelector('[role=alert]').textContent"),
    /Session expired/,
  )
  assert.equal(api.filter((url) => url.endsWith('/login')).length, 5)
  assert.ok(api.filter((url) => url.endsWith('/me')).length >= (role === 'Admin' ? 4 : 5))
  assert.ok(api.filter((url) => url.endsWith('/admin/access')).length >= (role === 'Admin' ? 3 : 0))
  assert.equal(api.filter((url) => url.endsWith('/logout')).length, 1)
  console.log(
    `PASS: Real ${role} UI rejects invalid login, routes only authorized Admins, calls server logout, and clears a revoked session (intercepted synthetic responses; no backend).`,
  )
  await call('Fetch.disable')
} finally {
  await call('Fetch.disable').catch(() => {})
  ws.close()
}
