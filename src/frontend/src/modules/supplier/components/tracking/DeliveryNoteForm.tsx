import { useState } from 'react'
import {
  deliveryNoteSubmission,
  remainingDeliveryQuantity,
} from '../../services/workflowPresentation'
import type { PortalOrder } from '../../types/portal'
import type { OrderUpdates } from './useOrderUpdates'

export function DeliveryNoteForm({
  order,
  updates,
}: {
  order: PortalOrder
  updates: OrderUpdates
}) {
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const submission = deliveryNoteSubmission(order, quantities)
  return (
    <section className="sup-invoice">
      <h3>{order.deliveryNotes.length ? 'Add a delivery note' : 'Delivery note'}</h3>
      <p>
        Record supplier-reported quantities up to the remaining order quantities. Warehouse receipt
        remains separate.
      </p>
      {order.lines.map((line, index) => {
        const remaining = remainingDeliveryQuantity(line.quantity, order.deliveryNotes, line.sku)
        if (remaining <= 0) return null
        const fieldId = `delivery-quantity-${index}`
        const helpId = `${fieldId}-help`
        const errorId = `${fieldId}-error`
        const error = submission.errors[line.sku]
        return (
          <div className="srm-delivery-quantity-field" key={line.sku}>
            <label className="srm-field" htmlFor={fieldId}>
              {line.product} · remaining {remaining} {line.unit}
              <input
                id={fieldId}
                aria-label={`${line.sku} delivery quantity`}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${helpId} ${errorId}` : helpId}
                type="number"
                min={1}
                max={remaining}
                step={1}
                value={quantities[line.sku] ?? String(remaining)}
                onChange={(event) =>
                  setQuantities((current) => ({ ...current, [line.sku]: event.target.value }))
                }
              />
            </label>
            <small id={helpId} className="srm-delivery-quantity-help">
              Permitted remaining quantity: 1–{remaining} {line.unit}.
            </small>
            {error && (
              <p id={errorId} className="srm-inline-error" role="alert">
                {error}
              </p>
            )}
          </div>
        )
      })}
      {updates.error && (
        <p className="srm-inline-error" role="alert">
          {updates.error}
        </p>
      )}
      <button
        type="button"
        className="srm-btn-primary srm-delivery-issue"
        disabled={updates.pending || !submission.valid}
        onClick={() => void updates.issueDeliveryNote(order, quantities)}
      >
        {updates.pending ? 'Issuing delivery note…' : 'Issue delivery note'}
      </button>
    </section>
  )
}
