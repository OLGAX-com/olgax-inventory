import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'

export function InventoryFilters({
  search,
  setSearch,
  setPageIdx,
  selectedCategory,
  setSelectedCategory,
  categories,
  selectedZone,
  setSelectedZone,
  zones,
}: {
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  setPageIdx: Dispatch<SetStateAction<number>>
  selectedCategory: string
  setSelectedCategory: Dispatch<SetStateAction<string>>
  categories: string[]
  selectedZone: string
  setSelectedZone: Dispatch<SetStateAction<string>>
  zones: string[]
}) {
  return (
    <div className="wm-filter-grid">
      <div className="wm-filter-field">
        <label>Search inventory</label>
        <div className="wm-search-wrap">
          <WarehouseIcon name="search" size={15} className="wm-search-icon" />
          <input
            type="text"
            placeholder="Search product name, SKU or barcode…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPageIdx(1)
            }}
          />
        </div>
      </div>

      <div className="wm-filter-field">
        <label>Category</label>
        <select
          className="wm-select"
          value={selectedCategory}
          onChange={(e) => {
            setSelectedCategory(e.target.value)
            setPageIdx(1)
          }}
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat === 'All' ? 'All categories' : cat}
            </option>
          ))}
        </select>
      </div>

      <div className="wm-filter-field">
        <label>Storage Location</label>
        <select
          className="wm-select"
          value={selectedZone}
          onChange={(e) => {
            setSelectedZone(e.target.value)
            setPageIdx(1)
          }}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z === 'All' ? 'All storage locations' : z}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
