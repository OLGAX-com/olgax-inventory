import type { BranchPopup } from './branchPopupTypes'

export const POPUP_EVENT = 'aurevix:branch-popup'

export function showBranchPopup(detail: BranchPopup) {
  window.dispatchEvent(new CustomEvent<BranchPopup>(POPUP_EVENT, { detail }))
}
