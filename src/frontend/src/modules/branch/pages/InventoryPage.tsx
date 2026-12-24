import { useMemo, useState } from 'react'
import { BranchHomeIcon } from '../components/BranchHomeIcon'
import { BranchIcon } from '../components/BranchIcon'
import { branchDisplayName } from '../components/branchDisplayName'
import {
  branchInventory, filterInventory, inventoryCsvRows, inventoryPage, statuses, stockCounts,
  type InventoryFilters, type InventoryItem, type StockStatus,
} from '../data/branchInventory'
import { demoBranch, demoInventory } from '../data/demoBranch'
import { saveCsv } from '../data/portalData'
import { ManagerDialog } from '../real/ManagerDialog'
import type { Workspace } from '../real/branchApi'
import '../styles/inventory.css'

const initialFilters: InventoryFilters = { search: '', category: '', status: '' }
const tones = { 'In Stock': 'green', 'Low Stock': 'amber', 'Out of Stock': 'red' } as const

function InventorySummary({ items }: { items: InventoryItem[] }) {
  const counts = useMemo(() => stockCounts(items), [items])
  const cards = [
    { label: 'Total Stock SKUs', value: items.length, tone: 'blue', note: 'SKUs recorded at this branch',
      icon: <BranchHomeIcon name="products" size={34} /> },
    { label: 'In Stock', value: counts['In Stock'], tone: 'green', note: 'Above the reorder level',
      icon: <BranchIcon name="inventory" size={24} /> },
    { label: 'Low Stock', value: counts['Low Stock'], tone: 'amber', note: 'At or below the reorder level',
      icon: <BranchIcon name="exceptions" size={24} /> },
    { label: 'Out of Stock', value: counts['Out of Stock'], tone: 'red', note: 'No units available',
      icon: <BranchHomeIcon name="out-stock" size={32} /> },
  ]
  return (
    <section aria-label="Branch stock summary" className="bmi-metrics">
      {cards.map(card => (
        <article className="bmi-metric" key={card.label} data-tone={card.tone}>
          <div><h2>{card.label}</h2><span aria-hidden="true">{card.icon}</span></div>
          <strong>{card.value}</strong>
          <small>{card.note}</small>
        </article>
      ))}
    </section>
  )
}

function StatusBadge({ status }: { status: StockStatus }) {
  return <span className="bmi-badge" data-tone={tones[status]}>{status}</span>
}

function units(quantity: number | null) {
  return quantity === null ? 'Not recorded' : quantity + (quantity === 1 ? ' unit' : ' units')
}

function ProductDetails({ item, close }: { item: InventoryItem; close: () => void }) {
  return (
    <ManagerDialog title="Product details" onClose={close}>
      <h3>{item.name}</h3>
      <dl>
        <div><dt>SKU</dt><dd>{item.sku}</dd></div>
        <div><dt>Category</dt><dd>{item.category}</dd></div>
        <div><dt>Barcode</dt><dd>{item.barcode || 'Not provided'}</dd></div>
        <div><dt>Current branch stock</dt><dd>{units(item.quantity)}</dd></div>
        <div><dt>Low-stock threshold</dt><dd>{units(item.threshold)}</dd></div>
        <div><dt>Stock status</dt><dd><StatusBadge status={item.stockStatus} /></dd></div>
      </dl>
    </ManagerDialog>
  )
}

