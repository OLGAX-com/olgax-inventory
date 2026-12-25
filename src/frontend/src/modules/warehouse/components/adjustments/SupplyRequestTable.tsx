import { useWarehouse } from '../../data/warehouseStore'
import { useSupplyRequestForm } from './useSupplyRequestForm'

export function SupplyRequestTable({
  supply,
}: {
  supply: ReturnType<typeof useSupplyRequestForm>
}) {
  const { isRealMode } = useWarehouse()

  return (
    <div className="wm-table-wrap">
      <table className="wm-table">
        <thead>
          <tr>
            <th>Request ID</th>
            <th>Product / SKU</th>
            <th>Current</th>
            <th>Requested</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {isRealMode && supply.requests.length === 0 && (
            <tr>
              <td className="wm-empty-cell" colSpan={5}>
                No supply requests match this view.
              </td>
            </tr>
          )}
          {supply.requests.map((sr) => (
            <tr key={sr.id}>
              <td>
                <strong>{sr.id}</strong>
              </td>
              <td>
                <strong>{sr.product}</strong>
              </td>
              <td className="wm-td-muted">{sr.current}</td>
              <td>
                <strong>{sr.requested}</strong>
              </td>
              <td>
                <span
                  className={`wm-status-pill ${
                    sr.status.startsWith('Approved')
                      ? 'wm-status-pill--approved'
                      : sr.status === 'Pending Review'
                        ? 'wm-status-pill--pending'
                        : 'wm-status-pill--rejected'
                  }`}
                >
                  <span className="wm-status-dot" />
                  {sr.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
