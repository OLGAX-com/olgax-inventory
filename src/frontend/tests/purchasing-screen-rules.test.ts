import test from 'node:test'
import assert from 'node:assert/strict'
import { workspaceData } from '../src/modules/purchasing/data/mocks/workspaceData.ts'
import type { ScreenId } from '../src/modules/purchasing/types/domain.ts'
import {
  demoNotifications,
  supplierNotifications,
} from '../src/modules/purchasing/utils/notifications.ts'
import {
  hasOwnHeading,
  isSearchEnabled,
  needsWorkspace,
  screenHeading,
  screenSubtitle,
} from '../src/modules/purchasing/utils/screenRules.ts'
import { lifecycleStage } from '../src/modules/purchasing/utils/orderLifecycle.ts'
import { screenNames } from '../src/modules/purchasing/utils/workspace.ts'
import type { Workspace } from '../src/modules/supplier/types/portal.ts'

const screens = Object.keys(screenNames) as ScreenId[]
const screensWhere = (rule: (screen: ScreenId) => boolean) => screens.filter(rule)

test('real screens that load their own records do not wait for the drafts', () => {
  const independent = screensWhere((screen) => !needsWorkspace(screen, 'real'))

  assert.deepEqual(independent, ['P02', 'P07', 'P09', 'P10Settings', 'P11'])
})

test('every demo screen except chat waits for the demo records', () => {
  assert.deepEqual(
    screensWhere((screen) => !needsWorkspace(screen, 'demo')),
    ['P09'],
  )
})

test('search is off on pages without a list', () => {
  assert.deepEqual(
    screensWhere((screen) => !isSearchEnabled(screen, 'real')),
    ['P04', 'P10Settings'],
  )
  assert.deepEqual(
    screensWhere((screen) => !isSearchEnabled(screen, 'demo')),
    ['P03', 'P04', 'P05', 'P10Settings'],
  )
})

test('chat and settings show their own heading', () => {
  assert.deepEqual(screensWhere(hasOwnHeading), ['P09', 'P10Settings'])
})

test('a real screen heading matches what the real page does', () => {
  assert.equal(screenHeading('P05', 'demo'), 'PO Details & Approval')
  assert.equal(screenHeading('P05', 'real'), 'Order Management')
  assert.equal(screenHeading('P08', 'real'), 'Draft History')
  assert.equal(screenHeading('P01', 'real'), 'Purchase Order Dashboard')
})

test('every page with the common heading explains itself in both modes', () => {
  for (const screen of screens.filter((item) => !hasOwnHeading(item)))
    for (const mode of ['demo', 'real'] as const)
      assert.ok(screenSubtitle(screen, mode), `${mode} ${screen}`)
  assert.equal(screenSubtitle('P05', 'demo'), 'Review PO detail and approved lifecycle states')
  assert.doesNotMatch(screenSubtitle('P05', 'real') ?? '', /approv/i)
})

test('an order stage is completed only when the history recorded it', () => {
  const order = { status: 'Ordered' as const, history: [{ title: 'Draft' }] }

  assert.equal(lifecycleStage(order, 'Draft'), 'Completed')
  assert.equal(lifecycleStage(order, 'Approved'), 'Not recorded')
  assert.equal(lifecycleStage(order, 'Ordered'), 'Current')
  assert.equal(lifecycleStage(order, 'Received'), 'Upcoming')
})

const workspace = {
  orders: [{ id: 'order-1', reference: 'PO-1' }],
  events: [
    {
      id: 'delivery',
      incoming: true,
      dismissed: false,
      kind: 'Order',
      reference: 'PO-1',
      status: 'Dispatched',
      text: 'On the way',
      at: '2026-05-04T06:00:00Z',
      read: false,
    },
    {
      id: 'chat',
      incoming: true,
      dismissed: false,
      kind: 'Chat',
      reference: '',
      status: '',
      text: 'Hello',
      at: '2026-05-04T06:00:00Z',
      read: true,
    },
    { id: 'sent', incoming: false, dismissed: false },
    { id: 'dismissed', incoming: true, dismissed: true },
  ],
} as unknown as Workspace

test('only new incoming supplier events become notifications', () => {
  const items = supplierNotifications(workspace)

  assert.deepEqual(
    items.map(({ id, title, detail, icon, read }) => ({ id, title, detail, icon, read })),
    [
      {
        id: 'delivery',
        title: 'Order PO-1',
        detail: 'Dispatched · On the way',
        icon: 'requests',
        read: false,
      },
      { id: 'chat', title: 'Chat', detail: 'Hello', icon: 'chat', read: true },
    ],
  )
})

test('a supplier notification opens its order, or the supplier inbox when no order matches', () => {
  const routes = supplierNotifications(workspace).map((item) => item.route)

  assert.deepEqual(routes, [{ screen: 'P11', deliveryId: 'order-1' }, { screen: 'P07' }])
})

test('there are no supplier notifications before the workspace is loaded', () => {
  assert.deepEqual(supplierNotifications(undefined), [])
})

test('a demo notification opens its order', () => {
  const [first] = demoNotifications(workspaceData)

  assert.deepEqual(first?.route, {
    screen: 'P05',
    orderId: workspaceData.notifications[0].orderId,
  })
})
