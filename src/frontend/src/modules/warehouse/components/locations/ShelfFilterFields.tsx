import { useWarehouse } from '../../data/warehouseStore'
import type { WarehouseShelfRow } from '../../types/warehouseTypes'
import { WarehouseIcon } from '../WarehouseIcons'
import type { ShelfFilters } from './shelfFilter'

export function ShelfFilterFields({
  filters,
  changeFilters,
  rows,
}: {
  filters: ShelfFilters
  changeFilters: (changes: Partial<ShelfFilters>) => void
  rows: WarehouseShelfRow[]
}) {
  const { zones } = useWarehouse()

  return (
    <div className="wm-filter-grid--5 wm-filter-grid">
      <div className="wm-filter-field">
        <label>Search Location ID</label>
        <div className="wm-search-wrap">
          <WarehouseIcon name="search" size={14} className="wm-search-icon" />
          <input
            type="text"
            placeholder="Search e.g. A-R01-S03"
            value={filters.search}
            onChange={(e) => changeFilters({ search: e.target.value })}
          />
        </div>
      </div>

      <div className="wm-filter-field">
        <label>Storage Zone</label>
        <select
          className="wm-select"
          value={filters.zone}
          onChange={(e) => changeFilters({ zone: e.target.value })}
        >
          <option value="All">All zones</option>
          {(zones.length > 0
            ? zones.map((z) => ({ value: z.code, label: z.name }))
            : Array.from(new Set(rows.map((r) => r.zoneCode))).map((zc) => ({
                value: zc,
                label: zc,
              }))
          ).map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="wm-filter-field">
        <label>Rack</label>
        <select
          className="wm-select"
          value={filters.rack}
          onChange={(e) => changeFilters({ rack: e.target.value })}
        >
          <option value="All">All racks</option>
          {Array.from(new Set(rows.map((r) => r.rack)))
            .sort()
            .map((rk) => (
              <option key={rk} value={rk}>
                Rack {rk}
              </option>
            ))}
        </select>
      </div>

      <div className="wm-filter-field">
        <label>Occupancy Status</label>
        <select
          className="wm-select"
          value={filters.status}
          onChange={(e) => changeFilters({ status: e.target.value })}
        >
          <option value="All">All statuses</option>
          <option value="Occupied">Occupied</option>
          <option value="Available">Available</option>
        </select>
      </div>

      <div className="wm-filter-field">
        <label>Assigned Staff</label>
        <select
          className="wm-select"
          value={filters.staff}
          onChange={(e) => changeFilters({ staff: e.target.value })}
        >
          <option value="All">All staff</option>
          {Array.from(new Set(rows.map((r) => r.staff))).map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
