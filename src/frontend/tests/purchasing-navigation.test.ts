import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  isPurchasingNavigationActive,
  purchasingNavigation,
  visiblePurchasingNavigation,
} from '../src/modules/purchasing/components/purchasingNavigation.ts'
import { parsePurchasingRoute, routeHash } from '../src/modules/purchasing/utils/workspace.ts'

const expected = [
  ['Dashboard', 'P01'],
  ['Low Stock & Replenishment', 'P02'],
  ['Reports', 'P03'],
  ['Draft Orders', 'P04'],
  ['Order Management', 'P05'],
  ['Quotations', 'P06'],
  ['Branch Requests', 'P07'],
  ['Draft History', 'P08'],
  ['Chat', 'P09'],
  ['Settings', 'P10Settings'],
  ['Tracking', 'P11'],
] as const

test('Purchasing sidebar maps all eleven required labels to their direct routes', () => {
  assert.deepEqual(
    purchasingNavigation.map(({ label, target }) => [label, target]),
    expected,
  )
  for (const [, target] of expected) {
    const hash = routeHash({ screen: target })
    assert.deepEqual(parsePurchasingRoute(hash), { screen: target })
  }
})

test('active menu selection follows the current route, including Order Management P05', () => {
  for (const [, target] of expected) {
    const active = purchasingNavigation.filter((item) => isPurchasingNavigationActive(item, target))
    assert.deepEqual(
      active.map((item) => item.target),
      [target],
    )
  }
})

test('DEMO and REAL navigation expose all eleven existing routes', () => {
  const allScreens = expected.map(([, target]) => target)
  assert.deepEqual(
    visiblePurchasingNavigation().map((item) => item.target),
    allScreens,
  )
  assert.deepEqual(
    visiblePurchasingNavigation(allScreens).map((item) => item.target),
    allScreens,
  )
})

test('every sidebar icon exists in both themes and compact mobile icons remain available', () => {
  for (const item of purchasingNavigation) {
    for (const theme of ['light', 'dark']) {
      assert.ok(
        readFileSync(
          new URL(`../src/modules/purchasing/assets/${theme}-${item.icon}.svg`, import.meta.url),
          'utf8',
        ).includes('<svg'),
      )
    }
  }
  for (const [icon, theme] of [
    ['orders', 'light'],
    ['orders', 'dark'],
    ['alerts', 'light'],
    ['alerts', 'dark'],
    ['reports', 'light'],
    ['reports', 'dark'],
  ]) {
    assert.ok(
      readFileSync(
        new URL(`../src/modules/purchasing/assets/mobile-${theme}-${icon}.svg`, import.meta.url),
        'utf8',
      ).includes('<svg'),
    )
  }
})
