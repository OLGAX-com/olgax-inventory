import { Panel } from '../components/WorkspaceUI'
import type { PurchaseOrderRevision, PurchasingQuotationHistory } from '../types/domain'
import { validityLabel } from '../utils/quotationForm'
import { dateLabel, utcLabel } from '../utils/workspace'

export function DraftSnapshot({ revision }: { revision: PurchaseOrderRevision }) {
  return (
    <Panel title={`Revision ${revision.revision} snapshot`}>
      <dl className="p-definitions">
        <div>
          <dt>Supplier</dt>
          <dd>{revision.supplierName}</dd>
        </div>
        <div>
          <dt>Warehouse</dt>
          <dd>{revision.warehouseName}</dd>
        </div>
        <div>
          <dt>Order created UTC</dt>
          <dd>{utcLabel(revision.orderCreatedAtUtc)}</dd>
        </div>
        <div>
          <dt>Expected delivery</dt>
          <dd>
            {revision.expectedDeliveryDate
              ? dateLabel(revision.expectedDeliveryDate)
              : 'Not specified'}
          </dd>
        </div>
        <div>
          <dt>Notes</dt>
          <dd>{revision.notes || 'No notes recorded'}</dd>
        </div>
        <div>
          <dt>Saved by</dt>
          <dd>{revision.changedByUsername}</dd>
        </div>
      </dl>
      <div className="p-table-wrap">
        <table className="p-table">
          <caption className="p01-sr-only">Lines in revision {revision.revision}</caption>
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col">Code</th>
              <th scope="col">Quantity</th>
              <th scope="col">Unit</th>
            </tr>
          </thead>
          <tbody>
            {revision.lines.map((line) => (
              <tr key={`${revision.id}-${line.lineNumber}`}>
                <th scope="row">{line.productName}</th>
                <td>{line.productCode}</td>
                <td>{line.quantity}</td>
                <td>{line.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

export function QuotationSnapshot({ revision }: { revision: PurchasingQuotationHistory }) {
  return (
    <Panel title={`Quotation revision ${revision.revision}`}>
      <dl className="p-definitions">
        <div>
          <dt>Supplier snapshot</dt>
          <dd>
            {revision.supplierNameSnapshot} ({revision.supplierExternalId})
          </dd>
        </div>
        <div>
          <dt>External quotation reference</dt>
          <dd>{revision.externalQuotationReference || 'Not stated'}</dd>
        </div>
        <div>
          <dt>Quotation date</dt>
          <dd>{dateLabel(revision.quotationDate)}</dd>
        </div>
        <div>
          <dt>Validity</dt>
          <dd>{validityLabel(revision.validFrom, revision.validUntil)}</dd>
        </div>
        <div>
          <dt>Currency</dt>
          <dd>{revision.currencyCode}</dd>
        </div>
        <div>
          <dt>Notes</dt>
          <dd>{revision.notes || 'No notes recorded'}</dd>
        </div>
        <div>
          <dt>Saved by</dt>
          <dd>{revision.changedByUsername}</dd>
        </div>
        <div>
          <dt>Changed at</dt>
          <dd>{utcLabel(revision.changedAtUtc)}</dd>
        </div>
      </dl>
      <div className="p-table-wrap">
        <table className="p-table">
          <caption className="p01-sr-only">Lines in quotation revision {revision.revision}</caption>
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col">Code</th>
              <th scope="col">Unit</th>
              <th scope="col">Quoted quantity</th>
              <th scope="col">Unit price</th>
              <th scope="col">Available quantity</th>
            </tr>
          </thead>
          <tbody>
            {revision.lines.map((line, index) => (
              <tr key={`${revision.revision}-${line.productExternalId}-${index}`}>
                <th scope="row">{line.productNameSnapshot}</th>
                <td>{line.productCodeSnapshot}</td>
                <td>{line.unitSnapshot}</td>
                <td>{line.quotedQuantity}</td>
                <td>
                  {revision.currencyCode} {line.unitPrice}
                </td>
                <td>{line.availableQuantity ?? 'Not stated'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}
