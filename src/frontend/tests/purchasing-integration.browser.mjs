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
const folder = process.env.TEMP + '/aurevix-purchasing-integration-review/'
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

const setMessage = (value) =>
  evaluate(
    `(()=>{const e=document.querySelector('.p-chat-composer textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  )
const storageSnapshot = () =>
  evaluate(
    `Object.fromEntries(Object.entries(localStorage).filter(([key])=>key.startsWith('aurevix.purchasing.')))`,
  )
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
  await evaluate(
    "Object.keys(localStorage).filter(k=>k.startsWith('aurevix.purchasing.')).forEach(k=>localStorage.removeItem(k));location.reload()",
  )
  await login('demo.dinuki')
  await waitFor('!!document.querySelector(".p01-order")')
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".p01-sidebar nav button")].map(e=>e.textContent.trim())',
    ),
    [
      'Orders',
      'Low Stock',
      'Reports',
      'Create PO',
      'Suppliers',
      'Proposals',
      'History',
      'Chat',
      'Settings',
      'Delivery Tracking',
    ],
  )
  await click('Low Stock')
  await waitFor('!!document.querySelector(".p-screen-P02")')
  await click('Compare suppliers')
  await waitFor('!!document.querySelector(".p-screen-P06")')
  await click('Select offer')
  await click('Add selected offer to draft')
  await waitFor('!!document.querySelector(".p-draft-form")')
  await setInput('[aria-label="Quantity line 1"]', '3')
  await click('Save draft')
  await waitFor('!!document.querySelector(".p-screen-P05")')
  await closeDialog()
  const draftKey = 'aurevix.purchasing.demo.v1',
    accountKey = 'aurevix.purchasing.account.demo.v1.demo-PurchasingManager'
  const draft = await evaluate(`localStorage.getItem('${draftKey}')`)
  assert.ok(draft)
  await click('Chat')
  await waitFor('!!document.querySelector(".p-chat-composer")')
  await setMessage('Fictional combined Purchasing message')
  await evaluate('document.querySelector(".p-chat-composer").requestSubmit()')
  await waitFor(
    'document.querySelector(".p-chat-messages").textContent.includes("Fictional combined")',
  )
  await click('Settings')
  await waitFor('!!document.querySelector(".p10-profile")')
  await setInput('#p10-mobile', '0770000000')
  await setInput('#p10-displayName', 'Integrated Demo Buyer')
  await evaluate('document.querySelector(".p10-account").requestSubmit()')
  await closeDialog()
  await click('Security & Appearance')
  await waitFor('!!document.querySelector(".p10-settings")')
  await evaluate('document.querySelector("input[value=dark]").click()')
  await evaluate('document.querySelector(".p10-account").requestSubmit()')
  await closeDialog()
  await click('Delivery Tracking')
  await waitFor('document.querySelectorAll("[data-delivery-metric]").length===4')
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll("[data-delivery-metric]")].map(e=>Number(e.textContent))',
    ),
    [4, 1, 3, 1],
  )
  await screenshot('integrated-p11-dark.png')
  await evaluate(`document.querySelector('[aria-label="View tracking DEL-188"]').click()`)
  await closeDialog()
  await click('View purchase order PO-2398')
  await waitFor('!!document.querySelector(".p-screen-P05")')
  await click('Review delivery invoice')
  await waitFor('!!document.querySelector(".p-screen-P11")')
  await click('Chat')
  await waitFor(
    'document.querySelector(".p-chat-messages")?.textContent.includes("Fictional combined")',
  )
  assert.ok(await evaluate('document.querySelector(".p01").classList.contains("p01--dark")'))
  await screenshot('integrated-p09-dark.png')
  await click('Settings')
  await waitFor('!!document.querySelector("#p10-displayName")')
  assert.equal(
    await evaluate('document.querySelector("#p10-displayName").value'),
    'Integrated Demo Buyer',
  )
  await screenshot('integrated-p10-dark.png')
  const saved = await storageSnapshot()
  const chatKey = Object.keys(saved).find((key) =>
    key.startsWith('aurevix.purchasing.private-chat.v1:'),
  )
  assert.ok(chatKey)
  assert.equal(saved[draftKey], draft)
  await call('Page.reload')
  await login('demo.dinuki')
  await waitFor('!!document.querySelector("#p10-displayName")')
  assert.equal(
    await evaluate('document.querySelector("#p10-displayName").value'),
    'Integrated Demo Buyer',
  )
  assert.ok(await evaluate('document.querySelector(".p01").classList.contains("p01--dark")'))
  await click('Reset demo profile and settings')
  await click('Reset demo account')
  await closeDialog()
  let current = await storageSnapshot()
  assert.equal(current[draftKey], saved[draftKey])
  assert.equal(current[chatKey], saved[chatKey])
  assert.equal(current[accountKey], undefined)
  await setInput('#p10-mobile', '0770000000')
  await setInput('#p10-displayName', 'Retained Demo Buyer')
  await evaluate('document.querySelector(".p10-account").requestSubmit()')
  await closeDialog()
  const account = (await storageSnapshot())[accountKey]
  await click('Chat')
  await waitFor('!!document.querySelector(".p-chat-composer")')
  await click('Reset Chat Demo')
  await click('Reset chat messages')
  await waitFor('document.querySelectorAll(".p-chat-contacts>li").length===4')
  current = await storageSnapshot()
  assert.equal(current[draftKey], draft)
  assert.equal(current[accountKey], account)
  await setMessage('Fictional message after chat reset')
  await evaluate('document.querySelector(".p-chat-composer").requestSubmit()')
  await waitFor(
    'document.querySelector(".p-chat-messages").textContent.includes("after chat reset")',
  )
  const chat = (await storageSnapshot())[chatKey]
  await evaluate('document.querySelector(".p01-profile").open=true')
  await click('Reset Demo Data')
  await waitFor('!!document.querySelector("dialog[open]")')
  await evaluate(
    '[...document.querySelectorAll("dialog button")].find(e=>e.textContent==="Reset Demo Data").click()',
  )
  await waitFor('!!document.querySelector(".p-screen-P01")')
  current = await storageSnapshot()
  assert.equal(current[draftKey], undefined)
  assert.equal(current[accountKey], account)
  assert.equal(current[chatKey], chat)
  await click('Settings')
  await waitFor('!!document.querySelector(".p10-profile")')
  await evaluate('document.querySelector(".p01-theme").click()')
  await screenshot('integrated-p10-light.png')
  await click('Delivery Tracking')
  await waitFor('!!document.querySelector("[data-delivery-metric]")')
  await screenshot('integrated-p11-light.png')
  await click('Chat')
  await waitFor('!!document.querySelector(".p-chat-composer")')
  await screenshot('integrated-p09-light.png')
  await evaluate('document.querySelector(".p01-logout").click()')
  await waitFor('!!document.querySelector("#username")')
  assert.deepEqual(api, [])
  assert.deepEqual(runtimeErrors, [])
  console.log(
    'PASS integrated P01-P11: low stock/comparison/draft/details, chat send, unified Settings, delivery/PO links; both themes; reload; independent draft/account/chat resets; logout; zero API requests.',
  )
} finally {
  ws.close()
}
