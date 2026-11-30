import type { StockLine } from '../data/portalData'

export type BranchPopup =
  | { kind: 'request'; id: string; items: StockLine[] }
  | { kind: 'staff-offer' | 'staff-removal'; recipient: string; subject: string }
  | { kind: 'password' }
  | { kind: 'profile'; name: string }
  | { kind: 'report'; filename: string }
  | { kind: 'warning'; title: string; description: string }
