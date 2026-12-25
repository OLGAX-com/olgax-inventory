import { useState } from 'react'
import { downloadCsv } from '../../../utils/csv'
import { matchesSearch } from '../../../utils/search'
import { BranchIcon } from '../components/BranchIcon'
import { BranchOverview } from '../components/BranchOverview'
import { InventoryTable } from '../components/inventory/InventoryTable'
import { ProductDetails } from '../components/inventory/ProductDetails'
import { Pager } from '../components/ui/BranchUI'
import { demoInventory } from '../data/demo/inventory'
import type { Workspace } from '../real/branchApi'
import { inventoryItems, productBySku, stockOf } from '../services/branchViews'
import '../styles/inventory.css'

const rowsPerPage = 10

/** With a workspace the page shows live branch stock. Without it, it shows the sample stock. */
export function InventoryPage({ workspace }: { workspace?: Workspace }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [detailSku, setDetailSku] = useState('')

  const items = workspace ? inventoryItems(workspace) : demoInventory
  const branch = workspace?.member.name ?? 'Moratuwa Branch'
  const visible = items.filter(
    (item) =>
      matchesSearch(search, [item.name, item.category, item.sku, item.status, item.notes]) &&
      (!category || item.category === category) &&
      (!status || item.status === status),
  )
  const pages = Math.max(1, Math.ceil(visible.length / rowsPerPage))
  const current = Math.min(page, pages)
  const shown = visible.slice((current - 1) * rowsPerPage, current * rowsPerPage)
  const selected = workspace && productBySku(workspace, detailSku)

  const clearFilters = () => {
    setSearch('')
    setStatus('')
    setCategory('')
    setPage(1)
  }
  const exportItems = () =>
    downloadCsv(workspace ? 'branch-inventory.csv' : 'aurevix-moratuwa-inventory-demo.csv', [
      ['Item', 'Category', 'SKU', 'Stock status', 'Branch stock (units)', 'Notes'],
      ...visible.map((item) => [
        item.name,
        item.category,
        item.sku,
        item.status,
        item.quantity,
        item.notes,
      ]),
    ])

  return (
    <div className="bm-home bm-inventory-page" aria-label="Branch Manager Inventory Dashboard">
      <BranchOverview workspace={workspace} />
      <section className="bm-inventory-card" aria-label="Branch inventory stock table">
        <div className="bm-inventory-toolbar">
          <div className="bm-inventory-heading">
            <h2>Branch inventory</h2>
            <p>Item-level stock</p>
          </div>
          <div className="bm-inventory-controls">
            <label className="bm-inventory-search">
              <BranchIcon name="search" size={20} />
              <input
                aria-label="Search inventory items"
                placeholder="Search items..."
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
              />
            </label>
            {workspace && (
              <select
                className="bm-inventory-location"
                aria-label="Inventory category"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value)
                  setPage(1)
                }}
              >
                <option value="">All categories</option>
                {[...new Set(items.map((item) => item.category))].sort().map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            )}
            <select
              className="bm-inventory-location"
              aria-label="Branch location"
              value={branch}
              disabled
            >
              <option>{branch}</option>
            </select>
            <button
              className="bm-inventory-export"
              type="button"
              onClick={exportItems}
              title="Export currently displayed inventory rows as CSV"
            >
              <DownloadIcon /> Export CSV
            </button>
          </div>
        </div>
        {status && (
          <div className="bm-inventory-active-filter" role="status">
            Showing: {status}
            <button type="button" onClick={() => setStatus('')}>
              Clear status filter <span aria-hidden="true">×</span>
            </button>
          </div>
        )}
        <InventoryTable
          label={(workspace ? branch : branch + ' demo') + ' inventory'}
          items={shown}
          statusFilter={status}
          onStatusClick={(clicked) => {
            setStatus(status === clicked ? '' : clicked)
            setPage(1)
          }}
          onItemClick={workspace && setDetailSku}
          onClearFilters={clearFilters}
        />
        <footer className="bm-inventory-footer">
          <span className="bm-inventory-green-dot" aria-hidden="true" />
          {workspace ? (
            visible.length + ' items shown'
          ) : (
            <>
              {visible.length} sample {visible.length === 1 ? 'item' : 'items'} shown · Summary
              covers 438 SKUs · Pending approval: 3 damaged items
            </>
          )}
        </footer>
      </section>
      {pages > 1 && (
        <Pager
          page={current}
          pages={pages}
          label={`Page ${current} of ${pages}`}
          onChange={setPage}
        />
      )}
      {selected && (
        <ProductDetails
          product={selected}
          stock={stockOf(workspace, selected.id)}
          onClose={() => setDetailSku('')}
        />
      )}
    </div>
  )
}

function DownloadIcon() {
  return (
    <svg
      aria-hidden="true"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 7h16M7 11h10M10 15h4" />
    </svg>
  )
}
