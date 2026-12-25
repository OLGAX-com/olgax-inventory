import { useWarehouse } from '../../data/warehouseStore'
import type { WarehouseStaffMember } from '../../types/warehouseTypes'
import { useAssignStaffForm } from './useAssignStaffForm'
import { WarehouseIcon } from '../WarehouseIcons'

export function AssignStaffModal({
  assign,
  assignableStaff,
}: {
  assign: ReturnType<typeof useAssignStaffForm>
  assignableStaff: { username: string; displayName: string }[]
}) {
  const { isRealMode, staff } = useWarehouse()

  const { task } = assign
  if (!task) return null

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && assign.close()}
    >
      <div className="wm-modal-card wm-modal-card--md">
        <button type="button" className="wm-modal-close" onClick={() => assign.close()}>
          ×
        </button>

        <div className="wm-modal-title-row">
          <div className="wm-modal-icon-badge">
            <WarehouseIcon name="user" size={22} />
          </div>
          <div>
            <h2>Assign Warehouse Staff Member</h2>
            <p className="wm-modal-sub">
              Task: {task.id} · {task.productName} ({task.department})
            </p>
          </div>
        </div>

        <div className="wm-form-group">
          <label htmlFor="pick-owner">
            Select warehouse staff ({isRealMode ? assignableStaff.length : staff.length} members)
          </label>
          <select
            id="pick-owner"
            className="wm-select"
            value={assign.staffName}
            onChange={(e) => assign.setStaffName(e.target.value)}
          >
            <option value="">-- Choose Staff Member --</option>
            {isRealMode
              ? assignableStaff.map((member) => (
                  <option key={member.username} value={'@' + member.username}>
                    {member.displayName} (@{member.username})
                  </option>
                ))
              : staff.map((member: WarehouseStaffMember) => (
                  <option key={member.id} value={member.name}>
                    {member.name} ({member.role} · {member.zone} · {member.shift} · {member.status})
                  </option>
                ))}
          </select>
          {isRealMode && !assignableStaff.length && (
            <p>No eligible staff. Check account setup and warehouse assignment.</p>
          )}
        </div>

        <div className="wm-modal-actions">
          <button type="button" className="wm-btn wm-btn--outline" onClick={() => assign.close()}>
            Cancel
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={assign.submit}
            disabled={
              !assign.staffName ||
              (isRealMode &&
                !assignableStaff.some((member) => '@' + member.username === assign.staffName))
            }
          >
            Confirm Assignment
          </button>
        </div>
      </div>
    </div>
  )
}
