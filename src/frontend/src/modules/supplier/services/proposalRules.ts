import type { Offer, Proposal, ProposalLineDraft } from '../types/portal.ts'
import { isValidAvailability, isValidPrice } from './offerRules.ts'
import { amount } from './presentation.ts'
import { supplierLimits } from './supplierLimits.ts'

/** A supplier proposes either a product that AUREVIX does not have yet, or existing catalogue SKUs. */
export type ProposalType = 'new-product' | 'catalogue'

export const emptyOffer: Offer = {
  name: '',
  sku: '',
  category: '',
  unit: '',
  brand: '',
  origin: '',
  description: '',
  price: '',
  moq: '',
  stock: '',
  lead: '',
  shelf: '',
  validity: '',
  message: '',
}

export const emptyLine: ProposalLineDraft = {
  productSkuId: '',
  proposedOrderQuantity: '1',
  unitPrice: '',
  minimumOrderQuantity: '1',
  availableQuantity: '',
}

const editableStatuses = ['Draft', 'Revision asked']

export const canEditProposal = (proposal: Proposal) => editableStatuses.includes(proposal.status)

export const proposalReference = (proposal: Proposal) => 'PROP-' + proposal.id.slice(0, 8)

export const offerPrice = (offer: Offer) =>
  offer.price ? amount(Number(offer.price)) : 'Not provided'

// A catalogue proposal keeps its products in lines. A new product proposal keeps them in details.
export const proposalName = (proposal: Proposal) =>
  proposal.lines?.length
    ? proposal.lines.map((line) => line.product).join(', ')
    : proposal.details.name

export const proposalSku = (proposal: Proposal) =>
  proposal.lines?.length ? proposal.lines.map((line) => line.sku).join(', ') : proposal.details.sku

export const proposalPrice = (proposal: Proposal) =>
  proposal.lines?.length ? amount(proposal.lines[0].unitPrice) : offerPrice(proposal.details)

const isWholeNumberFrom = (text: string, minimum: number) =>
  /^\d+$/.test(text.trim()) && Number(text) >= minimum

const isValidLine = (line: ProposalLineDraft) =>
  line.productSkuId !== '' &&
  isWholeNumberFrom(line.proposedOrderQuantity, 1) &&
  isWholeNumberFrom(line.minimumOrderQuantity, 1) &&
  isValidPrice(line.unitPrice) &&
  isValidAvailability(line.availableQuantity)

export function proposalLineError(line: ProposalLineDraft, existing: ProposalLineDraft[]) {
  if (existing.length >= supplierLimits.proposalLines)
    return `A proposal can have at most ${supplierLimits.proposalLines} lines.`
  if (!isValidLine(line) || existing.some((item) => item.productSkuId === line.productSkuId))
    return 'Choose a unique SKU and enter a positive proposed quantity, price and minimum quantity. Available quantity is optional.'
  return ''
}

export function draftError(type: ProposalType, offer: Offer, lines: ProposalLineDraft[]) {
  if (type === 'new-product' && !offer.name.trim())
    return 'Enter a product name to save your draft.'
  if (type === 'catalogue' && !lines.length)
    return 'Add at least one active catalogue SKU to this proposal.'
  return ''
}

export function canSubmitProposal(type: ProposalType, offer: Offer, lines: ProposalLineDraft[]) {
  if (type === 'catalogue') return lines.length > 0 && lines.every(isValidLine)
  return (
    offer.name.trim() !== '' &&
    offer.category.trim() !== '' &&
    offer.description.trim() !== '' &&
    isValidPrice(offer.price) &&
    isWholeNumberFrom(offer.moq, 1) &&
    (offer.stock === '' || isWholeNumberFrom(offer.stock, 0))
  )
}

export const toLineDrafts = (proposal?: Proposal): ProposalLineDraft[] =>
  (proposal?.lines ?? []).map((line) => ({
    productSkuId: line.productSkuId,
    proposedOrderQuantity: String(line.proposedOrderQuantity),
    unitPrice: String(line.unitPrice),
    minimumOrderQuantity: String(line.minimumOrderQuantity),
    availableQuantity: line.availableQuantity == null ? '' : String(line.availableQuantity),
  }))

export function proposalRequest(
  type: ProposalType,
  offer: Offer,
  lines: ProposalLineDraft[],
  editing: Proposal | undefined,
  buyerId: string,
  submit: boolean,
) {
  return {
    id: editing?.id ?? null,
    version: editing?.version ?? 0,
    details: offer,
    buyerId: buyerId || null,
    submit,
    lines:
      type === 'catalogue'
        ? lines.map((line) => ({
            productSkuId: line.productSkuId,
            proposedOrderQuantity: Number(line.proposedOrderQuantity),
            unitPrice: Number(line.unitPrice),
            minimumOrderQuantity: Number(line.minimumOrderQuantity),
            availableQuantity: line.availableQuantity.trim()
              ? Number(line.availableQuantity)
              : null,
          }))
        : [],
  }
}
