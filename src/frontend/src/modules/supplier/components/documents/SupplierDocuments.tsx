import { amount, dateLabel } from '../../services/presentation'
import { invoiceDocumentLines } from '../../services/workflowPresentation'
import type { DeliveryNote, PortalOrder } from '../../types/portal'
import { printSupplierDocument } from './printDocument'

/** Name and value pairs at the top of a printed document. */
function DocumentFacts({ facts }: { facts: [string, string][] }) {
  return (
    <dl className="sup-print-meta">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function DocumentBrand() {
  return (
    <header className="sup-print-brand">
      <strong>AUREVIX</strong>
      <small>INVENTORY MANAGEMENT SYSTEM</small>
    </header>
  )
}

function PrintButton({ title }: { title: string }) {
  return (
    <p>
      <button
        type="button"
        className="srm-btn-soft"
        onClick={(event) => printSupplierDocument(event.currentTarget, title)}
      >
        Print / Save PDF
      </button>
    </p>
  )
}

export function Invoice({ order }: { order: PortalOrder }) {
  const lines = invoiceDocumentLines(order)
  const facts: [string, string][] = [
    ['Purchase order', order.reference],
    ['Supplier', order.supplier],
    ['Destination warehouse', order.warehouse],
  ]
  if (order.invoicedAt) {
    facts.unshift(['Invoice reference', 'INV-' + order.reference])
    facts.push(['Issue date', dateLabel(order.invoicedAt)])
  }
  return (
    <article className="sup-invoice sup-print-document">
      <DocumentBrand />
      <h1>{order.invoicedAt ? 'Invoice' : 'Order value'}</h1>
      <DocumentFacts facts={facts} />
      <table className="sup-print-lines">
        <thead>
          <tr>
            <th>Product / SKU</th>
            <th>Quantity</th>
            <th>Unit price (LKR)</th>
            <th>Line total (LKR)</th>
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
                {line.quantity} {line.unit}
              </td>
              <td>{amount(line.unitPrice)}</td>
              <td>{amount(line.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="sup-print-total">
        <span>Total</span>
        <span>{amount(order.total)}</span>
      </div>
      {order.invoicedAt && <PrintButton title={'Invoice INV-' + order.reference} />}
    </article>
  )
}

export function DeliveryNoteDocument({ deliveryNote }: { deliveryNote: DeliveryNote }) {
  return (
    <article className="sup-invoice sup-print-document">
      <DocumentBrand />
      <h1>Delivery Note</h1>
      <DocumentFacts
        facts={[
          ['Delivery note reference', deliveryNote.reference],
          ['Purchase order', deliveryNote.purchaseOrderReference],
          ['Supplier', deliveryNote.supplier],
          ['Destination warehouse', deliveryNote.warehouse],
          ['Issue date', dateLabel(deliveryNote.issuedAt)],
        ]}
      />
      <table className="sup-print-lines">
        <thead>
          <tr>
            <th>Product / SKU</th>
            <th>Unit</th>
            <th>Supplier-reported quantity</th>
          </tr>
        </thead>
        <tbody>
          {deliveryNote.lines.map((line) => (
            <tr key={line.sku}>
              <td>
                {line.product}
                <small>{line.sku}</small>
              </td>
              <td>{line.unit}</td>
              <td>{line.quantity}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sup-print-note">
        Supplier-reported quantities do not constitute Warehouse receipt or inventory posting.
        Warehouse staff record and verify actual receipt separately.
      </p>
      <PrintButton title={'Delivery Note ' + deliveryNote.reference} />
    </article>
  )
}
