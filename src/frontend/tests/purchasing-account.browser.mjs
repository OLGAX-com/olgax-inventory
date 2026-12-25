// Requires a DEMO production preview on 4173 and headless Chrome debugging on 9227.
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { initialAccount } from '../src/modules/purchasing/account/model.ts'
import { ACCOUNT_STORAGE_PREFIX } from '../src/modules/purchasing/account/service.ts'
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
const folder = process.env.TEMP + '/aurevix-p10-settings-review/'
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
const section = async (target) => {
  if (!(await evaluate('!!document.querySelector(".p10-sections")'))) {
    await click('Settings')
    await waitFor('!!document.querySelector(".p10-sections")')
  }
  await click(target === 'profile' ? 'My Profile' : 'Security & Appearance')
  await waitFor(`!!document.querySelector('.p10-${target === 'profile' ? 'profile' : 'settings'}')`)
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
  await waitFor('!!document.querySelector("#username")')
  const existingAccount = {
    ...initialAccount('demo.dinuki', 'light'),
    displayName: 'Preserved Demo Buyer',
  }
  await evaluate(
    `localStorage.setItem(${JSON.stringify(ACCOUNT_STORAGE_PREFIX + 'demo-PurchasingManager')},${JSON.stringify(JSON.stringify({ version: 1, account: existingAccount }))})`,
  )
  await login('demo.dinuki')
  await waitFor('!!document.querySelector(".p01")')
  await click('Settings')
  await waitFor('!!document.querySelector(".p10-profile")')
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll(".p01-sidebar button")].some(e=>e.textContent.trim()==="Profile")',
    ),
    false,
  )
  assert.equal(
    await evaluate('document.querySelector(".p-screen-P10Settings h1").textContent'),
    'Settings',
  )
  await waitFor('!!document.querySelector("#p10-firstName")')
  assert.equal(
    await evaluate('document.querySelector("#p10-displayName").value'),
    'Preserved Demo Buyer',
  )
  await screenshot('profile-light.png')
  const photoPath = folder + 'fictional-photo.png'
  await writeFile(
    photoPath,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=',
      'base64',
    ),
  )
  const invalidPath = folder + 'invalid-photo.txt'
  await writeFile(invalidPath, 'not an image')
  const documentNode = await call('DOM.getDocument')
  const uploadNode = await call('DOM.querySelector', {
    nodeId: documentNode.root.nodeId,
    selector: 'input[type=file]',
  })
  await call('DOM.setFileInputFiles', { nodeId: uploadNode.nodeId, files: [invalidPath] })
  await waitFor('!!document.querySelector(".p10-error[role=alert]")')
  await call('DOM.setFileInputFiles', { nodeId: uploadNode.nodeId, files: [photoPath] })
  await waitFor('!!document.querySelector(".p10-photo img")')
  await click('Remove photo')
  assert.equal(await evaluate('!!document.querySelector(".p10-photo img")'), false)
  await call('DOM.setFileInputFiles', { nodeId: uploadNode.nodeId, files: [photoPath] })
  await waitFor('!!document.querySelector(".p10-photo img")')
  await evaluate('document.querySelector(".p10-account").requestSubmit()')
  await waitFor('document.querySelector("#p10-mobile").getAttribute("aria-invalid")==="true"')
  await setInput('#p10-mobile', '0770000000')
  await setInput('#p10-firstName', 'Nimali')
  await setInput('#p10-displayName', 'Nimali Perera')
  await evaluate('document.querySelector(".p10-account").requestSubmit()')
  await closeDialog()
  await section('security')
  assert.equal(await evaluate('document.querySelector("#p10-displayName").value'), 'Nimali Perera')
  assert.ok(await evaluate('!!document.querySelector(".p10-account-summary img")'))
  await screenshot('settings-light.png')
  await setInput('#p10-username', 'fictional.buyer')
  await setInput('#p10-email', 'buyer@example.com')
  await evaluate('document.querySelector("input[value=dark]").click()')
  await waitFor('document.querySelector(".p01").classList.contains("p01--dark")')
  await screenshot('settings-dark.png')
  await evaluate('document.querySelector(".p10-account").requestSubmit()')
  await closeDialog()
  await section('profile')
  await evaluate('history.back()')
  await waitFor('!!document.querySelector(".p10-settings")')
  await evaluate('history.forward()')
  await waitFor('!!document.querySelector(".p10-profile")')
  assert.equal(await evaluate('document.querySelector("#p10-email").value'), 'buyer@example.com')
  await screenshot('profile-dark.png')
  await section('security')
  await click('Update Password')
  await waitFor('!!document.querySelector(".p10-error[role=alert]")')
  await setInput('#p10-password-0', 'FictionalCurrent!')
  await setInput('#p10-password-1', 'PreviewOnly!123')
  await setInput('#p10-password-2', 'PreviewOnly!123')
  await click('Update Password')
  await waitFor('document.querySelector("dialog")?.textContent.includes("Password update preview")')
  assert.equal(await evaluate('document.querySelector("#p10-password-1").value'), '')
  await screenshot('password-preview.png')
  await closeDialog()
  assert.equal(await evaluate('JSON.stringify(localStorage).includes("PreviewOnly")'), false)
  await setInput('#p10-displayName', 'Unsaved internal switch')
  await click('My Profile')
  await waitFor('!!document.querySelector("dialog[open]")')
  await click('Keep editing')
  assert.equal(
    await evaluate('document.querySelector("#p10-displayName").value'),
    'Unsaved internal switch',
  )
  await click('My Profile')
  await waitFor('!!document.querySelector("dialog[open]")')
  await click('Discard edits')
  await waitFor('!!document.querySelector(".p10-profile")')
  assert.equal(await evaluate('document.querySelector("#p10-displayName").value'), 'Nimali Perera')
  await section('security')
  await evaluate('document.querySelector("input[value=light]").click()')
  await click('Cancel')
  await waitFor('!!document.querySelector(".p10-profile")')
  assert.ok(await evaluate('document.querySelector(".p01").classList.contains("p01--dark")'))
  await setInput('#p10-displayName', 'Unsaved')
  await click('My Profile')
  assert.equal(await evaluate('!!document.querySelector("dialog[open]")'), false)
  assert.equal(await evaluate('document.querySelector("#p10-displayName").value'), 'Unsaved')
  await evaluate('location.hash="#/purchasing/P01"')
  await waitFor('!!document.querySelector("dialog[open]")')
  await click('Keep editing')
  assert.ok(await evaluate('location.hash.includes("P10")'))
  await click('Cancel')
  await waitFor('!!document.querySelector(".p-screen-P01")')
  await section('security')
  assert.equal(await evaluate('document.querySelector("#p10-displayName").value'), 'Nimali Perera')
  await evaluate('location.reload()')
  await login('demo.dinuki')
  await waitFor('!!document.querySelector("#p10-displayName")')
  assert.equal(await evaluate('document.querySelector("#p10-displayName").value'), 'Nimali Perera')
  await click('Reset demo profile and settings')
  await waitFor('!!document.querySelector("dialog[open]")')
  await click('Reset demo account')
  await closeDialog()
  assert.equal(
    await evaluate('document.querySelector("#p10-displayName").value'),
    'Sakith Wijesinghe',
  )
  for (const screen of ['profile', 'security']) {
    await section(screen)
    for (const theme of ['light', 'dark']) {
      await evaluate(
        `(()=>{if(!document.querySelector('.p01').classList.contains('p01--${theme}'))document.querySelector('.p01-theme').click()})()`,
      )
      await pause(50)
      const icons = await evaluate(
        '[...document.querySelectorAll(".p10-sections img")].map(e=>({width:e.width,height:e.height,naturalWidth:e.naturalWidth,naturalHeight:e.naturalHeight}))',
      )
      assert.ok(
        icons.every(
          (e) =>
            e.width === 19 && e.height === 19 && e.naturalWidth === 19 && e.naturalHeight === 19,
        ),
      )
      await screenshot((screen === 'profile' ? 'profile' : 'settings') + '-' + theme + '.png')
    }
  }
  await evaluate(
    'window.p10SetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new Error("test quota")}',
  )
  await setInput('#p10-displayName', 'Memory only')
  await evaluate('document.querySelector(".p10-account").requestSubmit()')
  await closeDialog()
  await waitFor('!!document.querySelector(".p-storage-warning")')
  await evaluate('Storage.prototype.setItem=window.p10SetItem;delete window.p10SetItem')
  await click('Settings')
  await waitFor('!!document.querySelector(".p10-profile")')
  await evaluate('location.hash="#/purchasing/P10"')
  await waitFor('location.hash==="#/purchasing/P10Settings"')
  assert.ok(await evaluate('!!document.querySelector(".p10-profile")'))
  await route('P01')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  })
  assert.ok(await evaluate('document.documentElement.scrollWidth<=390'))
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll(".portal-sidebar button")].some(e=>e.textContent.includes("Profile"))',
    ),
    false,
  )
  await evaluate('document.querySelector(".portal-open-nav").click()')
  await evaluate(
    '[...document.querySelectorAll(".portal-sidebar button")].find(e=>e.textContent==="Logout").click()',
  )
  await waitFor('!!document.querySelector("#username")')
  assert.deepEqual(runtimeErrors, [])
  assert.deepEqual(api, [])
  console.log(
    'PASS P10: profile/settings consistency, validation, save, persistence, reset, password preview, Light/Dark, cancellation, unsaved guards, mobile preservation, logout; zero API requests. Screenshots: ' +
      folder,
  )
} finally {
  ws.close()
}
