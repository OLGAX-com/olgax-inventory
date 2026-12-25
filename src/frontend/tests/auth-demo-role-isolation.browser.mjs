// Demo isolation/role smoke checks on a dedicated Chrome profile and demo preview on 4173.
// Credentials are read from the public fictional fixture module, never duplicated here.
import assert from 'node:assert/strict'
import { demoUsers, demoPassword } from '../src/services/mock/data/demoUsers.ts'

const targets = await (await fetch('http://127.0.0.1:9227/json')).json()
const ws = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true })
  ws.addEventListener('error', reject, { once: true })
})
let id = 0
const pending = new Map(),
  apiRequests = []
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  if (message.id) {
    const task = pending.get(message.id)
    pending.delete(message.id)
    message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result)
  } else if (message.method === 'Network.requestWillBeSent') {
    const url = new URL(message.params.request.url)
    if (url.pathname.startsWith('/api/')) apiRequests.push(url.pathname)
  }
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
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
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
const input = (selector, value) =>
  evaluate(
    `(() => { const field = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(value)}); field.dispatchEvent(new Event('input', { bubbles: true })) })()`,
  )
const signInAs = async (role) => {
  const fixture = demoUsers.find((user) => user.role === role)
  assert.ok(fixture, `Fixture exists for ${role}`)
  await waitFor('!!document.querySelector("#username")')
  await input('#username', fixture.username)
  await input('#password', demoPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
  return fixture
}
try {
  await call('Network.enable')
  await call('Runtime.enable')
  await call('Page.enable')
  await call('Page.navigate', { url: 'http://127.0.0.1:4173/?phase3-demo-admin=' + Date.now() })
  await signInAs('Admin')
  await waitFor('!!document.querySelector(".aurevix-admin")')
  await evaluate('location.hash="#/admin/settings"')
  await waitFor('!!document.querySelector(".av-settings-profile-fields")')
  assert.equal(
    await evaluate('document.querySelector(".av-settings-profile-fields input").value'),
    'Demo Administrator',
  )
  assert.match(
    await evaluate(
      'document.querySelector(".av-settings-eyebrow")?.textContent ?? document.querySelector(".av-access-demo-label").textContent',
    ),
    /DEMO|Fictional/i,
  )
  await evaluate(
    '[...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Logout").click()',
  )
  await waitFor('!!document.querySelector("#username")')

  const expected = new Map([
    ['PurchasingManager', '!!document.querySelector(".p01")'],
    ['WarehouseManager', '!!document.querySelector(".wm-shell")'],
    ['WarehouseStaff', '!!document.querySelector(".ws-shell")'],
  ])
  for (const [role, marker] of expected) {
    await call('Page.navigate', { url: `http://127.0.0.1:4173/?phase3-role=${role}-${Date.now()}` })
    const fixture = await signInAs(role)
    await waitFor(marker)
    assert.ok((await evaluate('document.body.innerText')).length > 0, `${role} portal rendered`)
    assert.equal(apiRequests.length, 0, 'Demo authentication never makes backend requests')
    const logout = await evaluate(
      '[...document.querySelectorAll("button")].some(button => /log.?out/i.test(button.textContent.trim()))',
    )
    assert.equal(logout, true, `${role} portal has its expected logout action (${fixture.role})`)
    await evaluate(
      '[...document.querySelectorAll("button")].find(button => /log.?out/i.test(button.textContent.trim())).click()',
    )
    await waitFor('!!document.querySelector("#username")')
  }
  assert.equal(apiRequests.length, 0)
  console.log(
    JSON.stringify({
      result: 'passed',
      demoAdminA04: true,
      purchasingManager: true,
      warehouseManager: true,
      warehouseStaff: true,
      backendApiRequests: apiRequests.length,
    }),
  )
} finally {
  ws.close()
}
