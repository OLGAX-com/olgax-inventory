import { useEffect, useRef, useState } from 'react'
import { dateLabel, stage } from '../../services/presentation'
import { supplierLimits } from '../../services/supplierLimits'
import { needsDeliveryNote } from '../../services/workflowPresentation'
import type { PortalOrder } from '../../types/portal'
import { DeliveryNoteDocument, Invoice } from '../documents/SupplierDocuments'
import { Modal, ModalButtons, ModalTitle, Note } from '../ui/SupplierUI'
import { DeliveryNoteForm } from './DeliveryNoteForm'
import { InvoiceConfirmation } from './InvoiceConfirmation'
import type { OrderUpdates } from './useOrderUpdates'

type Props = {
  order: PortalOrder
  /** The next shipment status when the user already picked one on the page. */
  initialStatus: string
  updates: OrderUpdates
  onClose: () => void
}

/** One window with three steps: the order details, a status confirmation and an invoice check. */
export function TrackedOrderModal({ order, initialStatus, updates, onClose }: Props) {
  const [status, setStatus] = useState(initialStatus)
  const [confirmingInvoice, setConfirmingInvoice] = useState(false)
  const invoiceButton = useRef<HTMLButtonElement>(null)
  const returnToInvoiceButton = useRef(false)

  useEffect(() => {
    if (confirmingInvoice || !returnToInvoiceButton.current) return
    returnToInvoiceButton.current = false
    invoiceButton.current?.focus()
  }, [confirmingInvoice])

  const showInvoiceCheck = (show: boolean) => {
    if (updates.pending) return
    returnToInvoiceButton.current = !show
    updates.clearError()
    setConfirmingInvoice(show)
  }
  const close = () => {
    if (updates.pending) return
    if (confirmingInvoice) showInvoiceCheck(false)
    else onClose()
  }

  return (
    <Modal size="wide" onClose={close}>
      {confirmingInvoice ? (
        <InvoiceConfirmation
          order={order}
          pending={updates.pending}
          error={updates.error}
          onCancel={() => showInvoiceCheck(false)}
          onConfirm={() => void updates.sendInvoice(order)}
        />
      ) : (
        <>
          <ModalTitle
            eyebrow={order.reference}
            title={status ? 'Confirm Order Status' : 'Order details'}
            subtitle={stage(order)}
          />
          {status ? (
            <ShipmentConfirmation
              order={order}
              status={status}
              updates={updates}
              onCancel={onClose}
            />
          ) : (
            <>
              {order.deliveryNotes.map((deliveryNote) => (
                <DeliveryNoteDocument key={deliveryNote.id} deliveryNote={deliveryNote} />
              ))}
              {needsDeliveryNote(order) && <DeliveryNoteForm order={order} updates={updates} />}
              <Invoice order={order} />
              {order.receipts.map((receipt, i) => (
                <p key={i}>
                  {receipt.reference} · {receipt.product} × {receipt.received} ·{' '}
                  {dateLabel(receipt.date)} · {receipt.status}
                </p>
              ))}
              {order.shipments.map((next) => (
                <button
                  type="button"
                  className="srm-btn-soft"
                  key={next}
                  disabled={updates.pending}
                  onClick={() => {
                    updates.clearError()
                    setStatus(next)
                  }}
                >
                  {next}
                </button>
              ))}
              {order.canInvoice && !order.invoicedAt && (
                <div className="srm-modal-buttons">
                  <button
                    ref={invoiceButton}
                    type="button"
                    className="srm-btn-primary"
                    onClick={() => showInvoiceCheck(true)}
                  >
                    Send invoice to Purchasing
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </Modal>
  )
}

function ShipmentConfirmation({
  order,
  status,
  updates,
  onCancel,
}: {
  order: PortalOrder
  status: string
  updates: OrderUpdates
  onCancel: () => void
}) {
  const [note, setNote] = useState('')
  return (
    <>
      <Note>
        {stage(order)} → {status}
      </Note>
      <label className="srm-field">
        Dispatch note
        <textarea
          rows={3}
          maxLength={supplierLimits.noteLength}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      {updates.error && (
        <p className="srm-inline-error" role="alert">
          {updates.error}
        </p>
      )}
      <ModalButtons
        main={updates.pending ? 'Updating…' : 'Update Status & Notify'}
        onMain={() => void updates.updateShipment(order, status, note)}
        alt="Cancel"
        onAlt={() => {
          if (!updates.pending) onCancel()
        }}
      />
    </>
  )
}
