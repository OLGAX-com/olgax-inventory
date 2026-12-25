// Live Real Mode A04/password validation. Requires a disposable local API, PostgreSQL,
// Real production preview on 4174, and isolated Chromium CDP on 9227.
import assert from 'node:assert/strict'

const username = process.env.AUREVIX_BROWSER_ADMIN_USERNAME
const originalPassword = process.env.AUREVIX_BROWSER_ADMIN_PASSWORD
const apiBase = process.env.AUREVIX_BROWSER_API_URL ?? 'http://127.0.0.1:5000'
assert.ok(
  username && originalPassword,
  'Disposable browser-test account must be supplied by the harness',
)

const targets = await (await fetch('http://127.0.0.1:9227/json')).json()
const target = targets.find((item) => item.type === 'page')
assert.ok(target, 'An isolated Chromium page is available')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true })
  ws.addEventListener('error', reject, { once: true })
})

let nextId = 0
const pending = new Map(),
  requests = [],
  responses = [],
  requestPaths = new Map()
let bearer = ''
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  if (message.id) {
    const task = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) task.reject(new Error(message.error.message))
    else task.resolve(message.result)
  } else if (message.method === 'Network.requestWillBeSent') {
    const request = message.params.request,
      url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) {
      requests.push({ method: request.method, path: url.pathname })
      requestPaths.set(message.params.requestId, { method: request.method, path: url.pathname })
      const headers = request.headers ?? {}
      bearer ||= headers.Authorization ?? headers.authorization ?? ''
    }
  } else if (message.method === 'Network.responseReceived') {
    const path = requestPaths.get(message.params.requestId)
    if (path) responses.push({ ...path, status: message.params.response.status })
  }
})
const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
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
const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
const waitFor = async (expression) => {
  for (let attempt = 0; attempt < 160; attempt++) {
    if (await evaluate(expression)) return
    await pause(50)
  }
  throw new Error(`Timed out waiting for browser state: ${expression}`)
}
const setInput = (selector, value) =>
  evaluate(`(() => {
  const element = document.querySelector(${JSON.stringify(selector)})
  if (!element) throw new Error('Input is missing')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, ${JSON.stringify(value)})
  element.dispatchEvent(new Event('input', { bubbles: true }))
})()`)
const setLabeledInput = (label, value) =>
  evaluate(`(() => {
  const label = [...document.querySelectorAll('label')].find(item => item.textContent.replace(/ \\*$/, '') === ${JSON.stringify(label)})
  if (!label) throw new Error('Field is missing')
  const input = document.getElementById(label.htmlFor)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
})()`)
const clickButton = (text) =>
  evaluate(`(() => {
  const button = [...(document.querySelector('dialog[open]') ?? document).querySelectorAll('button')].find(item => item.textContent.trim() === ${JSON.stringify(text)})
  if (!button) throw new Error('Button is missing')
  button.click()
})()`)
const waitApi = async (path, method, status, from = 0) => {
  for (let attempt = 0; attempt < 160; attempt++) {
    if (
      responses
        .slice(from)
        .some((item) => item.path === path && item.method === method && item.status === status)
    )
      return
    await pause(50)
  }
  throw new Error(`Expected API response did not arrive: ${method} ${path} ${status}`)
}
const route = (hash) => evaluate(`location.hash=${JSON.stringify(hash)}`)
const noFictionalCopy = async () =>
  assert.equal(
    await evaluate(
      '/fictional|demo administrator|demo@example\\.test|success · demo/i.test(document.body.innerText)',
    ),
    false,
  )

