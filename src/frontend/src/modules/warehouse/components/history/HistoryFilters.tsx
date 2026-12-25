import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'

export function HistoryFilters({
  search,
  setSearch,
  branchFilter,
  setBranchFilter,
  staffFilter,
  setStaffFilter,
  range,
  setRange,
  setSince,
  resetFilters,
}: {
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  branchFilter: string
  setBranchFilter: Dispatch<SetStateAction<string>>
  staffFilter: string
  setStaffFilter: Dispatch<SetStateAction<string>>
  range: string
  setRange: Dispatch<SetStateAction<string>>
  setSince: Dispatch<SetStateAction<number>>
  resetFilters: () => void
}) {
  const { requests, logs, isRealMode } = useWarehouse()

  return (
    <div className="wm-filter-grid--5 wm-filter-grid">
      <div className="wm-search-wrap">
        <WarehouseIcon name="search" size={14} className="wm-search-icon" />
        <input
          type="text"
          placeholder="Search ID, product, SKU or staff"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <select
        className="wm-select"
        value={branchFilter}
        onChange={(e) => setBranchFilter(e.target.value)}
      >
        <option value="All">Branch ▾</option>
        {Array.from(new Set(requests.map((r) => r.branchName))).map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <select
        className="wm-select"
        value={staffFilter}
        onChange={(e) => setStaffFilter(e.target.value)}
      >
        <option value="All">Staff ▾</option>
        {Array.from(new Set(logs.map((l) => l.actor))).map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
      <select
        className="wm-select"
        value={range}
        onChange={(event) => {
          setRange(event.target.value)
          setSince(Date.now() - Number.parseInt(event.target.value, 10) * 86400000)
        }}
        disabled={!isRealMode}
      >
        <option value="All">Date Range ▾</option>
        <option value="7d">Last 7 days</option>
        <option value="30d">Last 30 days</option>
      </select>
      <button type="button" className="wm-btn wm-btn--tint" onClick={resetFilters}>
        Reset Filters
      </button>
    </div>
  )
}
