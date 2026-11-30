import type { BranchIconName } from './BranchIcon'

export const branchNavigation: { id: string; label: string; icon: BranchIconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'inventory', label: 'Inventory', icon: 'inventory' },
  { id: 'requests', label: 'Requests', icon: 'requests' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'exceptions', label: 'Exceptions', icon: 'exceptions' },
  { id: 'reports', label: 'Reports', icon: 'reports' },
  { id: 'staff', label: 'Staff Details', icon: 'staff' },
  { id: 'profile', label: 'Profile', icon: 'profile' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
]

export type BranchPage = (typeof branchNavigation)[number]['id']
