import { useState } from 'react'
import { statusChoices, type OrderResponse } from './statusChoices'
import { amount } from '../../services/presentation'
import { statusTone, type OrderRecord } from '../../services/orderRecords'
import { supplierLimits } from '../../services/supplierLimits'
import type { Portal, PortalOrder } from '../../types/portal'
import { OrderIcon, OrderModal, Pill } from './OrderUI'

export function OrderDetailsModal({
  order,
  issued,
  company,
  onSelect,
  onClose,
}: {
  order: OrderRecord
  /** The real order from the API. It is empty in Demo mode. */
  issued?: PortalOrder
  company: string
  onSelect: (status: OrderResponse) => void
  onClose: () => void
}) {
  return (
    <OrderModal titleId="spo-order-title" onClose={onClose} width="wide">
      <p className="spo-modal-eyebrow">PURCHASE ORDER&nbsp; / &nbsp;STATUS MANAGEMENT</p>
      <h2 id="spo-order-title">Order Details · {order.id}</h2>
      <p className="spo-modal-subtitle">From Purchasing Manager · To {company}</p>
      <div className="spo-order-summary">
        <div>
          <span className="spo-overline">REQUESTED PRODUCTS</span>
          <strong>{order.product}</strong>
          <p>Requested: {order.quantity} units</p>
          <p className="spo-due">Due: {order.due}</p>
          <b>Delivery only to {order.warehouse ?? 'AUREVIX Central Warehouse'}</b>
        </div>
        <Pill tone={statusTone(order.status)}>Current: {order.status}</Pill>
      </div>
      {issued &&
        issued.lines.map((line) => (
          <p key={line.sku}>
            {line.product} · {line.sku} · {line.quantity} {line.unit} × {amount(line.unitPrice)}
          </p>
        ))}
      {issued?.note && <p>{issued.note}</p>}
      {!issued || issued.responses.length ? (
        <>
          <h3>Update Supplier Order Status</h3>
          <p className="spo-modal-subtitle spo-status-subtitle">
            Select the next applicable status for this purchase order.
          </p>
          <div className="spo-choice-list">
            {statusChoices
              .filter((choice) => !issued || issued.responses.includes(choice.status))
              .map((choice) => (
                <button
                  type="button"
                  className="spo-choice"
                  onClick={() => onSelect(choice.status)}
                  key={choice.status}
                >
                  <span className="spo-choice-ring" />
                  <span>
                    <strong>{choice.status}</strong>
                    <small>{choice.helper}</small>
                  </span>
                  <OrderIcon name="chevron" size={22} />
                </button>
              ))}
          </div>
        </>
      ) : (
        <p>No further responses are available. See Order Tracking for delivery progress.</p>
      )}
      {!issued && (
        <>
          <div className="spo-modal-notice">
            <strong>PURCHASING MANAGER · NOTIFICATION PREVIEW</strong>
            <p>Confirming a status change prepares a PO-specific notification. Demo only.</p>
          </div>
          <p className="spo-modal-small">
            Only supplier-owned statuses are selectable. Warehouse receipt is verified by Warehouse
            Manager.
          </p>
          <p className="spo-modal-small">
            Prototype only · No status is saved to a server and no notification is actually sent.
          </p>
        </>
      )}
    </OrderModal>
  )
}

export function ConfirmStatusModal({
  order,
  selected,
  live,
  onConfirm,
  onChangeSelection,
  onClose,
}: {
  order: OrderRecord
  selected: OrderResponse
  live?: Portal
  onConfirm: (note: string) => void
  onChangeSelection: () => void
  onClose: () => void
}) {
  const [note, setNote] = useState('')
  return (
    <OrderModal titleId="spo-confirm-title" onClose={onClose} width="confirm">
      <p className="spo-modal-eyebrow">SUPPLIER PURCHASE ORDER&nbsp; / &nbsp;UPDATE STATUS</p>
      <h2 id="spo-confirm-title">Confirm status change</h2>
      <p className="spo-modal-subtitle">Review this update before notifying Purchasing Manager.</p>
      <div className="spo-confirm-summary">
        <strong>
          {order.id} &nbsp; · &nbsp; {order.product}
        </strong>
        <p>Requested by Purchasing Manager</p>
        <p>
          Quantity: {order.quantity} units &nbsp; · &nbsp; Receiving site:{' '}
          {order.warehouse ?? 'Central Warehouse'}
        </p>
      </div>
      <span className="spo-overline spo-confirm-label">SELECTED STATUS</span>
      <div className="spo-state-changes">
        <div className="spo-state-old">
          <span>CURRENT</span>
          <strong>{order.status}</strong>
        </div>
        <OrderIcon name="arrow" size={25} />
        <div className="spo-state-new">
          <span>NEW STATUS</span>
          <strong>{selected}</strong>
        </div>
      </div>
      <label className="spo-note-label" htmlFor="spo-status-note">
        UPDATE NOTE / DISPATCH REFERENCE
      </label>
      <textarea
        id="spo-status-note"
        className="spo-note-input"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Add a note for Purchasing Manager (optional)…"
        rows={2}
        maxLength={supplierLimits.noteLength}
      />
      <div className="spo-modal-notice spo-confirm-preview">
        <strong>NOTIFICATION PREVIEW · PURCHASING MANAGER</strong>
        <p>
          {order.id} updated by {live?.data.profile.name ?? 'Amaya Senadheera'}: {order.status} →{' '}
          {selected}
        </p>
        <small>
          {live
            ? 'Purchasing can see this update in Proposals.'
            : 'This alert would appear in Purchasing Manager notifications.'}
        </small>
      </div>
      <div className="spo-confirm-buttons">
        <button
          type="button"
          className="spo-modal-primary"
          disabled={live?.busy}
          onClick={() => onConfirm(note)}
        >
          Update Status &amp; Notify
        </button>
        <button type="button" className="spo-modal-secondary" onClick={onChangeSelection}>
          Change selection
        </button>
      </div>
      {live ? (
        live.error && <p role="alert">{live.error}</p>
      ) : (
        <p className="spo-modal-small">
          Prototype preview only · Backend must validate and send the real alert.
        </p>
      )}
    </OrderModal>
  )
}
