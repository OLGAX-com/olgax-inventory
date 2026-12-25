import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'

export function PickingFilters({
  searchQuery,
  setSearchQuery,
  departmentFilter,
  setDepartmentFilter,
  departments,
  statusFilter,
  setStatusFilter,
}: {
  searchQuery: string
  setSearchQuery: Dispatch<SetStateAction<string>>
  departmentFilter: string
  setDepartmentFilter: Dispatch<SetStateAction<string>>
  departments: string[]
  statusFilter: string
  setStatusFilter: Dispatch<SetStateAction<string>>
}) {
  return (
    <div className="wm-filter-grid wm-fulfillment-filter-grid">
      <div className="wm-filter-field">
        <label>Search Picking & Packing</label>
        <div className="wm-search-wrap">
          <WarehouseIcon name="search" size={15} className="wm-search-icon" />
          <input
            type="text"
            placeholder="Search List ID, SKU, product, barcode or staff…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="wm-filter-field">
        <label>Department</label>
        <select
          className="wm-select"
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
        >
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <div className="wm-filter-field">
        <label>Status</label>
        <select
          className="wm-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="All">All statuses</option>
          <option value="Pending">Pending</option>
          <option value="In Progress">In Progress</option>
          <option value="Picked">Picked</option>
          <option value="Packing">Packing</option>
          <option value="Packed">Packed</option>
          <option value="Discrepancy">Discrepancy Reported</option>
        </select>
      </div>
    </div>
  )
}