try {
  await call('Network.enable')
  await call('Runtime.enable')
  await call('Page.enable')
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await call('Page.navigate', { url: 'http://127.0.0.1:4174/#/admin/settings' })
  await waitFor('!!document.querySelector("#username") && !!document.querySelector("#password")')
  await setInput('#username', username)
  await setInput('#password', originalPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields")')
  await waitApi('/api/auth/login', 'POST', 200)
  await waitApi('/api/auth/me', 'GET', 200)
  await waitApi('/api/admin/access', 'GET', 204)
  await waitApi('/api/admin/account-settings', 'GET', 200)
  assert.ok(bearer.startsWith('Bearer '), 'Real API requests use an in-memory bearer token')
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-settings-profile-fields input")].map(input => input.value)',
    ),
    ['Live Browser Admin', `${username}@example.test`, '+94 77 100 2000'],
  )
  assert.equal(
    await evaluate('document.querySelectorAll(".av-settings-profile-fields input")[1].readOnly'),
    true,
  )
  assert.match(
    await evaluate(
      'document.querySelector(".av-settings-notification-help")?.textContent ?? document.querySelector(".av-settings-security").innerText',
    ),
    /not available for Real Mode yet/i,
  )
  await noFictionalCopy()

  // Real profile validation and explicitly simulated 409 response handling.
  await setLabeledInput('Phone (optional)', 'not a phone')
  await clickButton('Save Changes')
  await waitFor('!!document.querySelector(".av-access-errors")')
  assert.match(
    await evaluate('document.querySelector(".av-access-errors").innerText'),
    /phone number/i,
  )
  assert.match(
    await evaluate('document.querySelector(".av-access-errors").innerText'),
    /Review Account Settings/,
  )
  await setLabeledInput('Phone (optional)', '+94 77 555 0101')
  await evaluate(`(() => {
    window.__phase3Fetch = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      if (String(input).includes('/api/admin/account-settings/profile') && init?.method === 'PUT') {
        window.fetch = window.__phase3Fetch
        return new Response(JSON.stringify({ message: 'This profile changed in another request. Reload and try again.' }), { status: 409, headers: { 'Content-Type': 'application/json' } })
      }
      return window.__phase3Fetch(input, init)
    }
  })()`)
  await clickButton('Save Changes')
  await waitFor(
    'document.querySelector(".av-access-errors")?.innerText.includes("changed in another request")',
  )
  assert.doesNotMatch(
    await evaluate('document.querySelector(".av-access-errors").innerText'),
    /demo/i,
  )
  await setLabeledInput('Phone (optional)', '+94 77 100 2000')

  // Unsaved profile edits discard cleanly in real mode.
  await setLabeledInput('Full name', 'Unsaved Real Mode Draft')
  await waitFor('!!document.querySelector(".av-settings-dirty button")')
  await clickButton('Discard changes')
  assert.equal(
    await evaluate('document.querySelector(".av-settings-profile-fields input").value'),
    'Live Browser Admin',
  )

  // Outage display is simulated; Retry then reaches the live API successfully.
  await evaluate(`(() => {
    window.__phase3Fetch = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      if (String(input).endsWith('/api/admin/account-settings')) {
        window.fetch = window.__phase3Fetch
        return new Response(JSON.stringify({ message: 'temporary outage' }), { status: 503 })
      }
      return window.__phase3Fetch(input, init)
    }
  })()`)
  await route('#/admin/dashboard')
  await waitFor('!!document.querySelector(".av-admin-content")')
  await route('#/admin/settings')
  await waitFor('!!document.querySelector(".av-admin-load-state[role=alert]")')
  assert.match(
    await evaluate('document.querySelector(".av-admin-load-state[role=alert]").innerText'),
    /Account Settings unavailable/i,
  )
  await clickButton('Retry')
  await waitFor('!!document.querySelector(".av-settings-profile-fields")')
  assert.equal(
    await evaluate('document.querySelector(".av-settings-profile-fields input").value'),
    'Live Browser Admin',
  )

  // Persist a real profile update and verify it after a full reload/re-authentication.
  await setLabeledInput('Full name', 'Phase 3 Browser Admin')
  await setLabeledInput('Phone (optional)', '+94 77 555 0101')
  let responseStart = responses.length
  await clickButton('Save Changes')
  await waitFor('document.body.innerText.includes("Profile updated.")')
  await waitApi('/api/admin/account-settings/profile', 'PUT', 204, responseStart)
  assert.equal(await evaluate('!!document.querySelector(".av-settings-confirm")'), false)
  await noFictionalCopy()
  await call('Page.reload')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(await evaluate('!!document.querySelector(".aurevix-admin")'), false)
  await setInput('#username', username)
  await setInput('#password', originalPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields")')
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-settings-profile-fields input")].map(input => input.value)',
    ),
    ['Phase 3 Browser Admin', `${username}@example.test`, '+94 77 555 0101'],
  )
  assert.equal(
    await evaluate('document.querySelectorAll(".av-settings-profile-fields input")[1].readOnly'),
    true,
  )

  // Themes and responsive layouts remain usable in Real Mode.
  for (const width of [320, 390, 768, 1440]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await pause(50)
    assert.ok(
      await evaluate('document.documentElement.scrollWidth <= innerWidth'),
      `No horizontal overflow at ${width}px`,
    )
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  })
  for (const [choice, expected] of [
    ['Light', 'av-dashboard-layout--light'],
    ['Dark', 'av-dashboard-layout--dark'],
    ['System', 'av-dashboard-layout--dark'],
  ]) {
    await evaluate(
      `([...document.querySelectorAll('.av-settings-appearance button')].find(button => button.textContent.trim() === ${JSON.stringify(choice)})).click()`,
    )
    if (choice === 'System')
      await call('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: 'dark' }],
      })
    await waitFor(
      `document.querySelector('.aurevix-admin').classList.contains(${JSON.stringify(expected)})`,
    )
  }

  // The failed-current-password and confirmation paths are live UI/API behavior.
  await clickButton('Change password')
  await waitFor('!!document.querySelector("dialog[open]")')
  const setDialog = async (index, value) =>
    evaluate(`(() => {
    const input = document.querySelectorAll('dialog[open] input')[${index - 1}]
    if (!input) throw new Error('Dialog input is missing')
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await setDialog(1, 'wrong-current-password')
  await setDialog(2, 'Secure9!Replacement')
  await setDialog(3, 'Secure9!Replacement')
  const changesBeforeWrong = requests.filter(
    (item) => item.path === '/api/auth/change-password',
  ).length
  responseStart = responses.length
  await evaluate('document.querySelector("dialog[open] form").requestSubmit()')
  await waitFor(
    'document.querySelector("dialog[open] .av-access-errors")?.innerText.includes("current password is incorrect")',
  )
  await waitApi('/api/auth/change-password', 'POST', 400, responseStart)
  assert.equal(
    requests.filter((item) => item.path === '/api/auth/change-password').length,
    changesBeforeWrong + 1,
  )

  // Confirmation mismatch is client-side and never sends the password request.
  await setDialog(1, originalPassword)
  await setDialog(3, 'different-confirmation')
  const changesBeforeMismatch = requests.filter(
    (item) => item.path === '/api/auth/change-password',
  ).length
  await evaluate('document.querySelector("dialog[open] form").requestSubmit()')
  await waitFor(
    'document.querySelector("dialog[open] .av-access-errors")?.innerText.includes("passwords do not match")',
  )
  assert.equal(
    requests.filter((item) => item.path === '/api/auth/change-password').length,
    changesBeforeMismatch,
  )

  // Identity policy check is a live API call; this rejected value cannot change the account.
  const weakReply = await fetch(`${apiBase}/api/auth/change-password`, {
    method: 'POST',
    headers: { Authorization: bearer, 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword: originalPassword, newPassword: 'weak' }),
  })
  assert.equal(weakReply.status, 400)
  assert.match((await weakReply.json()).message, /password requirements/i)

  // A real overlapping write probe records Identity concurrency outcomes without exposing values.
  const race = await Promise.all(
    Array.from({ length: 16 }, (_, index) =>
      fetch(`${apiBase}/api/admin/account-settings/profile`, {
        method: 'PUT',
        headers: { Authorization: bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: `Concurrent Browser Edit ${index}`,
          phoneNumber: '+94 77 555 0101',
        }),
      }).then((reply) => reply.status),
    ),
  )
  assert.ok(
    race.every((status) => status === 204 || status === 409),
    'Concurrent writes return success or a handled concurrency conflict',
  )
  const concurrentConflictCount = race.filter((status) => status === 409).length

  // Password success revokes both server sessions; the UI clears memory without calling logout.
  await setDialog(1, originalPassword)
  const replacementPassword = `Za9!${crypto.randomUUID()}`
  await setDialog(2, replacementPassword)
  await setDialog(3, replacementPassword)
  const logoutCountBefore = requests.filter((item) => item.path === '/api/auth/logout').length
  const oldToken = bearer
  responseStart = responses.length
  await evaluate('document.querySelector("dialog[open] form").requestSubmit()')
  await waitFor(
    '!!document.querySelector("#username") && !document.querySelector(".aurevix-admin")',
  )
  await waitApi('/api/auth/change-password', 'POST', 204, responseStart)
  assert.equal(
    requests.filter((item) => item.path === '/api/auth/logout').length,
    logoutCountBefore,
  )
  const replay = await fetch(`${apiBase}/api/auth/me`, { headers: { Authorization: oldToken } })
  assert.equal(replay.status, 401)
  await route('#/admin/settings')
  assert.equal(
    await evaluate(
      '!!document.querySelector("#username") && !document.querySelector(".aurevix-admin")',
    ),
    true,
  )

  // Old password fails; new password obtains a new, server-verified Admin session.
  await setInput('#username', username)
  await setInput('#password', originalPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
  await waitFor('!!document.querySelector("[role=alert]")')
  assert.equal(await evaluate('!!document.querySelector(".aurevix-admin")'), false)
  await setInput('#password', replacementPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
  await waitFor('!!document.querySelector(".av-settings-profile-fields")')
  await noFictionalCopy()
  assert.ok(
    await evaluate(
      'Object.keys(localStorage).length === 0 && Object.keys(sessionStorage).length === 0',
    ),
    'Real session and bearer token are not browser-persisted',
  )
  responseStart = responses.length
  await clickButton('Logout')
  await waitFor(
    '!!document.querySelector("#username") && !document.querySelector(".aurevix-admin")',
  )
  await waitApi('/api/auth/logout', 'POST', 204, responseStart)

  console.log(
    JSON.stringify({
      result: 'passed',
      liveApi: true,
      livePostgreSQLBackedIdentity: true,
      profileReadSavePersistence: true,
      adminAccessAndIdentityVerified: true,
      simulatedApiFailureRetry: true,
      simulated409UiHandling: true,
      directConcurrentWrites: race.length,
      directConcurrentConflicts: concurrentConflictCount,
      passwordIncorrectAndConfirmation: true,
      identityPasswordPolicyApiRejection: true,
      passwordChangeSessionRevocationAndJwtReplay: true,
      redundantLogoutAfterChange: false,
      newPasswordLoginAndLogout: true,
    }),
  )
} finally {
  try {
    await call('Emulation.setEmulatedMedia', { features: [] })
  } catch {}
  ws.close()
}
