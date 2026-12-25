import type { Dispatch, SetStateAction } from 'react'
import type { PickingTask } from '../../types/warehouseTypes'
import { WarehouseIcon } from '../WarehouseIcons'
import { PickingTaskActions } from './PickingTaskActions'
import { useAssignStaffForm } from './useAssignStaffForm'
import { useBarcodeScan } from './useBarcodeScan'
import { useDiscrepancyForm } from './useDiscrepancyForm'

export function PickingTaskRow({
  task,
  assign,
  scan,
  discrepancy,
  setActionSuccessNotice,
  setPackingSlipTask,
}: {
  task: PickingTask
  assign: ReturnType<typeof useAssignStaffForm>
  scan: ReturnType<typeof useBarcodeScan>
  discrepancy: ReturnType<typeof useDiscrepancyForm>
  setActionSuccessNotice: Dispatch<SetStateAction<string | null>>
  setPackingSlipTask: Dispatch<SetStateAction<PickingTask | null>>
}) {
  return (
    <tr>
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
        <small className="wm-d-block wm-td-muted">
          SKU: {task.sku} · Barcode: {task.barcode}
        </small>
      </td>
      <td>
        <strong>{task.batchNumber}</strong>
        <small className="wm-d-block wm-td-muted">Exp: {task.expiryDate}</small>
        {task.fefoCompliant && (
          <span className="wm-fefo-badge wm-fefo-badge--ok">FEFO ✓ Verified</span>
        )}
      </td>
      <td>
        <strong>{task.storageLocation}</strong>
        <small className="wm-d-block wm-td-muted">{task.rackShelf}</small>
      </td>
      <td>
        <button
          type="button"
          className="wm-staff-chip-btn"
          onClick={() => {
            assign.open(task)
          }}
          title="Click to reassign staff"
        >
          <WarehouseIcon name="user" size={13} />
          <span>{task.assignedStaff || 'Assign staff'}</span>
        </button>
      </td>
      <td>
        <strong>
          {task.approvedQty} / {task.pickedQty} / {task.remainingQty}
        </strong>
        <small className="wm-d-block wm-td-muted">units</small>
      </td>
      <td>
        <div className="wm-progress-bar-wrap">
          <div className="wm-progress-bar">
            <div
              className="wm-progress-fill wm-progress-fill--blue"
              style={{ width: `${task.progress}%` }}
            />
          </div>
          <small>{task.progress}%</small>
        </div>
      </td>
      <td>
        <span
          className={`wm-status-pill ${
            task.status === 'Packed'
              ? 'wm-status-pill--approved'
              : task.status === 'Picked'
                ? 'wm-status-pill--blue'
                : task.status === 'In Progress'
                  ? 'wm-status-pill--pending'
                  : task.status === 'Discrepancy'
                    ? 'wm-status-pill--error'
                    : 'wm-status-pill--neutral'
          }`}
        >
          <span className="wm-status-dot" />
          {task.status}
        </span>
        {task.discrepancyNote && (
          <small className="wm-d-block wm-text-danger" style={{ fontSize: '10px' }}>
            {task.discrepancyNote.slice(0, 32)}…
          </small>
        )}
      </td>
      <td>
        <PickingTaskActions
          task={task}
          scan={scan}
          discrepancy={discrepancy}
          setActionSuccessNotice={setActionSuccessNotice}
          setPackingSlipTask={setPackingSlipTask}
        />
      </td>
    </tr>
  )
}
