import type { sampleProposals } from '../../data/demo/proposals'
import { offerPrice } from '../../services/proposalRules'
import type { Offer } from '../../types/portal'
import { PageIcon } from '../ui/PageIcon'
import { DetailsGrid, Modal, ModalButtons, ModalTitle, Note } from '../ui/SupplierUI'

type OfferModalProps = { offer: Offer; onClose: () => void }

export function DemoReviewModal({
  offer,
  onClose,
  onSubmit,
}: OfferModalProps & { onSubmit: () => void }) {
  return (
    <Modal onClose={onClose} size="wide">
      <ModalTitle
        eyebrow="SUPPLIER / NEW PRODUCT PROPOSAL"
        title="Review Product Proposal"
        subtitle="Confirm your offer before sending it for buyer review."
      />
      <div className="srm-modal-summary">
        <strong>{offer.name}</strong>
        <p>
          SKU: {offer.sku} · {offer.category}
        </p>
        <small>From LankaTrade Distributors · Amaya Senadheera</small>
      </div>
      <h3>PRODUCT &amp; PRICING DETAILS</h3>
      <DetailsGrid
        items={[
          ['UNIT PRICE', offerPrice(offer) + ' / pack'],
          ['MINIMUM ORDER', offer.moq + ' packs'],
          ['AVAILABLE STOCK', offer.stock + ' packs'],
          ['LEAD TIME', offer.lead],
          ['PACKAGING', offer.unit + ' food-grade pack'],
          ['SHELF LIFE', offer.shelf],
        ]}
      />
      <Note>
        <strong>DELIVERY DESTINATION · WAREHOUSE ONLY</strong>
        <div>AUREVIX Central Warehouse</div>
      </Note>
      <Note tone="teal">
        <strong>PURCHASING MANAGER WILL REVIEW</strong>
        <div>Buyer may approve, ask for revisions, or reject the proposal.</div>
      </Note>
      <ModalButtons
        main="Submit Proposal (Demo) →"
        alt="Back to Proposal"
        onMain={onSubmit}
        onAlt={onClose}
      />
      <p className="srm-modal-caveat">
        Prototype only · No product proposal is transmitted or saved.
      </p>
    </Modal>
  )
}

export function DemoSubmittedModal({ offer, onClose }: OfferModalProps) {
  return (
    <Modal onClose={onClose}>
      <ModalTitle
        eyebrow="PROPOSAL SUBMISSION / DEMO PREVIEW"
        title="Proposal Submission Preview"
        subtitle="The simulated outcome of submitting your product offer."
      />
      <div className="srm-success-center">
        <PageIcon name="check" size={46} />
      </div>
      <Note tone="green">
        <strong>PROP-204 · Submitted for Review (Demo)</strong>
        <div>
          {offer.name} · {offerPrice(offer)} / pack
        </div>
        <small>Sample preview only; no database record was created.</small>
      </Note>
      <Note>
        <strong>PURCHASING MANAGER / IN-APP NOTIFICATION PREVIEW</strong>
        <p>New product proposal from LankaTrade</p>
        <div>
          Amaya Senadheera proposed {offer.name}.<br />
          Price: {offerPrice(offer)} / pack · MOQ: {offer.moq} packs
        </div>
      </Note>
      <p className="srm-modal-caveat">
        In production: persist proposal, notify Purchasing Manager, and return an ID.
      </p>
      <ModalButtons main="Done · Back to Proposals" onMain={onClose} />
    </Modal>
  )
}

export function DemoDraftModal({ offer, onClose }: OfferModalProps) {
  return (
    <Modal onClose={onClose} size="small">
      <ModalTitle
        eyebrow="PRODUCT PROPOSAL / DRAFT"
        title="Draft Preview"
        subtitle="Sample preview of a saved supplier proposal draft."
      />
      <div className="srm-modal-summary">
        <strong>{offer.name}</strong>
        <p>
          {offerPrice(offer)} / pack · MOQ {offer.moq} packs
        </p>
        <p>LankaTrade Distributors · Status: Draft</p>
      </div>
      <p className="srm-modal-caveat">
        This design preview does not save a draft. An API and draft storage are required to retain
        changes.
      </p>
      <ModalButtons main="Back to Proposal Form" onMain={onClose} />
    </Modal>
  )
}

export function DemoDetailsModal({
  proposal,
  onClose,
}: {
  proposal: (typeof sampleProposals)[number]
  onClose: () => void
}) {
  return (
    <Modal onClose={onClose}>
      <ModalTitle
        eyebrow="SUPPLIER OFFER / PURCHASING REVIEW"
        title={`Proposal Details · ${proposal.id}`}
        subtitle="Proposal by Amaya Senadheera · LankaTrade Distributors"
      />
      <Note>
        <strong>BUYER REVIEW STATUS</strong>
        <div>{proposal.status}</div>
      </Note>
      <DetailsGrid
        items={[
          ['PRODUCT', proposal.name],
          ['PRODUCT SKU', proposal.sku],
          ['QUOTED PRICE', proposal.price],
          ['MINIMUM QUANTITY', '100 packs'],
          ['SUBMITTED', proposal.date],
          ['RECIPIENT', 'Purchasing Manager'],
        ]}
      />
      <Note tone="orange">
        <strong>PURCHASING MANAGER NOTES</strong>
        <div>
          Buyer feedback (sample): Please clarify ingredient allergens and consider reducing the
          minimum order quantity.
        </div>
      </Note>
      <ModalButtons main="Close Details" onMain={onClose} />
    </Modal>
  )
}
