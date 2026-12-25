import type { Session } from '../../../services/auth.ts'
import { purchasingNavigation } from '../components/purchasingNavigation.ts'
import type { ScreenId } from '../types/domain.ts'
import { screenNames } from './workspace.ts'

type Mode = Session['mode']

/** Real pages that show issued orders, shipments and invoices from the Supplier workspace. */
export const supplierUpdateScreens: readonly ScreenId[] = ['P01', 'P03', 'P08', 'P11']

const screensWithoutList: Record<Mode, readonly ScreenId[]> = {
  real: ['P04', 'P10Settings'],
  demo: ['P03', 'P04', 'P05', 'P10Settings'],
}

// These real pages load their own records, so they still work when the drafts cannot be loaded.
const independentRealScreens: readonly ScreenId[] = ['P02', 'P07', 'P10Settings', 'P11']

// The original titles describe demo features, such as approval, that the real pages do not have.
const realScreensNamedAsMenu: readonly ScreenId[] = ['P05', 'P06', 'P07', 'P08']

const subtitles: Record<Mode, Partial<Record<ScreenId, string>>> = {
  real: {
    P01: 'Monitor draft, outstanding, and received purchase orders',
    P02: 'Review warehouse stock that is low or out of stock',
    P03: 'Review saved drafts, quotations and issued orders',
    P04: 'Prepare purchase orders with editable line items',
    P05: 'Review order details and issue eligible drafts',
    P06: 'Compare supplier offers and recorded quotations',
    P07: 'Review branch requests and supplier proposals',
    P08: 'Review saved drafts, suppliers and quotation revisions',
    P11: 'Follow supplier shipments, invoices and warehouse receipts',
  },
  demo: {
    P01: 'Monitor draft, outstanding, and received purchase orders',
    P02: 'Prioritize shortage notifications and replenishment',
    P03: 'Spend, suppliers, order fulfillment and trends',
    P04: 'Prepare purchase orders with editable line items',
    P05: 'Review PO detail and approved lifecycle states',
    P06: 'Compare quotes, products, and supplier terms',
    P07: 'Process low-stock recommendations and supplier proposals',
    P08: 'Review historical orders and supplier reliability',
    P11: 'Monitor supplier dispatches, delivery progress, warehouse receipts and invoices.',
  },
}

export function needsWorkspace(screen: ScreenId, mode: Mode): boolean {
  if (screen === 'P09') return false
  return mode === 'demo' || !independentRealScreens.includes(screen)
}

export function isSearchEnabled(screen: ScreenId, mode: Mode): boolean {
  return !screensWithoutList[mode].includes(screen)
}

/** Chat and settings are shared designs that already contain a page heading. */
export function hasOwnHeading(screen: ScreenId): boolean {
  return screen === 'P09' || screen === 'P10Settings'
}

export function menuLabel(screen: ScreenId): string | undefined {
  return purchasingNavigation.find((item) => item.target === screen)?.label
}

export function screenHeading(screen: ScreenId, mode: Mode): string {
  const usesMenuLabel = mode === 'real' && realScreensNamedAsMenu.includes(screen)
  return (usesMenuLabel && menuLabel(screen)) || screenNames[screen]
}

export function screenSubtitle(screen: ScreenId, mode: Mode): string | undefined {
  return subtitles[mode][screen]
}

export const chatDescription =
  'Contact suppliers and authorized teams about purchase orders and deliveries.'
export const chatSearchHelp = 'Find suppliers, warehouse teams and branch managers'
