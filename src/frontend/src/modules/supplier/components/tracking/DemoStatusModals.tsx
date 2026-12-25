import { useState } from 'react'
import { nextStatuses, type DeliveryStatus, type SampleShipment } from '../../data/demo/tracking'
import { PageIcon } from '../ui/PageIcon'
import { DetailsGrid, Modal, ModalButtons, ModalTitle, Note } from '../ui/SupplierUI'

const statusHelp: Record<DeliveryStatus, string> = {
  'In Transit': 'Goods are on the way.',
  'Out for Delivery': 'Courier is delivering to Central Warehouse.',
  'Delivery Attempted': 'Delivery attempted; receiving has not been confirmed.',
  Delayed: 'Delivery is delayed; share a revised ETA.',
  'Arrived at Warehouse': 'Driver reached the warehouse; receipt not yet verified.',
}

export function DemoSelectStatusModal({
  status,
  onSelect,
  onClose,
}: {
  status: DeliveryStatus
  onSelect: (status: DeliveryStatus) => void
  onClose: () => void
}) {
  return (
    <Modal onClose={onClose} size="wide">
      <ModalTitle
        eyebrow="ORDER TRACKING / MANUAL STATUS UPDATE"
        title="Update Delivery Status"
        subtitle="Report supplier-side progress for an active delivery."
      />
      <div className="srm-modal-summary">
        <strong>PO-2402 / DEL-202</strong>
        <p>Rice 5kg · 120 units · LankaTrade Distributors</p>
        <small>Current status: {status}</small>
      </div>
      <h3>CHOOSE AN UPDATED STATUS</h3>
      <div className="srm-radio-choices">
        {nextStatuses.map((next) => (
          <button type="button" key={next} onClick={() => onSelect(next)}>
            <span className="srm-radio-circle" />
            <div>
              <strong>{next}</strong>
              <small>{statusHelp[next]}</small>
            </div>
            <PageIcon name="chevron" />
          </button>
        ))}
      </div>
      <Note>
        <strong>WAREHOUSE RECEIPT REQUIRES WAREHOUSE MANAGER VERIFICATION</strong>
        <div>Reporting arrival does not automatically mark the goods as received or accepted.</div>
      </Note>
      <p className="srm-modal-caveat">
        Demo only · Manual status updates need backend persistence and a notification service.
      </p>
    </Modal>
  )
}

export function DemoConfirmStatusModal({
  status,
  choice,
  onConfirm,
  onChangeStatus,
  onClose,
}: {
  status: DeliveryStatus
  choice: DeliveryStatus
  onConfirm: () => void
  onChangeStatus: () => void
  onClose: () => void
}) {
  const [note, setNote] = useState('')
  return (
    <Modal onClose={onClose}>
      <ModalTitle
        eyebrow="SUPPLIER / CONFIRM MANUAL TRACKING UPDATE"
        title="Confirm Order Status"
        subtitle="Review the shipment state before notifying Purchasing Manager."
      />
      <div className="srm-modal-summary">
        <strong>PO-2402 · DEL-202</strong>
        <p>Rice 5kg · 120 units · Destination: Central Warehouse</p>
      </div>
      <div className="srm-status-transition">
        <div>
          <small>CURRENT STATUS</small>
          <strong>{status}</strong>
        </div>
        <PageIcon name="arrow" size={25} />
        <div className="srm-success-box">
          <small>NEW STATUS</small>
          <strong>{choice}</strong>
        </div>
      </div>
      <label className="srm-field srm-field-wide">
        <span>COMMENT / REVISED ETA (OPTIONAL)</span>
        <textarea
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="e.g. Tracking ref TRK-202, ETA 24 Oct 2026 · 10:00 AM"
        />
      </label>
      <Note>
        <strong>Purchasing Manager notification</strong>
        <p>
          PO-2402: {status} → {choice}
        </p>
        <small>Demo preview · No real message will be sent.</small>
      </Note>
      <ModalButtons
        main="Confirm Update & Notify →"
        alt="Change Status"
        onMain={onConfirm}
        onAlt={onChangeStatus}
      />
    </Modal>
  )
}

export function DemoShipmentModal({
  shipment,
  onClose,
}: {
  shipment: SampleShipment
  onClose: () => void
}) {
  return (
    <Modal onClose={onClose}>
      <ModalTitle
        eyebrow="SUPPLIER / TRACKING DETAILS"
        title={`Tracking Details · ${shipment.id}`}
        subtitle="Warehouse verification status and delivery record"
      />
      <Note tone={shipment.tone}>
        <strong>{shipment.status}</strong>
        <div>
          {shipment.received} · {shipment.sub}
        </div>
      </Note>
      <DetailsGrid
        items={[
          ['LINKED PURCHASE ORDER', shipment.po],
          ['PRODUCT', shipment.name],
          ['DISPATCHED QUANTITY', shipment.qty + ' units'],
          ['DESTINATION', 'AUREVIX Central Warehouse'],
          ['WAREHOUSE RECEIPT', shipment.received],
          ['VERIFICATION', 'Central Warehouse'],
        ]}
      />
      <p className="srm-modal-caveat">
        Supplier cannot edit warehouse-confirmed receiving records.
      </p>
      <ModalButtons main="Close Details" onMain={onClose} />
    </Modal>
  )
}
