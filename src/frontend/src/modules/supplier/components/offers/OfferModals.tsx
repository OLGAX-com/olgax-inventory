import { formatLocalDateTime } from '../../../../utils/dateTime'
import { offerCurrentDisplayStatus, offerRevisionLabel } from '../../services/workflowPresentation'
import type { SupplierOffer, SupplierOfferRevision } from '../../types/portal'
import { Modal, ModalButtons, ModalTitle, Note } from '../ui/SupplierUI'

export function OfferHistoryModal({
  offer,
  revisions,
  error,
  onRetry,
  onClose,
}: {
  offer: SupplierOffer
  revisions: SupplierOfferRevision[] | null
  error: string
  onRetry: () => void
  onClose: () => void
}) {
  const currentStatus = offerCurrentDisplayStatus(offer.status, offer.isExpired)
  return (
    <Modal size="wide" onClose={onClose}>
      <ModalTitle
        eyebrow="SUPPLIER OFFER HISTORY"
        title={`${offer.sku} · ${offer.productName}`}
        subtitle="Each revision records the supplier-submitted price and availability."
      />
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry}>
            Retry history
          </button>
        </div>
      )}
      {revisions === null && !error && <p role="status">Loading offer history…</p>}
      {revisions?.map((item) => (
        <div className="srm-offer-history" key={item.revision}>
          <strong>
            Revision {item.revision} ·{' '}
            {offerRevisionLabel(item.revision, offer.revision, item.status, currentStatus)}
          </strong>
          <p>
            {item.currencyCode} {item.unitPrice.toFixed(2)} per {item.unitName} · Availability:{' '}
            {item.availableQuantity ?? 'Not stated'} · Expiry:{' '}
            {item.validUntilUtc ? formatLocalDateTime(item.validUntilUtc) : 'None'}
          </p>
          <small>
            {item.actorName} · {formatLocalDateTime(item.changedAtUtc)}
          </small>
        </div>
      ))}
      <ModalButtons main="Close" onMain={onClose} />
    </Modal>
  )
}

export function WithdrawOfferModal({
  offer,
  saving,
  onConfirm,
  onClose,
}: {
  offer: SupplierOffer
  saving: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Modal size="small" onClose={onClose}>
      <ModalTitle
        eyebrow="WITHDRAW OFFER"
        title="Withdraw this product offer?"
        subtitle={`${offer.sku} · ${offer.productName}`}
      />
      <Note>
        Purchasing will no longer see this offer in the active comparison feed. Its revision history
        is retained.
      </Note>
      <ModalButtons
        main={saving ? 'Withdrawing…' : 'Confirm withdrawal'}
        alt="Cancel"
        onMain={onConfirm}
        onAlt={onClose}
      />
    </Modal>
  )
}
