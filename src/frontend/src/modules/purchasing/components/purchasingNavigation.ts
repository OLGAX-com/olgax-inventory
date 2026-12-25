import type { ScreenId } from '../types/domain'

export type PurchasingNavigationItem = {
  label: string
  icon: string
  target: ScreenId
}

export const purchasingNavigation: readonly PurchasingNavigationItem[] = [
  { label: 'Dashboard', icon: 'orders', target: 'P01' },
  { label: 'Low Stock & Replenishment', icon: 'alerts', target: 'P02' },
  { label: 'Reports', icon: 'reports', target: 'P03' },
  { label: 'Draft Orders', icon: 'create', target: 'P04' },
  { label: 'Order Management', icon: 'orders', target: 'P05' },
  { label: 'Quotations', icon: 'suppliers', target: 'P06' },
  { label: 'Branch Requests', icon: 'proposals', target: 'P07' },
  { label: 'Draft History', icon: 'reports', target: 'P08' },
  { label: 'Chat', icon: 'chat', target: 'P09' },
  { label: 'Settings', icon: 'settings', target: 'P10Settings' },
  { label: 'Tracking', icon: 'delivery-navigation', target: 'P11' },
]

export function visiblePurchasingNavigation(allowedScreens?: readonly ScreenId[]) {
  return allowedScreens
    ? purchasingNavigation.filter((item) => allowedScreens.includes(item.target))
    : purchasingNavigation
}

export function isPurchasingNavigationActive(item: PurchasingNavigationItem, screen: ScreenId) {
  return item.target === screen
}
