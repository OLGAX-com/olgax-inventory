import { useWarehouse } from '../../data/warehouseStore'
import type { StorageZone } from '../../types/warehouseTypes'
import type { Dispatch, SetStateAction } from 'react'
import type { KpiDateFilter, KpiPeriodPreset } from '../../kpi/kpiTypes'
import { WarehouseIcon } from '../WarehouseIcons'
import { KpiDepartmentFilter } from './KpiDepartmentFilter'

export function KpiFilterCard({
  filter,
  setFilter,
  reload,
  selectedDepartment,
  setSelectedDepartment,
  selectedZone,
}: {
  filter: KpiDateFilter
  setFilter: Dispatch<SetStateAction<KpiDateFilter>>
  reload: () => void
  selectedDepartment: string
  setSelectedDepartment: Dispatch<SetStateAction<string>>
  selectedZone: StorageZone | null
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card" style={{ padding: '16px 20px' }}>
      <div className="wm-kpi-filter-row">
        <div className="wm-pill-tabs">
          {(
            ['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'custom'] as KpiPeriodPreset[]
          ).map((p) => (
            <button
              key={p}
              type="button"
              className={`wm-pill-tab ${filter.preset === p ? 'active' : ''}`}
              onClick={() => setFilter((prev) => ({ ...prev, preset: p }))}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {filter.preset === 'custom' && (
            <>
              <input
                type="date"
                className="wm-input"
                style={{ width: '148px' }}
                value={filter.customFrom}
                onChange={(e) => setFilter((prev) => ({ ...prev, customFrom: e.target.value }))}
                aria-label="Custom start date"
              />
              <span className="wm-td-muted">to</span>
              <input
                type="date"
                className="wm-input"
                style={{ width: '148px' }}
                value={filter.customTo}
                onChange={(e) => setFilter((prev) => ({ ...prev, customTo: e.target.value }))}
                aria-label="Custom end date"
              />
            </>
          )}

          {isRealMode && (
            <button type="button" className="wm-btn wm-btn--outline wm-btn--sm" onClick={reload}>
              Refresh KPIs
            </button>
          )}

          {/* Single Warehouse Indicator (Fixed Central Warehouse WH_001 - No multi-warehouse dropdown) */}
          <div
            className="wm-single-warehouse-tag"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '7px 14px',
              borderRadius: '8px',
              background: 'var(--wm-card-bg)',
              border: '1px solid var(--wm-border)',
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--wm-text)',
            }}
            title="AUREVIX Central Warehouse (WH_001)"
          >
            <WarehouseIcon name="home" size={15} />
            <span>Central Warehouse (WH_001)</span>
            <span
              className="wm-status-pill wm-status-pill--approved"
              style={{ fontSize: '11px', padding: '2px 8px' }}
            >
              Single Facility Scope
            </span>
          </div>
        </div>
      </div>

      {/* Department-wise KPI Performance Filter (10 Departments + All) */}
      <KpiDepartmentFilter
        selectedDepartment={selectedDepartment}
        setSelectedDepartment={setSelectedDepartment}
        selectedZone={selectedZone}
      />
    </section>
  )
}
