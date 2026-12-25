import type { PortalIconName } from '../shared/navigation/PortalIcon'

export type SupplierPage =
  'home' | 'orders' | 'proposal' | 'history' | 'tracking' | 'chat' | 'profile' | 'settings'

type PageInfo = {
  id: SupplierPage
  /** The name in the sidebar and in the page search. */
  name: string
  icon: PortalIconName
  /** Pages without a heading (chat, profile, settings) draw their own title. */
  heading?: { title: string; subtitle: string }
}

export const supplierPages: PageInfo[] = [
  { id: 'home', name: 'Supplier Portal', icon: 'home' },
  {
    id: 'orders',
    name: 'Purchase Order',
    icon: 'requests',
    heading: {
      title: 'Purchase Orders',
      subtitle: 'Track purchasing requests, warehouse supply and product returns in one place.',
    },
  },
  {
    id: 'proposal',
    name: 'Proposal',
    icon: 'requests',
    heading: {
      title: 'Product Proposals',
      subtitle:
        'Introduce new products and offer competitive prices directly to Purchasing Manager.',
    },
  },
  {
    id: 'history',
    name: 'History',
    icon: 'history',
    heading: {
      title: 'History & Activity',
      subtitle:
        'A read-only record of previous supplier orders, proposals, deliveries and warehouse returns.',
    },
  },
  {
    id: 'tracking',
    name: 'Order Tracking',
    icon: 'history',
    heading: {
      title: 'Order Tracking',
      subtitle:
        'Manually report dispatch progress, review warehouse receipts and manage supplier invoices.',
    },
  },
  { id: 'chat', name: 'Chat', icon: 'chat' },
  { id: 'profile', name: 'Profile', icon: 'profile' },
  { id: 'settings', name: 'Settings', icon: 'settings' },
]
