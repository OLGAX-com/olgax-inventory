import { DefinitionList } from '../components/WorkspaceUI'
import { dateLabel } from '../utils/workspace'
import { formatLkr } from '../utils/dashboard'
import type { DeliveryRecord } from './types'
import { receiptSummary, discrepancySummary } from './service'

export function TrackingPreview({ record }: { record: DeliveryRecord }) {
  return (
    <div className="p11-tracking-preview">
      <p>
        {record.orderReference} · {record.warehouse}
      </p>
      <div className="p11-preview-card">
        <h3>{record.product}</h3>
        <p>
          {record.shipped} units reported shipped · {record.supplier}
        </p>
        <strong className="p11-status-copy">{record.status}</strong>
      </div>
      <h3 className="p11-section-label">Warehouse receiving verification</h3>
      <div
        className={`p11-receipt ${record.receipt && !record.receipt.damaged && !record.receipt.expired ? 'p11-verified' : ''}`}
      >
        <strong>{receiptSummary(record)}</strong>
        <p>{discrepancySummary(record)}</p>
      </div>
      <h3 className="p11-section-label">Shipment activity</h3>
      <ol className="p11-activity">
        <li>Supplier reported {record.shipped} units dispatched.</li>
        <li>
          {record.supplierStatus} · supplier report, {dateLabel(record.supplierReportedAt)}.
        </li>
        <li>
          {record.receipt
            ? `Warehouse recorded ${record.receipt.received} received and ${record.receipt.accepted} accepted. Receipt: ${record.receipt.reference}.`
            : 'Receipt and acceptance pending Warehouse verification.'}
        </li>
      </ol>
      {record.receipt && record.receipt.received < record.shipped && (
        <p className="p11-muted">
          {record.shipped - record.receipt.received} units are not recorded received. This does not
          close the PO or change stock.
        </p>
      )}
    </div>
  )
}
export function InvoicePreview({ record }: { record: DeliveryRecord }) {
  const invoice = record.invoice
  if (!invoice) return <p>No invoice recorded.</p>
  const quantity = record.shipped
  const gross = quantity * Number(record.unitPriceLkr)
  const pending = invoice.state === 'Adjustment needed'
  return (
    <div className="p11-invoice-preview">
      <div className="p11-invoice-heading">
        <strong>INVOICE</strong>
        <span>{invoice.id}</span>
      </div>
      <p className="p11-invoice-state">
        {pending ? 'Adjustment needed · No final credit approved' : 'Review · Demo'}
      </p>
      <h3>{record.supplier}</h3>
      <p className="p11-muted">Issue: {dateLabel(invoice.issuedOn)}</p>
      <div className="p11-invoice-address">
        <div>
          <span>Bill to</span>
          <strong>AUREVIX Purchasing Manager</strong>
          <p>Purchase Order {record.orderReference}</p>
        </div>
        <div>
          <span>Ship to / delivery</span>
          <strong>{record.warehouse}</strong>
          <p>
            {record.id} · {receiptSummary(record)}
          </p>
        </div>
      </div>
      {pending && (
        <div className="p11-receipt">
          <strong>{discrepancySummary(record)}</strong>
          <p>Supplier credit notes require authorized review. No credit has been applied here.</p>
        </div>
      )}
      <h3 className="p11-section-label">Invoice products</h3>
      <table className="p11-table">
        <caption className="p01-sr-only">
          Fictional invoice product and supplied gross amount
        </caption>
        <thead>
          <tr>
            <th>Product</th>
            <th>Qty</th>
            <th>Unit price</th>
            <th>Total (LKR)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              {record.product}
              <small>
                {record.id} · {record.orderReference}
              </small>
            </td>
            <td>{quantity}</td>
            <td>{formatLkr(Number(record.unitPriceLkr))}</td>
            <td>{formatLkr(gross)}</td>
          </tr>
        </tbody>
      </table>
      <div className="p11-preview-card">
        <DefinitionList
          items={[
            ['Supplied gross amount', formatLkr(gross)],
            ['Credits / adjustments', pending ? 'Pending authorized credit note' : 'None recorded'],
            ['Final payable total', 'Not established in this demo'],
          ]}
        />
      </div>
      <p className="p11-muted">
        Fictional sample document, not a finalized invoice. Tax, payment terms and credit policy
        require approved contracts. PDF export, sending and payment are unavailable.
      </p>
    </div>
  )
}
