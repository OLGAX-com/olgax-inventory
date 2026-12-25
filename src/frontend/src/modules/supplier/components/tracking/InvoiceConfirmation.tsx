import { useEffect, useRef } from 'react'
import { amount } from '../../services/presentation'
import { invoiceDocumentLines, receivedQuantitySummary } from '../../services/workflowPresentation'
import type { PortalOrder } from '../../types/portal'

/** The last check before the invoice is sent. A sent invoice cannot be changed. */
export function InvoiceConfirmation({
  order,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  order: PortalOrder
  pending: boolean
  error: string
  onCancel: () => void
  onConfirm: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const lines = invoiceDocumentLines(order)
  useEffect(() => {
    heading.current?.focus()
  }, [])
  return (
    <section className="srm-invoice-confirm" aria-busy={pending}>
      <div className="srm-modal-title">
        <div>FINAL INVOICE REVIEW</div>
        <h2 id="srm-modal-title" ref={heading} tabIndex={-1}>
          Confirm invoice for {order.reference}
        </h2>
        <p>
          Review the fully received Purchase Order values before sending the invoice to Purchasing.
        </p>
      </div>
      <dl className="srm-invoice-address">
        <div>
          <strong>Supplier</strong>
          <small>{order.supplier}</small>
        </div>
        <div>
          <strong>Destination warehouse</strong>
          <small>{order.warehouse}</small>
        </div>
      </dl>
      <p className="srm-invoice-received">
        Fully received quantities by order line: <strong>{receivedQuantitySummary(order)}</strong>
      </p>
      <div className="srm-confirm-table-wrap">
        <table className="sup-print-lines srm-confirm-table">
          <thead>
            <tr>
              <th>Product / SKU</th>
              <th>Received / ordered</th>
              <th>Unit price</th>
              <th>Line total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.sku}>
                <td>
                  {line.product}
                  <small>
                    {line.sku} · {line.unit}
                  </small>
                </td>
                <td>
                  {line.received} / {line.quantity} {line.unit}
                </td>
                <td>{amount(line.unitPrice)}</td>
                <td>{amount(line.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="srm-invoice-totals">
        <span>Final invoice amount (LKR)</span>
        <strong>{amount(order.total)}</strong>
      </div>
      {error && (
        <p className="srm-inline-error" role="alert">
          {error}
        </p>
      )}
      <div className="srm-modal-buttons">
        <button type="button" className="srm-btn-primary" disabled={pending} onClick={onConfirm}>
          {pending ? 'Sending invoice…' : 'Confirm & Send'}
        </button>
        <button type="button" className="srm-btn-soft" disabled={pending} onClick={onCancel}>
          Cancel
        </button>
      </div>
      {pending && <p role="status">Sending the invoice to Purchasing…</p>}
    </section>
  )
}
