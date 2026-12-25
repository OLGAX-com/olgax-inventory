import type { Dispatch, SetStateAction } from 'react'

export function StaffFilters({
  roleFilter,
  setRoleFilter,
  roles,
  zoneFilter,
  setZoneFilter,
  zones,
  statusFilter,
  setStatusFilter,
}: {
  roleFilter: string
  setRoleFilter: Dispatch<SetStateAction<string>>
  roles: string[]
  zoneFilter: string
  setZoneFilter: Dispatch<SetStateAction<string>>
  zones: string[]
  statusFilter: string
  setStatusFilter: Dispatch<SetStateAction<string>>
}) {
  return (
    <div className="wm-filter-grid">
      <div className="wm-filter-field">
        <label>Job Role</label>
        <select
          className="wm-select"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          {roles.map((r) => (
            <option key={r} value={r}>
              {r === 'All' ? 'All job roles' : r}
            </option>
          ))}
        </select>
      </div>
      <div className="wm-filter-field">
        <label>Assigned Storage Zone</label>
        <select
          className="wm-select"
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z === 'All' ? 'All zones' : z}
            </option>
          ))}
        </select>
      </div>
      <div className="wm-filter-field">
        <label>Account Status</label>
        <select
          className="wm-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="All">All statuses</option>
          <option value="On Duty">On Duty</option>
          <option value="Break">Break</option>
          <option value="Off Duty">Off Duty</option>
        </select>
      </div>
    </div>
  )
}
