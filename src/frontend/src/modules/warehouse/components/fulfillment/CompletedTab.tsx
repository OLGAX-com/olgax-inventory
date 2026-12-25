import type { Dispatch, SetStateAction } from 'react'
import type { PickingTask } from '../../types/warehouseTypes'

export function CompletedTab({
  filteredTasks,
  setPackingSlipTask,
}: {
  filteredTasks: PickingTask[]
  setPackingSlipTask: Dispatch<SetStateAction<PickingTask | null>>
}) {
  return (
    <div className="wm-fulfillment-content wm-fade-in">
      <div className="wm-subhead-banner">
        <div>
          <strong>Fulfilled & Completed Branch Shipments</strong>
          <p>
            Successfully picked, packed, dispatched and acknowledged branch transfers with signed
            slips.
          </p>
        </div>
      </div>

      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Fulfillment Ref</th>
              <th>Request ID</th>
              <th>Destination Branch</th>
              <th>Product Delivered</th>
              <th>Units</th>
              <th>Fulfilled By</th>
              <th>Packing Slip</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={8} className="wm-empty-cell">
                  No completed fulfillments logged.
                </td>
              </tr>
            ) : (
              filteredTasks.map((task) => (
                <tr key={task.id}>
                  <td>
                    <strong>{task.id}</strong>
                  </td>
                  <td>{task.requestId}</td>
                  <td>
                    <strong>{task.branchName}</strong>
                  </td>
                  <td>{task.productName}</td>
                  <td>
                    <strong>{task.approvedQty} units</strong>
                  </td>
                  <td>{task.assignedStaff}</td>
                  <td>
                    <button
                      type="button"
                      className="wm-link-text-btn"
                      onClick={() => setPackingSlipTask(task)}
                    >
                      {task.packingSlipId || task.id}
                    </button>
                  </td>
                  <td>
                    <span className="wm-status-pill wm-status-pill--approved">
                      <span className="wm-status-dot" />
                      Delivered & Completed
                    </span>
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
