// Node 24 + isolated Chrome CDP on 9227; DEMO production preview on 4173.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { adminAccessAssets } from '../src/modules/admin/assets/accessAssets.ts'
import { demoPassword } from '../src/services/mock/data/demoUsers.ts'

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
    `(() => { const scope = document.querySelector('dialog[open]') || document; const element = [...scope.querySelectorAll('button')].find(button => button.textContent.trim() === ${JSON.stringify(text)}); if (!element) throw new Error('Button not found: ' + ${JSON.stringify(text)}); element.click() })()`,
  )
const setInput = (selector, value, select = false) =>
  evaluate(
    `(() => { const element = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(${select ? 'HTMLSelectElement' : 'HTMLInputElement'}.prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event('${select ? 'change' : 'input'}', { bubbles: true })) })()`,
  )
// Selects belong to separate labels; use a small indexed helper for those groups.
const selectAt = (scope, index, value) =>
  evaluate(
    `(() => { const element = document.querySelectorAll(${JSON.stringify(scope + ' select')})[${index}]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event('change', { bubbles: true })) })()`,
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
const login = async (username = 'himath.kaveesha') => {
  await waitFor('!!document.querySelector("#username")')
  await setInput('#username', username)
  await setInput('#password', demoPassword)
  await evaluate('document.querySelector("form").requestSubmit()')
}
const page = async (name) => {
  await evaluate(`location.hash = '#/admin/${name}'`)
  await waitFor(
    `!!document.querySelector('.av-admin-access--${name}') && !!document.querySelector('.av-access-title-row')`,
  )
}
const screenshot = async (name) => {
  const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  await writeFile(join(folder, name), Buffer.from(shot.data, 'base64'))
}
const submit = async () => {
  await evaluate('document.querySelector("dialog[open] form").requestSubmit()')
  await pause(50)
}
const kpis = () =>
  evaluate(
    '[...document.querySelectorAll(".av-access-kpis [data-admin-kpi]")].map(element => element.textContent)',
  )
const folder = join(tmpdir(), 'aurevix-admin-users-roles-review')
const expectedAssets = new Set(
  Object.values(adminAccessAssets).flatMap((pair) => Object.values(pair).map((asset) => asset.src)),
)

try {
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
  await evaluate(
    'localStorage.setItem("admin-access-regression", "preserve"); localStorage.setItem("aurevix.purchasing.demo.v1", "preserve-purchasing")',
  )
  await evaluate('document.querySelectorAll(".av-admin-nav button")[2].click()')
  await waitFor('!!document.querySelector(".av-access-user-table")')
  assert.equal(await evaluate('document.querySelector("h1").textContent'), 'User Accounts')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Users & Roles',
  )
  assert.deepEqual(await kpis(), ['18', '4', '2'])
  assert.equal(
    await evaluate('document.querySelectorAll(".av-access-user-menu-trigger").length'),
    4,
  )
  await click('.av-access-switch')
  await waitFor('!!document.querySelector(".av-access-role-catalog")')
  assert.equal(
    await evaluate('document.querySelector(".av-admin-nav [aria-current]").textContent.trim()'),
    'Users & Roles',
  )
  assert.match(
    await evaluate('document.querySelector(".av-access-selected-role").textContent'),
    /Branch Staff/,
  )
  assert.equal(
    await evaluate('document.querySelector("#admin-role-catalog-title").textContent'),
    'Select a role',
  )
  const demoRoleNames = [
    'Administrator',
    'Branch Manager',
    'Purchasing Officer',
    'Warehouse Staff',
    'Supplier User',
    'Branch Staff',
  ]
  assert.deepEqual(
    await evaluate(
      '[...document.querySelectorAll(".av-access-role-list > button strong")].map(item => item.textContent)',
    ),
    demoRoleNames,
  )
  for (const name of demoRoleNames) {
    await evaluate(
      `(() => { const option = [...document.querySelectorAll('.av-access-role-list > button')].find(button => button.querySelector('strong')?.textContent === ${JSON.stringify(name)}); if (!option) throw new Error('Role option missing: ' + ${JSON.stringify(name)}); option.click() })()`,
    )
    assert.equal(
      await evaluate('document.querySelector(".av-access-selected-role strong").textContent'),
      name,
    )
    assert.equal(
      await evaluate(
        '[...document.querySelectorAll(".av-access-role-list > button")].find(button => button.querySelector("strong")?.textContent === ' +
          JSON.stringify(name) +
          ').getAttribute("aria-pressed")',
      ),
      'true',
    )
  }
  await evaluate(
    `(() => [...document.querySelectorAll('.av-access-role-list > button')].find(button => button.querySelector('strong')?.textContent === 'Branch Staff').click())()`,
  )
  await button('Edit Permissions')
  await waitFor('!!document.querySelector("dialog[open]")')
  assert.match(
    await evaluate('document.querySelector("dialog[open] header p").textContent'),
    /Branch Staff/,
  )
  await key('Escape', 'Escape', 27)
  await evaluate('document.querySelector(".av-dashboard-skip").focus()')
  await key('Enter', 'Enter', 13)
  assert.equal(await evaluate('location.hash'), '#/admin/roles')
  assert.equal(await evaluate('document.activeElement.id'), 'admin-dashboard-content')
  await click('.av-access-switch')
  await waitFor('!!document.querySelector(".av-access-user-table")')
  await evaluate('history.back()')
  await waitFor('!!document.querySelector(".av-access-role-catalog")')
  await evaluate('history.forward()')
  await waitFor('!!document.querySelector(".av-access-user-table")')

  await setInput('.av-access-directory-search input', 'KASUN')
  assert.equal(
    await evaluate('document.querySelectorAll(".av-access-user-menu-trigger").length'),
    1,
  )
  await button('Clear filters')
  await selectAt('.av-access-directory-filters', 0, 'branch-staff')
  await selectAt('.av-access-directory-filters', 1, 'branch-01')
  await selectAt('.av-access-directory-filters', 2, 'Active')
  assert.equal(
    await evaluate('document.querySelectorAll(".av-access-user-menu-trigger").length'),
    3,
  )
  assert.deepEqual(await kpis(), ['18', '4', '2'])
  await setInput('.av-access-directory-search input', 'no matching account')
  assert.match(
    await evaluate('document.querySelector(".av-access-user-table tbody").textContent'),
    /No accounts match/,
  )
  await button('Clear filters')
  for (let count = 0; count < 4; count++) await click('[aria-label="Next user page"]')
  assert.match(
    await evaluate('document.querySelector(".av-access-directory-footer nav").textContent'),
    /Page 5 of 5/,
  )
  assert.equal(
    await evaluate(
      'document.querySelector(".av-access-directory-footer nav button:last-child").disabled',
    ),
    true,
  )
  assert.equal(
    await evaluate('document.querySelectorAll(".av-access-user-menu-trigger").length'),
    1,
  )
  await setInput('.av-access-directory-search input', ' ')
  await button('Clear filters')

  await mkdir(folder, { recursive: true })
  const seenAssets = new Set()
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await click('.av-admin-theme')
    for (const screen of ['users', 'roles']) {
      await page(screen)
      for (const width of [320, 390, 600, 768, 900, 901, 1024, 1280, 1440]) {
        await call('Emulation.setDeviceMetricsOverride', {
          width,
          height: width <= 900 ? 900 : 1070,
          deviceScaleFactor: 1,
          mobile: width <= 900,
        })
        await pause(75)
        assert.ok(
          await evaluate('document.documentElement.scrollWidth <= innerWidth'),
          `${screen}/${theme} overflow at ${width}`,
        )
        assert.equal(
          await evaluate(
            'document.querySelector(".av-admin-nav [aria-current]").textContent.trim()',
          ),
          'Users & Roles',
        )
        assert.equal(
          await evaluate('getComputedStyle(document.querySelector(".aurevix-admin")).colorScheme'),
          theme,
        )
        await waitFor(
          '[...document.querySelectorAll(".aurevix-admin img")].every(image => image.complete && image.naturalWidth > 0)',
        )
        const images = await evaluate(
          `([...document.querySelectorAll('.aurevix-admin img')].filter(image => image.getBoundingClientRect().width > 0).map(image => ({ src: image.getAttribute('src'), width: image.offsetWidth, height: image.offsetHeight, expectedWidth: Number(image.getAttribute('width')), expectedHeight: Number(image.getAttribute('height')), ratio: image.getBoundingClientRect().width / image.getBoundingClientRect().height })))`,
        )
        for (const asset of images)
          if (expectedAssets.has(asset.src)) {
            assert.equal(asset.width, asset.expectedWidth, asset.src)
            assert.equal(asset.height, asset.expectedHeight, asset.src)
            assert.ok(
              Math.abs(asset.ratio - asset.expectedWidth / asset.expectedHeight) < 0.01,
              asset.src,
            )
            seenAssets.add(asset.src)
          }
        await screenshot(`${screen}-${theme}-${width}.png`)
      }
    }
    await page('users')
    await button('Invite User')
    await waitFor('!!document.querySelector("dialog[open]")')
    await screenshot(`invite-${theme}.png`)
    await key('Escape', 'Escape', 27)
    await page('roles')
    await button('New role')
    await waitFor('!!document.querySelector("dialog[open]")')
    await screenshot(`new-role-${theme}.png`)
    await key('Escape', 'Escape', 27)
    await button('Edit Permissions')
    await waitFor('!!document.querySelector("dialog[open]")')
    await screenshot(`edit-permissions-${theme}.png`)
    await key('Escape', 'Escape', 27)
  }
  assert.deepEqual([...seenAssets].sort(), [...expectedAssets].sort())

  await page('users')
  await button('Invite User')
  await waitFor('!!document.querySelector("dialog[open]")')
  assert.equal(await evaluate('document.activeElement.labels[0].textContent.trim()'), 'Full Name *')
  await submit()
  await waitFor('!!document.querySelector(".av-access-errors")')
  assert.equal(await evaluate('document.activeElement.className'), 'av-access-errors')
  await setInput('.av-access-account-dialog input[type=text]', 'Demo Invite')
  await setInput('.av-access-account-dialog input[type=email]', 'invite.test@organization.example')
  await selectAt('.av-access-account-dialog', 0, 'branch-staff')
  await selectAt('.av-access-account-dialog', 1, 'branch-01')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.deepEqual(await kpis(), ['19', '4', '3'])
  assert.match(
    await evaluate('document.querySelector(".av-access-user-table tbody").textContent'),
    /Demo Invite[\s\S]*Pending/,
  )
  assert.match(
    await evaluate('document.querySelector(".av-access-feedback").textContent'),
    /No email was sent/,
  )
  await button('Invite User')
  await setInput('.av-access-account-dialog input[type=text]', 'Duplicate')
  await setInput('.av-access-account-dialog input[type=email]', 'INVITE.TEST@ORGANIZATION.EXAMPLE')
  await selectAt('.av-access-account-dialog', 0, 'branch-staff')
  await selectAt('.av-access-account-dialog', 1, 'branch-01')
  await submit()
  await waitFor('!!document.querySelector(".av-access-errors")')
  await key('Escape', 'Escape', 27)
  assert.deepEqual(await kpis(), ['19', '4', '3'])
  await click('.av-access-user-menu-trigger')
  await button('View Invitation')
  await waitFor('!!document.querySelector(".av-access-details-dialog")')
  assert.match(
    await evaluate('document.querySelector("dialog[open] dl").textContent'),
    /invite.test@organization.example/,
  )
  await button('Close')
  await click('.av-access-user-menu-trigger')
  await button('Resend Invitation')
  assert.match(
    await evaluate('document.querySelector(".av-access-feedback").textContent'),
    /no invitation email was sent/,
  )
  await click('.av-access-user-menu-trigger')
  await button('Edit Invite Details')
  await setInput('.av-access-account-dialog input[type=text]', 'Demo Invite Updated')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.match(
    await evaluate('document.querySelector(".av-access-user-table tbody").textContent'),
    /Demo Invite Updated/,
  )
  await button('Clear filters')
  await click('.av-access-user-menu-trigger')
  await button('Change Assigned Role')
  await selectAt('.av-access-account-dialog', 0, 'branch-staff')
  await selectAt('.av-access-account-dialog', 1, 'branch-02')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.match(
    await evaluate('document.querySelector(".av-access-user-table tbody").textContent'),
    /Branch Staff[\s\S]*Branch 02/,
  )
  await click('.av-access-user-menu-trigger')
  await button('Deactivate Account')
  await button('Cancel')
  await click('.av-access-user-menu-trigger')
  await button('Deactivate Account')
  await button('Deactivate demo account')
  await waitFor('!document.querySelector("dialog[open]")')
  assert.match(
    await evaluate('document.querySelector(".av-access-user-table tbody").textContent'),
    /Inactive/,
  )

  await click('.av-access-switch')
  await waitFor('!!document.querySelector(".av-access-role-catalog")')
  await setInput('.av-access-role-search input', 'warehouse')
  assert.equal(await evaluate('document.querySelectorAll(".av-access-role-list button").length'), 1)
  await click('.av-access-role-list button')
  assert.match(
    await evaluate('document.querySelector(".av-access-selected-role").textContent'),
    /Warehouse Staff/,
  )
  await setInput('.av-access-role-search input', 'no role')
  assert.match(
    await evaluate('document.querySelector(".av-access-role-list").textContent'),
    /No roles match/,
  )
  await setInput('.av-access-role-search input', '')
  await evaluate(
    '[...document.querySelectorAll(".av-access-role-list button")].find(button => button.textContent.includes("Branch Staff")).click()',
  )
  await button('Edit Permissions')
  await selectAt('.av-access-permission-fields', 0, 'View Only')
  await button('Back')
  await button('Edit Permissions')
  assert.equal(
    await evaluate('document.querySelector(".av-access-permission-fields select").value'),
    'No Access',
  )
  await selectAt('.av-access-permission-fields', 1, 'No Access')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.equal(
    await evaluate('document.querySelectorAll(".av-access-permission-list dd")[1].textContent'),
    'No Access',
  )
  await button('New role')
  await setInput('.av-access-role-fields input', 'Branch Staff')
  await selectAt('.av-access-role-fields', 0, 'Warehouse Level')
  await submit()
  assert.match(
    await evaluate('document.querySelector(".av-access-errors").textContent'),
    /already exists/,
  )
  await setInput('.av-access-role-fields input', 'Stock Auditor')
  await submit()
  await waitFor('!!document.querySelector(".av-access-permission-fields")')
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll(".av-access-permission-fields select")].every(select => select.value === "")',
    ),
    true,
  )
  await button('Back')
  assert.equal(
    await evaluate('document.querySelector(".av-access-role-fields input").value'),
    'Stock Auditor',
  )
  await submit()
  await selectAt('.av-access-permission-fields', 0, 'View Only')
  await submit()
  await waitFor('!document.querySelector("dialog[open]")')
  assert.equal(await evaluate('document.querySelectorAll(".av-access-role-list button").length'), 7)
  assert.match(
    await evaluate('document.querySelector(".av-access-selected-role").textContent'),
    /Stock Auditor/,
  )
  assert.match(
    await evaluate('document.querySelector(".av-access-permission-list").textContent'),
    /Purchase Orders[\s\S]*Warehouse Transfers/,
  )
  await click('.av-access-switch')
  await waitFor('!!document.querySelector(".av-access-user-table")')
  assert.equal(
    await evaluate(
      '[...document.querySelectorAll(".av-access-directory-filters select option")].some(option => option.textContent === "Stock Auditor")',
    ),
    true,
  )
  await evaluate('document.querySelectorAll(".av-admin-nav button")[0].click()')
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  await evaluate(
    '[...document.querySelectorAll(".av-admin-quick-action-grid button")].find(button => button.textContent.includes("Manage users")).click()',
  )
  await waitFor('!!document.querySelector(".av-access-user-table")')
  assert.deepEqual(await kpis(), ['19', '4', '3'])
  await click('.av-access-switch')
  await waitFor('!!document.querySelector(".av-access-role-catalog")')
  assert.equal(await evaluate('document.querySelectorAll(".av-access-role-list button").length'), 7)

  for (const width of [320, 768]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    })
    await click('.av-admin-menu-toggle')
    await evaluate('document.querySelectorAll(".av-admin-nav button")[2].click()')
    await waitFor('!!document.querySelector(".av-access-user-table")')
    await button('Invite User')
    await waitFor('!!document.querySelector("dialog[open]")')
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
        'document.querySelector("dialog[open]").getBoundingClientRect().width <= innerWidth - 16',
      ),
    )
    await screenshot(`invite-responsive-${width}.png`)
    await key('Escape', 'Escape', 27)
    assert.equal(await evaluate('document.querySelectorAll("dialog[open]").length'), 0)
    await click('.av-access-switch')
    await waitFor('!!document.querySelector(".av-access-role-catalog")')
    await button('New role')
    await screenshot(`new-role-responsive-${width}.png`)
    await key('Escape', 'Escape', 27)
  }
  assert.equal(
    await evaluate('localStorage.getItem("aurevix.purchasing.demo.v1")'),
    'preserve-purchasing',
  )
  assert.equal(await evaluate('localStorage.getItem("admin-access-regression")'), 'preserve')
  await click('.av-admin-account summary')
  await click('.av-admin-account-menu button:last-child')
  await waitFor('!!document.querySelector("#username")')
  assert.equal(await evaluate('location.hash'), '')
  await login()
  await waitFor('document.querySelectorAll("[data-admin-kpi]").length === 5')
  await evaluate('document.querySelectorAll(".av-admin-nav button")[2].click()')
  await waitFor('!!document.querySelector(".av-access-user-table")')
  assert.deepEqual(await kpis(), ['18', '4', '2'])
  await call('Page.reload')
  await waitFor('!!document.querySelector("#username")')
  await login()
  await waitFor('!!document.querySelector(".av-access-user-table")')
  assert.deepEqual(await kpis(), ['18', '4', '2'])
  await evaluate(
    'localStorage.removeItem("admin-access-regression"); localStorage.removeItem("aurevix.purchasing.demo.v1")',
  )
  assert.equal(api.length, 0)
  assert.deepEqual(errors, [])
  console.log(
    `PASS: Users/roles/dashboard navigation + history; directory KPIs/search/combined filters/pagination; Invite/validation/duplicate/edit/deactivate; searchable roles; two-step New Role + Back/default-unconfigured/save; permission edit/cancel/save; 2 screens × 2 themes × 9 widths; all ${expectedAssets.size} theme SVGs; modal keyboard/Escape; storage isolation; logout/reload reset; zero API calls. Screenshots: ${folder}`,
  )
} finally {
  ws.close()
}
