import { useWarehouse } from '../../data/warehouseStore'
import type { StorageZone } from '../../types/warehouseTypes'
import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'

export function HomeDepartmentFilter({
  selectedDepartment,
  setSelectedDepartment,
  selectedZone,
}: {
  selectedDepartment: string
  setSelectedDepartment: Dispatch<SetStateAction<string>>
  selectedZone: StorageZone | null | undefined
}) {
  const { isRealMode, zones } = useWarehouse()

  return (
    <div className="wm-dept-kpi-filter-card">
      <div className="wm-dept-kpi-filter-head">
        <div className="wm-dept-kpi-filter-title">
          <WarehouseIcon name="locations" size={16} />
          <strong>Department-wise KPI Performance</strong>
          <span className="wm-badge-pill">
            {isRealMode ? `${zones.length} Departments` : '10 Departments'}
          </span>
        </div>
        <span className="wm-dept-kpi-hint">
          Filter key performance indicators across individual warehouse departments or Central
          Warehouse overall.
        </span>
      </div>

      <div className="wm-dept-kpi-pills-row">
        <button
          type="button"
          className={`wm-dept-pill ${selectedDepartment === 'All' ? 'active' : ''}`}
          onClick={() => setSelectedDepartment('All')}
        >
          All Departments (Warehouse Overall)
        </button>
        {zones.map((z) => (
          <button
            key={z.id}
            type="button"
            className={`wm-dept-pill ${selectedDepartment === z.id ? 'active' : ''}`}
            onClick={() => setSelectedDepartment(z.id)}
          >
            {z.name.split('·')[0].trim()} · {z.category}
          </button>
        ))}
      </div>

      {selectedZone && (
        <div className="wm-dept-active-strip wm-fade-in">
          <div className="wm-dept-active-head">
            <div className="wm-dept-active-main">
              <span className="wm-dept-zone-badge">{selectedZone.code}</span>
              <div className="wm-dept-active-copy">
                <strong>
                  {selectedZone.emoji ? `${selectedZone.emoji} ` : ''}
                  {selectedZone.name}
                </strong>
                <small>{selectedZone.description}</small>
              </div>
            </div>
            <span
              className={`wm-status-pill ${
                selectedZone.status === 'Critical'
                  ? 'wm-status-pill--error'
                  : selectedZone.status === 'Near Capacity'
                    ? 'wm-status-pill--warning'
                    : 'wm-status-pill--active'
              }`}
            >
              {selectedZone.status}
            </span>
          </div>
          <div className="wm-dept-active-stats">
            <div className="wm-dept-stat-item">
              <span>Capacity</span>
              <strong>
                {selectedZone.occupiedPallets} / {selectedZone.totalCapacity} pallets (
                {selectedZone.capacityPercent}%)
              </strong>
            </div>
            <div className="wm-dept-stat-item">
              <span>Temperature</span>
              <strong>{selectedZone.temperature}</strong>
            </div>
            <div className="wm-dept-stat-item">
              <span>Assigned Staff</span>
              <strong>{selectedZone.assignedStaff}</strong>
            </div>
            <div className="wm-dept-stat-item">
              <span>Aisles</span>
              <strong>{selectedZone.aisles}</strong>
            </div>
            {selectedZone.totalShelves !== undefined && (
              <div className="wm-dept-stat-item">
                <span>Shelves</span>
                <strong>
                  {selectedZone.occupiedShelves ?? 0} / {selectedZone.totalShelves} occupied
                </strong>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
