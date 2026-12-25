import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import type { BranchRequest } from '../../types/warehouseTypes'

export function IncomingRequestsTab({
  incomingRequests,
  setActionSuccessNotice,
}: {
  incomingRequests: BranchRequest[]
  setActionSuccessNotice: Dispatch<SetStateAction<string | null>>
}) {
  const { isRealMode, approveBranchRequest } = useWarehouse()

  return (
    <div className="wm-fulfillment-content wm-fade-in">
      <div className="wm-subhead-banner">
        <div>
          <strong>Incoming Requisitions Awaiting Warehouse Stock Reservation</strong>
          <p>
            Branch stock requests received into Central Warehouse. Review and approve to initiate
            automated stock reservation and picking list generation.
          </p>
        </div>
      </div>

      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Request ID</th>
              <th>Destination Branch</th>
              <th>Items & Qty</th>
              <th>Priority</th>
              <th>Bay Destination</th>
              <th>Stock Reservation</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {incomingRequests.length === 0 ? (
              <tr>
                <td colSpan={7} className="wm-empty-cell">
                  No incoming requests pending review.
                </td>
              </tr>
            ) : (
              incomingRequests.map((req) => (
                <tr key={req.id}>
                  <td>
                    <strong>{req.id}</strong>
                    <small className="wm-d-block wm-td-muted">{req.requestedDate}</small>
                  </td>
                  <td>
                    <strong>
                      {req.branchCode} / {req.branchName}
                    </strong>
                  </td>
                  <td>
                    <strong>{req.items.map((i) => `${i.name} (${i.qty})`).join(', ')}</strong>
                    <small className="wm-d-block wm-td-muted">{req.totalUnits} units total</small>
                  </td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        req.priority === 'Urgent'
                          ? 'wm-status-pill--error'
                          : 'wm-status-pill--neutral'
                      }`}
                    >
                      {req.priority}
                    </span>
                  </td>
                  <td>{req.destinationBay}</td>
                  <td>
                    <span className="wm-fefo-badge wm-fefo-badge--ok">
                      {isRealMode ? 'Pending review' : 'Available in Staging'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="wm-btn wm-btn--primary wm-btn--xs"
                      onClick={async () => {
                        if ((await approveBranchRequest(req.id)) === false) return
                        setActionSuccessNotice(
                          `Approved ${req.id} for ${req.branchName} and created picking list tasks.`,
                        )
                      }}
                    >
                      Approve & Reserve
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
