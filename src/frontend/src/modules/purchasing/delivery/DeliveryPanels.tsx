import { Panel } from '../components/WorkspaceUI'
import type { PurchasingRoute } from '../types/domain'
import { formatLkr } from '../utils/dashboard'
import { supplierMilestones } from './fixtures'
import { deliveryTone, receiptSummary } from './service'
import type { DeliveryRecord } from './types'

type OpenRecord = (record: DeliveryRecord) => void
type DeliveryInvoice = NonNullable<DeliveryRecord['invoice']>

const needsAdjustment = (invoice: DeliveryInvoice) => invoice.state === 'Adjustment needed'

export function DeliveryTable({
  records,
  hasDeliveries,
  onOpen,
}: {
  records: DeliveryRecord[]
  /** False when no delivery exists at all. The empty table then shows a different text. */
  hasDeliveries: boolean
  onOpen: OpenRecord
}) {
  return (
    <Panel
      title="Track Incoming Deliveries"
      subtitle="View supplier-reported delivery progress and independently verified warehouse receipts."
      className="p11-deliveries"
    >
      <span className="p11-readonly">BUYER VIEW · READ ONLY</span>
      <table className="p11-table">
        <caption className="p01-sr-only">
          Fictional incoming deliveries; supplier status and Warehouse verification are separate
        </caption>
        <thead>
          <tr>
            <th>Order / delivery</th>
            <th>Product / dispatched</th>
            <th>Current status</th>
            <th>Warehouse receipt</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr key={record.id}>
              <td>
                <strong>{record.id}</strong>
                <small>
                  {record.orderReference} · {record.warehouse}
                </small>
              </td>
              <td>
                {record.product}
                <small>{record.shipped} units shipped</small>
              </td>
              <td>
                <span className={`p11-status p11-status-${deliveryTone(record)}`}>
                  {record.status}
                </span>
              </td>
              <td className={record.receipt ? 'p11-received-copy' : ''}>
                {receiptSummary(record)}
                <small>{record.receipt ? 'Warehouse verified' : 'Supplier reports progress'}</small>
              </td>
              <td>
                <button aria-label={`View tracking ${record.id}`} onClick={() => onOpen(record)}>
                  View Tracking →
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!records.length && (
        <p className="p01-empty" role="status">
          {hasDeliveries ? 'No deliveries match your search.' : 'No delivery records available.'}
        </p>
      )}
      <p className="p11-table-note">
        Supplier status updates notify Purchasing. Warehouse receipt and accepted quantities must
        come from warehouse records.
      </p>
    </Panel>
  )
}

export function SelectedDelivery({
  delivery,
  emptyText,
  onOpen,
  navigate,
}: {
  delivery?: DeliveryRecord
  emptyText: string
  onOpen: OpenRecord
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <Panel
      title="Selected Delivery Details"
      subtitle="Review the selected shipment; suppliers report transit status and Warehouse records receipt."
    >
      {delivery ? (
        <>
          <div className="p11-selected">
            <strong>
              {delivery.orderReference} / {delivery.id}
            </strong>
            <span className={`p11-status p11-status-${deliveryTone(delivery)}`}>
              {delivery.status}
            </span>
            <p>
              {delivery.product} · {delivery.shipped} units · Destination: {delivery.warehouse}
            </p>
          </div>
          <h3 className="p11-section-label">Supplier-reported milestones</h3>
          <div className="p11-milestones">
            {supplierMilestones.map((label, index) => (
              <span key={label} className={`p11-milestone-${index}`}>
                {label}
              </span>
            ))}
          </div>
          <p className="p11-muted">
            Possible supplier report labels; not completed steps for this shipment.
          </p>
          <button className="p01-primary p11-review" onClick={() => onOpen(delivery)}>
            Review Delivery Status →
          </button>
          <button
            className="p11-order-link"
            onClick={() => navigate({ screen: 'P05', orderId: delivery.orderId })}
          >
            View purchase order {delivery.orderReference}
          </button>
        </>
      ) : (
        <p className="p01-empty">{emptyText}</p>
      )}
    </Panel>
  )
}

export function DeliveryInvoiceTable({
  records,
  onOpen,
}: {
  records: DeliveryRecord[]
  onOpen: OpenRecord
}) {
  const invoiced = records
    .flatMap((record) => (record.invoice ? [{ record, invoice: record.invoice }] : []))
    .sort((left, right) => right.invoice.state.localeCompare(left.invoice.state))
  return (
    <Panel
      title="Incoming Digital Invoices"
      subtitle="Review supplier-submitted invoices and discrepancies against warehouse-verified receipts."
      className="p11-invoices"
    >
      <table className="p11-table">
        <caption className="p01-sr-only">Fictional supplier invoice previews</caption>
        <thead>
          <tr>
            <th>Invoice / order</th>
            <th>Product / qty</th>
            <th>Unit price</th>
            <th>Total (LKR)</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {invoiced.map(({ record, invoice }) => (
            <tr key={record.id}>
              <td>
                <strong>{invoice.id}</strong>
                <small>
                  {record.orderReference} · {record.id}
                </small>
              </td>
              <td>
                {record.product}
                <small>
                  {record.shipped} units
                  {record.receipt?.damaged ? ` · ${record.receipt.damaged} flagged damaged` : ''}
                </small>
              </td>
              <td>{formatLkr(Number(record.unitPriceLkr))}</td>
              <td>
                {needsAdjustment(invoice)
                  ? 'Pending credit'
                  : formatLkr(record.shipped * Number(record.unitPriceLkr))}
              </td>
              <td>
                <span
                  className={`p11-status ${needsAdjustment(invoice) ? 'p11-status-damaged' : 'p11-status-accepted'}`}
                >
                  {invoice.state}
                </span>
              </td>
              <td>
                <button aria-label={`View invoice ${invoice.id}`} onClick={() => onOpen(record)}>
                  View Invoice →
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!invoiced.length && (
        <p className="p01-empty" role="status">
          No invoice previews for these deliveries.
        </p>
      )}
      <p className="p11-muted">
        Supplied gross amounts use recorded quantity × unit price. Credits, tax and final payable
        totals require authorized review.
      </p>
    </Panel>
  )
}
