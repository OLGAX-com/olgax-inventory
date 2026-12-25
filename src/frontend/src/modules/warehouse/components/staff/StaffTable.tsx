import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import type { WarehouseStaffMember } from '../../types/warehouseTypes'

export function StaffTable({
  filtered,
  activeMember,
  setSelectedStaff,
}: {
  filtered: WarehouseStaffMember[]
  activeMember: WarehouseStaffMember
  setSelectedStaff: Dispatch<SetStateAction<WarehouseStaffMember>>
}) {
  const { isRealMode } = useWarehouse()

  return (
    <div className="wm-table-wrap">
      <table className="wm-table">
        <thead>
          <tr>
            <th>Staff Member / ID</th>
            <th>Job Role</th>
            <th>Assigned Zone</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {isRealMode && filtered.length === 0 && (
            <tr>
              <td className="wm-empty-cell" colSpan={4}>
                No staff members match this view.
              </td>
            </tr>
          )}
          {filtered.map((member) => {
            const initials = member.name
              .split(' ')
              .map((w) => w[0])
              .slice(0, 2)
              .join('')
            const isSel = activeMember?.id === member.id
            return (
              <tr
                key={member.id}
                className={isSel ? 'wm-row--selected' : ''}
                onClick={() => setSelectedStaff(member)}
                style={{ cursor: 'pointer' }}
              >
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      className="wm-avatar-circle"
                      style={{ width: '32px', height: '32px', fontSize: '11px' }}
                    >
                      {initials}
                    </div>
                    <div>
                      <strong className={isSel ? 'wm-text-primary' : ''}>{member.name}</strong>
                      <small className="wm-d-block wm-td-muted">{member.id}</small>
                    </div>
                  </div>
                </td>
                <td>{member.role}</td>
                <td className="wm-td-muted">{member.zone}</td>
                <td>
                  <span
                    className={`wm-status-pill ${
                      member.status === 'On Duty'
                        ? 'wm-status-pill--approved'
                        : member.status === 'Break'
                          ? 'wm-status-pill--pending'
                          : 'wm-status-pill--error'
                    }`}
                  >
                    <span className="wm-status-dot" />
                    {member.status}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
