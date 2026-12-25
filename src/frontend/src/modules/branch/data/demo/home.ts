import type { BranchHomeIconName } from '../../components/BranchHomeIcon'
import type { BranchPage } from '../../components/branchNavigation'

export const demoPriorities: {
  id: BranchPage
  title: string
  description: string
  icon: BranchHomeIconName
  tone: string
}[] = [
  {
    id: 'inventory',
    title: 'Replenish low stock',
    description: 'Milk · only 2 units left',
    icon: 'replenish',
    tone: 'amber',
  },
  {
    id: 'requests',
    title: 'Track warehouse requests',
    description: '7 branch requests pending',
    icon: 'requests',
    tone: 'blue',
  },
  {
    id: 'exceptions',
    title: 'Review stock exceptions',
    description: '3 damaged items need action',
    icon: 'exceptions',
    tone: 'red',
  },
]
