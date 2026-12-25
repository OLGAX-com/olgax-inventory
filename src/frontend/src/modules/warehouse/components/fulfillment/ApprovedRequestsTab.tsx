import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import type { BranchRequest } from '../../types/warehouseTypes'

export function ApprovedRequestsTab({
  approvedRequests,
  setSearchQuery,
  setActiveTab,
  setActionSuccessNotice,
}: {
  approvedRequests: BranchRequest[]
  setSearchQuery: Dispatch<SetStateAction<string>>
  setActiveTab: Dispatch<
    SetStateAction<'incoming' | 'approved' | 'picking' | 'dispatch' | 'completed'>
  >
  setActionSuccessNotice: Dispatch<SetStateAction<string | null>>
}) {
  const { pickingTasks, createPickingList } = useWarehouse()

  return (
    <div className="wm-fulfillment-content wm-fade-in">
      <div className="wm-subhead-banner">
        <div>
          <strong>Approved Branch Requisitions Ready for Picking Assignment</strong>
          <p>
            Stock is reserved in Central Warehouse bins. Assign warehouse staff to generate and
            release picking orders to the floor.
          </p>
        </div>
      </div>

      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Request ID</th>
              <th>Destination Branch</th>
              <th>Units Approved</th>
              <th>Staging Bay</th>
              <th>Picking List Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {approvedRequests.length === 0 ? (
              <tr>
                <td colSpan={6} className="wm-empty-cell">
                  No approved requests awaiting picking allocation.
                </td>
              </tr>
            ) : (
              approvedRequests.map((req) => {
                const hasTasks = pickingTasks.some((t) => t.requestId === req.id)
                return (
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
                      <strong>{req.totalUnits} units</strong>
                    </td>
                    <td>{req.destinationBay}</td>
                    <td>
                      {hasTasks ? (
                        <span className="wm-status-pill wm-status-pill--approved">
                          Picking List Generated
                        </span>
                      ) : (
                        <span className="wm-status-pill wm-status-pill--pending">
                          Ready for Picking List
                        </span>
                      )}
                    </td>
                    <td>
                      {hasTasks ? (
                        <button
                          type="button"
                          className="wm-btn wm-btn--outline wm-btn--xs"
                          onClick={() => {
                            setSearchQuery(req.id)
                            setActiveTab('picking')
                          }}
                        >
                          View in Picking →
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="wm-btn wm-btn--primary wm-btn--xs"
                          onClick={async () => {
                            if ((await createPickingList(req.id)) === false) return
                            setActionSuccessNotice(
                              `Created Picking List for ${req.id}. Released to warehouse floor.`,
                            )
                            setActiveTab('picking')
                          }}
                        >
                          Create Picking List
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
