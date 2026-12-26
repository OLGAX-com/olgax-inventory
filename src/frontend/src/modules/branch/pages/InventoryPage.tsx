import { useMemo, useState } from 'react'
import { downloadCsv } from '../../../utils/csv'
import { BranchHomeIcon } from '../components/BranchHomeIcon'
import { branchDisplayName } from '../components/branchDisplayName'
import { demoBranch } from '../data/demoBranch'
import {
  filterInventory,
  inventoryCsvRows,
  inventoryPage,
  stockCounts,
  stockLabels,
  type InventoryFilters,
} from '../services/inventory'
import { BranchIcon } from '../components/BranchIcon'
import { InventoryTable } from '../components/inventory/InventoryTable'
import { ProductDetails } from '../components/inventory/ProductDetails'
import { Pager } from '../components/ui/BranchUI'
import { demoInventory } from '../data/demo/inventory'
import type { Workspace } from '../real/branchApi'
import { inventoryItems, productBySku, type InventoryItem } from '../services/branchViews'
import '../styles/inventory.css'

const initialFilters: InventoryFilters = { search: '', category: '', status: '' }

function InventorySummary({ items }: { items: InventoryItem[] }) {
  const counts = useMemo(() => stockCounts(items), [items])
  const cards = [
    {
      label: 'Total Stock SKUs',
      value: items.length,
      tone: 'blue',
      note: 'SKUs recorded at this branch',
      icon: <BranchHomeIcon name="products" size={34} />,
    },
    {
      label: 'In Stock',
      value: counts.Available,
      tone: 'green',
      note: 'Above the reorder level',
      icon: <BranchIcon name="inventory" size={24} />,
    },
    {
      label: 'Low Stock',
      value: counts['Low stock'],
      tone: 'amber',
      note: 'At or below the reorder level',
      icon: <BranchIcon name="exceptions" size={24} />,
    },
    {
      label: 'Out of Stock',
      value: counts['Out of stock'],
      tone: 'red',
      note: 'No units available',
      icon: <BranchHomeIcon name="out-stock" size={32} />,
    },
  ]
  return (
    <section aria-label="Branch stock summary" className="bmi-metrics">
      {cards.map((card) => (
        <article className="bmi-metric" key={card.label} data-tone={card.tone}>
          <div>
            <h2>{card.label}</h2>
            <span aria-hidden="true">{card.icon}</span>
          </div>
          <strong>{card.value}</strong>
          <small>{card.note}</small>
        </article>
      ))}
    </section>
  )
}

// Demo is an explicit choice. An empty or still-loading workspace must never select demo products.
export function InventoryPage({ workspace }: { workspace: Workspace | 'demo' }) {
  const demo = workspace === 'demo'
  const branch = demo ? demoBranch.name : branchDisplayName(workspace.member.name)
  const items = useMemo(
    () => (workspace === 'demo' ? demoInventory : inventoryItems(workspace)),
    [workspace],
  )
  const categories = useMemo(() => [...new Set(items.map((item) => item.category))].sort(), [items])
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(8)
  const [detailSku, setDetailSku] = useState('')
  const selected = items.find((item) => item.sku === detailSku)
  const filtered = useMemo(() => filterInventory(items, filters), [items, filters])
  const { current, pages, offset, rows } = inventoryPage(filtered, page, size)
  const hasFilters = Boolean(filters.search || filters.category || filters.status)

  function updateFilters(changes: Partial<InventoryFilters>) {
    setFilters((previous) => ({ ...previous, ...changes }))
    setPage(1)
  }

  const exportItems = () =>
    downloadCsv(
      demo ? 'aurevix-moratuwa-inventory-demo.csv' : 'branch-inventory.csv',
      inventoryCsvRows(filtered),
    )

  return (
    <div className="bm-inventory-page" aria-label="Branch Manager Inventory Dashboard">
      <header className="bmi-heading">
        <div>
          <BranchIcon name="inventory" size={15} />
          {branch}
          {demo && ' · Demo data'}
        </div>
        <h1>Branch Inventory</h1>
        <p>
          Monitor and manage product availability, stock levels and inventory movements across your
          assigned branch.
        </p>
      </header>
      <InventorySummary items={items} />
      <section className="bmi-card" aria-label="Branch inventory stock table">
        <div className="bmi-card-head">
          <div>
            <h2>Branch Inventory</h2>
            <p>Real-time stock availability and product information for your branch.</p>
          </div>
          <button
            type="button"
            className="bmi-button"
            disabled={!filtered.length}
            onClick={exportItems}
          >
            <DownloadIcon /> Export CSV
          </button>
        </div>
        {!demo && items.length < workspace.stocks.length && (
          <p role="alert">
            Stock records without product details are excluded from this view and export.
          </p>
        )}
        <div className="bmi-fields">
          <label>
            Search inventory
            <span className="bmi-search">
              <BranchIcon name="search" size={16} />
              <input
                type="search"
                placeholder="Search by product, SKU or category"
                value={filters.search}
                onChange={(event) => updateFilters({ search: event.target.value })}
              />
            </span>
          </label>
          <label>
            Category
            <select
              value={filters.category}
              onChange={(event) => updateFilters({ category: event.target.value })}
            >
              <option value="">All categories</option>
              {categories.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="bmi-strip">
          <span>Stock Status</span>
          <div role="group" aria-label="Stock status" className="bmi-tabs">
            <button
              type="button"
              aria-pressed={!filters.status}
              onClick={() => updateFilters({ status: '' })}
            >
              All
            </button>
            {Object.entries(stockLabels).map(([status, label]) => (
              <button
                type="button"
                key={status}
                aria-pressed={filters.status === status}
                onClick={() => updateFilters({ status })}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="bmi-clear"
            disabled={!hasFilters}
            onClick={() => updateFilters(initialFilters)}
          >
            Clear filters
          </button>
        </div>
        {rows.length ? (
          <InventoryTable
            label={branch + ' inventory'}
            items={rows}
            statusFilter={filters.status}
            onStatusClick={(status) =>
              updateFilters({ status: status === filters.status ? '' : status })
            }
            onItemClick={setDetailSku}
          />
        ) : (
          <p className="bmi-empty" role="status">
            {items.length
              ? 'No inventory items match these filters.'
              : 'No inventory records to display for this branch.'}
          </p>
        )}
        <footer className="bmi-footer">
          <span aria-live="polite">
            Showing {rows.length ? offset + 1 : 0}–{offset + rows.length} of {filtered.length} SKUs
          </span>
          <label>
            Rows per page
            <select
              value={size}
              onChange={(event) => {
                setSize(Number(event.target.value))
                setPage(1)
              }}
            >
              {[8, 12, 24].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <Pager
            page={current}
            pages={pages}
            label={`Page ${current} of ${pages}`}
            onChange={setPage}
          />
        </footer>
      </section>
      {selected && (
        <ProductDetails
          item={selected}
          product={demo ? undefined : productBySku(workspace, selected.sku)}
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
      <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
    </svg>
  )
}
