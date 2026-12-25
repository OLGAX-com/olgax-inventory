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
