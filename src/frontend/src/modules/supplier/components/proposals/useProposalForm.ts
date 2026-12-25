import { useState } from 'react'
import {
  draftError,
  emptyLine,
  emptyOffer,
  proposalLineError,
  proposalRequest,
  toLineDrafts,
  type ProposalType,
} from '../../services/proposalRules'
import { proposalOpportunityDefaults } from '../../services/workflowPresentation'
import type {
  Offer,
  Portal,
  Proposal,
  ProposalLineDraft,
  SupplierLowStockOpportunity,
} from '../../types/portal'

type ProposalDraft = {
  type: ProposalType
  offer: Offer
  lines: ProposalLineDraft[]
  /** The catalogue line that is typed now. "Add catalogue line" moves it to the lines above. */
  newLine: ProposalLineDraft
  buyerId: string
}

export type ProposalForm = ReturnType<typeof useProposalForm>

/** Keeps the text of the proposal form and saves it as a draft or as a submitted proposal. */
export function useProposalForm(
  portal: Portal,
  opportunity: SupplierLowStockOpportunity | null | undefined,
) {
  const defaults = proposalOpportunityDefaults(opportunity)
  const [editing, setEditing] = useState<Proposal>()
  const [notice, setNotice] = useState(defaults.notice)
  const [draft, setDraft] = useState<ProposalDraft>({
    type: defaults.proposalType,
    offer: emptyOffer,
    lines: [],
    newLine: {
      ...emptyLine,
      productSkuId: defaults.lineSkuId,
      proposedOrderQuantity: defaults.lineQuantity,
    },
    buyerId: '',
  })
  const update = (changes: Partial<ProposalDraft>) =>
    setDraft((current) => ({ ...current, ...changes }))

  const open = (proposal?: Proposal, type?: ProposalType) => {
    setEditing(proposal)
    setDraft({
      type: type ?? (proposal?.lines?.length ? 'catalogue' : 'new-product'),
      offer: proposal?.details ?? emptyOffer,
      lines: toLineDrafts(proposal),
      newLine: emptyLine,
      buyerId: proposal?.contactId ?? '',
    })
    setNotice('')
  }

  const addLine = () => {
    const error = proposalLineError(draft.newLine, draft.lines)
    setNotice(error)
    if (!error) update({ lines: [...draft.lines, draft.newLine], newLine: emptyLine })
  }

  const save = async (submit: boolean) => {
    const error = draftError(draft.type, draft.offer, draft.lines)
    if (error) {
      setNotice(error)
      return false
    }
    const request = proposalRequest(
      draft.type,
      draft.offer,
      draft.lines,
      editing,
      draft.buyerId,
      submit,
    )
    if (!(await portal.save('proposals', request))) return false
    open(undefined, draft.type)
    setNotice(
      submit ? 'Proposal sent for review.' : 'Draft saved. Reopen it in My Proposals to continue.',
    )
    return true
  }

  return {
    draft,
    editing,
    notice,
    open,
    addLine,
    save,
    changeOffer: (key: keyof Offer, value: string) => {
      setDraft((current) => ({ ...current, offer: { ...current.offer, [key]: value } }))
      setNotice('')
    },
    changeType: (type: ProposalType) => {
      update({ type })
      setNotice('')
    },
    changeNewLine: (changes: Partial<ProposalLineDraft>) =>
      setDraft((current) => ({ ...current, newLine: { ...current.newLine, ...changes } })),
    changeBuyer: (buyerId: string) => update({ buyerId }),
    removeLine: (productSkuId: string) =>
      setDraft((current) => ({
        ...current,
        lines: current.lines.filter((line) => line.productSkuId !== productSkuId),
      })),
  }
}
