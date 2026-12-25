import {
  canEditProposal,
  canSubmitProposal,
  proposalName,
  proposalReference,
} from '../../services/proposalRules'
import type { Portal, Proposal, ProposalLine } from '../../types/portal'
import { Modal, ModalButtons, ModalTitle, Note } from '../ui/SupplierUI'
import { OfferDetails } from './OfferDetails'
import { findProduct } from './productLookup'
import type { ProposalForm } from './useProposalForm'

export function ReviewProposalModal({
  portal,
  form,
  onClose,
}: {
  portal: Portal
  form: ProposalForm
  onClose: () => void
}) {
  const { type, offer, lines, buyerId } = form.draft
  const buyer = portal.data.contacts.find((contact) => contact.id === buyerId)
  const confirm = async () => {
    if (await form.save(true)) onClose()
  }
  return (
    <Modal size="wide" onClose={onClose}>
      <ModalTitle eyebrow="PRODUCT PROPOSAL" title="Review proposal" subtitle={buyer?.name} />
      {type === 'catalogue' ? (
        <div className="srm-proposal-lines">
          {lines.map((line) => {
            const product = findProduct(portal, line.productSkuId)
            return (
              <div className="srm-proposal-line" key={line.productSkuId}>
                <span>
                  <strong>{product?.name ?? 'Catalogue SKU'}</strong>
                  <small>
                    {product?.sku} · Proposed order quantity: {line.proposedOrderQuantity} · Unit
                    price: LKR {line.unitPrice} · Minimum order quantity:{' '}
                    {line.minimumOrderQuantity} · Available stock:{' '}
                    {line.availableQuantity || 'Not supplied'}
                  </small>
                </span>
              </div>
            )
          })}
        </div>
      ) : (
        <OfferDetails offer={offer} />
      )}
      {portal.error && <p role="alert">{portal.error}</p>}
      {buyer && canSubmitProposal(type, offer, lines) ? (
        <ModalButtons
          main="Confirm submission"
          alt="Edit"
          onMain={() => void confirm()}
          onAlt={onClose}
        />
      ) : (
        <>
          <Note>Complete the required fields and select a Purchasing Manager to submit.</Note>
          <ModalButtons main="Edit" onMain={onClose} />
        </>
      )}
    </Modal>
  )
}

function ProposalLineDetails({ lines }: { lines: ProposalLine[] }) {
  return (
    <div className="srm-proposal-lines">
      {lines.map((line) => (
        <div className="srm-proposal-line" key={line.productSkuId}>
          <span>
            <strong>
              {line.product} · {line.sku}
              {line.variantId ? ` · Variant ${line.variantId}` : ''}
            </strong>
            <small>
              {line.unit} · Proposed order quantity: {line.proposedOrderQuantity} · Unit price: LKR{' '}
              {line.unitPrice.toFixed(2)} · Minimum order quantity: {line.minimumOrderQuantity} ·
              Available stock: {line.availableQuantity ?? 'Not supplied'}
            </small>
          </span>
        </div>
      ))}
    </div>
  )
}

export function ProposalDetailsModal({
  portal,
  proposal,
  onEdit,
  onClose,
}: {
  portal: Portal
  proposal: Proposal
  onEdit: () => void
  onClose: () => void
}) {
  const reference = proposalReference(proposal)
  const replies = portal.data.events.filter(
    (event) => event.incoming && event.reference === reference,
  )
  return (
    <Modal size="wide" onClose={onClose}>
      <ModalTitle eyebrow={reference} title={proposalName(proposal)} subtitle={proposal.status} />
      {proposal.lines?.length ? (
        <ProposalLineDetails lines={proposal.lines} />
      ) : (
        <OfferDetails offer={proposal.details} />
      )}
      {replies.map((reply) => (
        <p key={reply.id}>
          {reply.status} · {reply.text}
        </p>
      ))}
      {canEditProposal(proposal) && <ModalButtons main="Edit proposal" onMain={onEdit} />}
    </Modal>
  )
}
