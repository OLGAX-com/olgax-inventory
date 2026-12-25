import type { StockLine } from '../types/branchTypes'

export type BranchPopup =
  | { kind: 'request'; id: string; items: StockLine[] }
  | { kind: 'staff-offer' | 'staff-removal'; recipient: string; subject: string }
  | { kind: 'profile'; name: string }
  | { kind: 'report'; filename: string }
