import { useWarehouse } from '../../data/warehouseStore'
import type { StorageZone } from '../../types/warehouseTypes'
import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'

export function KpiDepartmentFilter({
  selectedDepartment,
  setSelectedDepartment,
  selectedZone,
}: {
  selectedDepartment: string
  setSelectedDepartment: Dispatch<SetStateAction<string>>
  selectedZone: StorageZone | null
}) {
  const { zones } = useWarehouse()

  return (
    <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--wm-border)' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '10px',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <WarehouseIcon name="filter" size={14} className="wm-td-muted" />
          <span
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: 'var(--wm-text)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Department-wise KPI Evaluation
          </span>
        </div>
        <span style={{ fontSize: '12px', color: 'var(--wm-muted)' }}>
          {zones.length > 0 ? `${zones.length} Warehouse Departments` : '10 Warehouse Departments'}{' '}
          · Filter KPIs individually or across entire warehouse
        </span>
      </div>

      <div className="wm-dept-kpi-pills-row">
        <button
          type="button"
          className={`wm-dept-pill ${selectedDepartment === 'All' ? 'active' : ''}`}
          onClick={() => setSelectedDepartment('All')}
        >
          All Departments (Central Overall)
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
        <div className="wm-dept-active-strip wm-fade-in" style={{ marginTop: '12px' }}>
          <div className="wm-dept-active-head">
            <div className="wm-dept-active-main">
              <span className="wm-dept-zone-badge">{selectedZone.code}</span>
              <div className="wm-dept-active-copy">
                <strong>
                  {selectedZone.emoji ? `${selectedZone.emoji} ` : ''}
                  {selectedZone.name} — Department Performance Scorecard
                </strong>
                <small>
                  {selectedZone.description} · Category: {selectedZone.category}
                </small>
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
          </div>
        </div>
      )}
    </div>
  )
}
