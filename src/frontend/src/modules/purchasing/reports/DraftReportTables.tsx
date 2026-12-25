import { Panel } from '../components/WorkspaceUI'
import type { PurchasingData, PurchasingRoute } from '../types/domain'
import type { getDraftActivityReport } from '../utils/draftReports'
import { dateLabel } from '../utils/workspace'

type DraftReport = ReturnType<typeof getDraftActivityReport>

export function DraftActivityTable({
  data,
  report,
  navigate,
}: {
  data: PurchasingData
  report: DraftReport
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <Panel
      title="Saved Draft activity"
      subtitle="This report contains only Drafts visible to your authenticated account. It does not represent approved spend or complete purchase history."
    >
      {report.orders.length === 0 ? (
        <p className="p01-empty" role="status">
          No saved Drafts match these filters.
        </p>
      ) : (
        <div className="p-table-wrap">
          <table className="p-table">
            <caption className="p01-sr-only">Filtered saved Draft activity</caption>
            <thead>
              <tr>
                <th scope="col">PO reference</th>
                <th scope="col">Supplier</th>
                <th scope="col">Warehouse</th>
                <th scope="col">Created</th>
                <th scope="col">Lines</th>
                <th scope="col">Quantity</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {report.orders.map((order) => (
                <tr key={order.id}>
                  <th scope="row">
                    <button
                      className="p-order-link"
                      onClick={() => navigate({ screen: 'P05', orderId: order.id })}
                    >
                      {order.reference}
                    </button>
                  </th>
                  <td>
                    {data.suppliers.find((item) => item.id === order.supplierId)?.name ??
                      'Saved supplier snapshot'}
                  </td>
                  <td>{order.warehouse}</td>
                  <td>{dateLabel(order.createdOn)}</td>
                  <td>{order.lines.length}</td>
                  <td>{order.lines.reduce((sum, line) => sum + line.quantity, 0)}</td>
                  <td>Draft</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

export function DraftsBySupplierTable({ report }: { report: DraftReport }) {
  return (
    <Panel
      title="Drafts by saved supplier"
      subtitle="Counts and quantities are derived from the returned Draft records."
    >
      {report.suppliers.length ? (
        <div className="p-table-wrap">
          <table className="p-table">
            <thead>
              <tr>
                <th scope="col">Supplier snapshot</th>
                <th scope="col">Drafts</th>
                <th scope="col">Lines</th>
                <th scope="col">Quantity</th>
              </tr>
            </thead>
            <tbody>
              {report.suppliers.map((item) => (
                <tr key={item.id}>
                  <th scope="row">{item.name}</th>
                  <td>{item.draftCount}</td>
                  <td>{item.lineCount}</td>
                  <td>{item.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="p01-empty">No supplier Draft activity for these filters.</p>
      )}
    </Panel>
  )
}
