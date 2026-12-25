import { Panel } from '../components/WorkspaceUI'
import type { RealQuotationState } from '../hooks/useRealQuotations'
import type {
  PurchaseOrder,
  PurchasingData,
  PurchasingQuotation,
  PurchasingRoute,
} from '../types/domain'
import { dateLabel, supplierName, warehouseName } from '../utils/workspace'

export function SavedDrafts({
  data,
  drafts,
  navigate,
}: {
  data: PurchasingData
  drafts: PurchaseOrder[]
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <Panel
      title="Your Draft purchase orders"
      subtitle="Review your saved drafts. Open Order Management to issue an eligible order or check supplier responses."
    >
      {drafts.length === 0 ? (
        <p className="p01-empty" role="status">
          {data.orders.length
            ? 'No Drafts match this search and filter.'
            : 'You have no saved Drafts yet.'}
        </p>
      ) : (
        <div className="p-table-wrap p-real-draft-table-wrap">
          <table className="p-table">
            <caption className="p01-sr-only">Saved Draft purchase orders</caption>
            <thead>
              <tr>
                <th scope="col">PO reference</th>
                <th scope="col">Supplier</th>
                <th scope="col">Destination</th>
                <th scope="col">Created</th>
                <th scope="col">Lines</th>
                <th scope="col">Quantity</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="p01-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {drafts.map((order) => (
                <tr key={order.id}>
                  <th scope="row">
                    <button
                      className="p-order-link"
                      onClick={() => navigate({ screen: 'P05', orderId: order.id })}
                    >
                      {order.reference}
                    </button>
                  </th>
                  <td>{supplierName(data, order.supplierId)}</td>
                  <td>{warehouseName(data, order.warehouseId)}</td>
                  <td>{dateLabel(order.createdOn)}</td>
                  <td>{order.lines.length}</td>
                  <td>{order.lines.reduce((total, line) => total + line.quantity, 0)}</td>
                  <td>
                    <span className="p01-status p01-status-draft">Draft</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => navigate({ screen: 'P04', orderId: order.id })}
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

export function RecentQuotations({
  state: quotationState,
  quotations,
  retry,
  navigate,
}: {
  state: RealQuotationState
  quotations: PurchasingQuotation[]
  retry: () => void
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <Panel
      title="Recent saved quotation activity"
      subtitle="Quotation records are Purchasing-owned captures of values supplied externally; the Supplier API has not verified them."
    >
      {quotationState.status === 'loading' && <p role="status">Loading saved quotations…</p>}
      {quotationState.status === 'error' && (
        <div role="alert">
          <p>{quotationState.message} No demo quotations were substituted.</p>
          <button type="button" onClick={retry}>
            Retry quotation request
          </button>
        </div>
      )}
      {quotationState.status === 'ready' && quotations.length === 0 && (
        <p className="p01-empty" role="status">
          No saved quotations match the current search and filters.
        </p>
      )}
      {quotationState.status === 'ready' && quotations.length > 0 && (
        <div className="p-table-wrap">
          <table className="p-table">
            <caption className="p01-sr-only">Recent saved quotation activity</caption>
            <thead>
              <tr>
                <th scope="col">Record</th>
                <th scope="col">Supplier snapshot</th>
                <th scope="col">Saved</th>
                <th scope="col">Products</th>
                <th scope="col">Lines</th>
                <th scope="col">Currency</th>
                <th scope="col">Open</th>
              </tr>
            </thead>
            <tbody>
              {quotations.map((quotation) => (
                <tr key={quotation.id}>
                  <th scope="row">
                    {quotation.reference}
                    <small className="p-quote-secondary">
                      {quotation.externalQuotationReference || 'No external reference'}
                    </small>
                  </th>
                  <td>{quotation.supplierNameSnapshot}</td>
                  <td>{dateLabel(quotation.createdAtUtc.slice(0, 10))}</td>
                  <td>{new Set(quotation.lines.map((line) => line.productExternalId)).size}</td>
                  <td>{quotation.lines.length}</td>
                  <td>{quotation.currencyCode}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() =>
                        navigate({
                          screen: 'P06',
                          quotationId: quotation.id,
                          supplierId: quotation.supplierExternalId,
                        })
                      }
                    >
                      Open in comparison
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
