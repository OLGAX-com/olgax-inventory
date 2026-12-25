import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import type { PickingTask } from '../../types/warehouseTypes'
import { WarehouseIcon } from '../WarehouseIcons'

export function DispatchTab({
  filteredTasks,
  setPackingSlipTask,
  setActionSuccessNotice,
}: {
  filteredTasks: PickingTask[]
  setPackingSlipTask: Dispatch<SetStateAction<PickingTask | null>>
  setActionSuccessNotice: Dispatch<SetStateAction<string | null>>
}) {
  const { isRealMode, requests, completeFulfillmentTask } = useWarehouse()

  return (
    <div className="wm-fulfillment-content wm-fade-in">
      <div className="wm-subhead-banner">
        <div>
          <strong>Staged Packages in Central Warehouse Dispatch Bays</strong>
          <p>
            Parcels packed with verified packing slips, staged at outbound bays awaiting delivery
            truck departure.
          </p>
        </div>
      </div>

      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Packing Slip ID</th>
              <th>Picking Ref</th>
              <th>Destination Branch</th>
              <th>Item / Quantity</th>
              <th>Batch & Verification</th>
              <th>Staging Bay</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={7} className="wm-empty-cell">
                  No packages currently staged in dispatch bays.
                </td>
              </tr>
            ) : (
              filteredTasks.map((task) => (
                <tr key={task.id}>
                  <td>
                    <strong>{task.packingSlipId || task.id}</strong>
                    <small className="wm-d-block wm-td-muted">Slip verified</small>
                  </td>
                  <td>
                    <strong>{task.id}</strong>
                    <small className="wm-d-block wm-td-muted">{task.requestId}</small>
                  </td>
                  <td>
                    <strong>{task.branchName}</strong>
                    <small className="wm-d-block wm-td-muted">{task.branchCode}</small>
                  </td>
                  <td>
                    <strong>{task.productName}</strong>
                    <small className="wm-d-block wm-td-muted">{task.approvedQty} units</small>
                  </td>
                  <td>
                    <span className="wm-fefo-badge wm-fefo-badge--ok">
                      Batch: {task.batchNumber} (FEFO ✓)
                    </span>
                  </td>
                  <td>
                    <strong>
                      {isRealMode
                        ? requests.find((r) => r.id === task.requestId)?.destinationBay || '—'
                        : 'Dispatch Bay 02'}
                    </strong>
                    <small className="wm-d-block wm-td-muted">Truck Route #04</small>
                  </td>
                  <td>
                    <div className="wm-btn-cluster">
                      <button
                        type="button"
                        className="wm-btn wm-btn--outline wm-btn--xs"
                        onClick={() => setPackingSlipTask(task)}
                      >
                        <WarehouseIcon name="printer" size={12} />
                        <span>View Slip</span>
                      </button>
                      <button
                        type="button"
                        className="wm-btn wm-btn--primary wm-btn--xs"
                        onClick={async () => {
                          if ((await completeFulfillmentTask(task.id)) === false) return
                          setActionSuccessNotice(
                            `Dispatched ${task.id} on delivery truck to ${task.branchName}.`,
                          )
                        }}
                      >
                        Dispatch Vehicle
                      </button>
                    </div>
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