export function InventoryPage({ workspace }: { workspace: Workspace | 'demo' }) {
  const demo = workspace === 'demo'
  const branch = demo ? demoBranch.name : branchDisplayName(workspace.member.name)
  const items = useMemo(() => workspace === 'demo' ? demoInventory : branchInventory(workspace), [workspace])
  const categories = useMemo(() => [...new Set(items.map(item => item.category))].sort(), [items])
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(8)
  const [detail, setDetail] = useState<string | null>(null)
  const selected = detail && items.find(item => item.id === detail)
  const filtered = useMemo(() => filterInventory(items, filters), [items, filters])
  const { current, pages, offset, rows } = inventoryPage(filtered, page, size)
  const hasFilters = Boolean(filters.search || filters.category || filters.status)

  function updateFilters(change: Partial<InventoryFilters>) {
    setFilters(previous => ({ ...previous, ...change }))
    setPage(1)
  }

  return (
    <div className="bm-inventory-page">
      <header className="bmi-heading">
        <div><BranchIcon name="inventory" size={15} />{branch}{demo && ' · Demo data'}</div>
        <h1>Branch Inventory</h1>
        <p>Monitor and manage product availability, stock levels and inventory movements across your assigned branch.</p>
      </header>
      <InventorySummary items={items} />
      <section className="bmi-card" aria-label="Branch inventory stock table">
        <div className="bmi-card-head">
          <div>
            <h2>Branch Inventory</h2>
            <p>Real-time stock availability and product information for your branch.</p>
          </div>
          <button type="button" className="bmi-button" disabled={!filtered.length}
            onClick={() => saveCsv(demo ? 'aurevix-moratuwa-inventory-demo.csv' : 'branch-inventory.csv', inventoryCsvRows(filtered))}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
            </svg>
            Export CSV
          </button>
        </div>
        {!demo && items.length < workspace.stocks.length && (
          <p role="alert">Some stock records are missing product details and are excluded from this view and export.</p>
        )}
        <div className="bmi-fields">
          <label>Search inventory
            <span className="bmi-search">
              <BranchIcon name="search" size={16} />
              <input type="search" placeholder="Search by product, SKU or category" value={filters.search}
                onChange={event => updateFilters({ search: event.target.value })} />
            </span>
          </label>
          <label>Category
            <select value={filters.category} onChange={event => updateFilters({ category: event.target.value })}>
              <option value="">All categories</option>
              {categories.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
        </div>
        <div className="bmi-strip">
          <span>Stock Status</span>
          <div role="group" aria-label="Stock status" className="bmi-tabs">
            <button type="button" aria-pressed={!filters.status} onClick={() => updateFilters({ status: '' })}>All</button>
            {statuses.map(status => (
              <button type="button" key={status} aria-pressed={filters.status === status}
                onClick={() => updateFilters({ status })}>{status}</button>
            ))}
          </div>
          <button type="button" className="bmi-clear" disabled={!hasFilters}
            onClick={() => updateFilters(initialFilters)}>Clear filters</button>
        </div>
        {rows.length ? (
          <div className="bmi-scroll" role="region" aria-label="Scrollable inventory" tabIndex={0}>
            <table aria-label={branch + ' inventory'}>
              <thead>
                <tr>
                  <th scope="col">Product / Category</th><th scope="col">SKU</th>
                  <th scope="col">Available Stock</th><th scope="col">Reorder Level</th>
                  <th scope="col">Stock Status</th><th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(item => (
                  <tr key={item.id}>
                    <td>
                      <button type="button" className="bmi-product" onClick={() => setDetail(item.id)}>{item.name}</button>
                      <small>{item.category}</small>
                    </td>
                    <td>{item.sku}</td>
                    <td><strong data-tone={tones[item.stockStatus]}>{units(item.quantity)}</strong></td>
                    <td>{units(item.threshold)}</td>
                    <td>
                      <button type="button" className="bmi-status" aria-pressed={filters.status === item.stockStatus}
                        aria-label={'Filter by ' + item.stockStatus}
                        onClick={() => updateFilters({ status: filters.status === item.stockStatus ? '' : item.stockStatus })}>
                        <StatusBadge status={item.stockStatus} />
                      </button>
                    </td>
                    <td>
                      <button type="button" className="bmi-eye" aria-label={'View details for ' + item.name}
                        title="View details" onClick={() => setDetail(item.id)}>
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="bmi-empty" role="status">
            {items.length ? 'No inventory items match these filters.' : 'No inventory records to display for this branch.'}
          </p>
        )}
        <footer className="bmi-footer">
          <span aria-live="polite">Showing {rows.length ? offset + 1 : 0}–{offset + rows.length} of {filtered.length} SKUs</span>
          <label>Rows per page
            <select value={size} onChange={event => { setSize(Number(event.target.value)); setPage(1) }}>
              {[8, 12, 24].map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <div>
            <button type="button" className="bmi-button" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
            <strong aria-current="page">{current}</strong> of {pages}
            <button type="button" className="bmi-button" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
          </div>
        </footer>
      </section>
      {selected && <ProductDetails item={selected} close={() => setDetail(null)} />}
    </div>
  )
}
