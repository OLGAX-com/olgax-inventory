import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerSsrHooks } from './ssr-load-hook.ts'
import { tsImport } from 'tsx/esm/api'
import { createElement as element } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { enableManagerPreview } from '../src/app/managerPreview.ts'
import { deliveries, lots, receiptTotals } from '../src/modules/branch/real/preview/fulfilment.ts'
import {
  activityMatches,
  pendingRequests,
  warehouseRequests,
} from '../src/modules/branch/real/managerRecords.ts'
import type { Entry, Workspace } from '../src/modules/branch/real/branchApi.ts'

test('preview requires explicit opt-in on the real development server', () => {
  assert.equal(enableManagerPreview('serve', 'development', false, 'real', 'true'), true)
  for (const flag of [undefined, 'false', 'TRUE', '1', ''])
    assert.equal(enableManagerPreview('serve', 'development', false, 'real', flag), false)
  assert.equal(enableManagerPreview('serve', 'development', false, 'demo', 'true'), false)
  assert.equal(enableManagerPreview('serve', 'development', true, 'real', 'true'), false)
  assert.equal(enableManagerPreview('build', 'development', false, 'real', 'true'), false)
  assert.equal(enableManagerPreview('serve', 'production', false, 'real', 'true'), false)
})

test('example lots, fulfilment and receipt chart reconcile without live records', () => {
  assert.equal(new Set(lots.map((l) => l.lot)).size, lots.length)
  assert.deepEqual(
    new Set(lots.map((l) => l.stock)),
    new Set(['Available', 'Low stock', 'Out of stock']),
  )
  assert.equal(new Set(deliveries.map((d) => d.status)).size, 4)
  assert.ok(deliveries.length > 5)
  assert.ok(deliveries.every((d) => lots.some((l) => l.lot === d.lot && l.name === d.product)))
  assert.equal(
    receiptTotals().reduce((s, d) => s + d.received, 0),
    deliveries.filter((d) => d.status === 'Completed').reduce((s, d) => s + d.requested, 0),
  )
})

const baseEntry: Entry = {
  actorId: 'm',
  id: 'r1',
  requestGroupId: 'group',
  destinationId: 'w',
  kind: 'Warehouse request',
  status: 'Pending',
  productSkuId: 'p',
  priority: null,
  createdUtc: '2026-12-01T10:00:00Z',
  quantity: 3,
  recipientId: null,
  note: '',
  reviewedById: null,
  reviewedUtc: null,
}
const data: Workspace = {
  member: {
    name: 'Named test branch',
    code: 'BR-T',
    theme: 'light',
    fullName: 'Manager',
    locationId: 'test',
    notificationsReadUtc: null,
    address: 'Test address',
  },
  stocks: [{ skuId: 'p', quantity: 4, threshold: 5, version: 'v' }],
  warehouses: [{ id: 'w', name: 'Test warehouse' }],
  catalog: [
    {
      id: 'p',
      sku: 'P-1',
      name: 'Test item',
      barcode: null,
      status: 'Active',
      category: 'Dry goods',
    },
  ],
  members: [
    { id: 'm', name: 'Manager', username: 'manager', roles: ['BranchManager'] },
    { id: 's', name: 'Clerk', username: 'clerk', roles: ['BranchStaff'] },
  ],
  entries: [
    baseEntry,
    { ...baseEntry, id: 'r2' },
    { ...baseEntry, id: 's1', kind: 'Request' },
    { ...baseEntry, id: 'msg', kind: 'Message', note: 'private note' },
  ],
}
test('multi-line requests count once and activity search excludes private chat', () => {
  const requests = warehouseRequests(data)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].items.length, 2)
  assert.equal(requests[0].destination, 'Test warehouse')
  assert.equal(pendingRequests(data), 2)
  assert.equal(activityMatches(data.entries[3], data, 'private'), false)
  assert.equal(activityMatches(baseEntry, data, 'P-1'), true)
})

test('manager operational screens render the assigned branch and keep examples separate', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const options = { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' }
  const { BranchWorkflow } = await tsImport(
    '../src/modules/branch/real/BranchWorkflow.tsx',
    options,
  )
  const { HomePage } = await tsImport('../src/modules/branch/pages/HomePage.tsx', options)
  const { default: Preview } = await tsImport(
    '../src/modules/branch/real/preview/ManagerPreview.tsx',
    options,
  )
  const fail = () => {
    throw new Error('Rendering must not perform mutations')
  }
  for (const [page, title] of Object.entries({
    inventory: 'Branch Inventory',
    requests: 'Staff stock requests',
    history: 'Branch activity',
    exceptions: 'Quick staff messages',
    reports: 'Report highlights',
    staff: 'Assigned tasks',
    settings: 'Appearance &amp; theme',
  })) {
    const html = render(
      element(BranchWorkflow, { data, page, manager: true, actor: 'm', save: fail }),
    )
    assert.ok(html.includes(title), page)
    assert.match(html, /Named test branch/)
    assert.doesNotMatch(html, /Moratuwa|DEVELOPMENT SAMPLE|PV-REQ-|Preview data/)
  }
  const home = render(element(HomePage, { workspace: data }))
  assert.match(home, /Recent activity/)
  assert.match(home, /Branch ID: BR-T/)
  assert.doesNotMatch(home, /Real Mode|Refresh|moratuwa-branch-illustration/i)
  const moratuwa = render(
    element(HomePage, {
      workspace: { ...data, member: { ...data.member, name: 'Moratuwa Test Branch' } },
    }),
  )
  assert.match(moratuwa, /<h1>Moratuwa Branch<\/h1>/)
  assert.match(moratuwa, /moratuwa-branch-illustration/)
  assert.match(moratuwa, /Branch ID: BR-T/)
  const empty = render(
    element(BranchWorkflow, {
      data: { ...data, stocks: [] },
      page: 'inventory',
      manager: true,
      actor: 'm',
      save: fail,
    }),
  )
  assert.match(empty, /No inventory records/)
  assert.match(empty, /Physical stock count/)
  assert.doesNotMatch(empty, /SKU-001|Moratuwa|View details for/)
  assert.match(render(element(HomePage, {})), /DEMO DATA/)
  for (const page of [
    'home',
    'reports',
    'requests',
    'inventory',
    'history',
    'exceptions',
    'staff',
    'notifications',
  ]) {
    const html = render(element(Preview, { page }))
    assert.match(html, /Preview data/)
    assert.doesNotMatch(html, /Approve<|Remove<|Send request|Named test branch/)
  }
  for (const page of ['chat', 'profile', 'settings'])
    assert.equal(render(element(Preview, { page })), '')
})
