import { useMemo, useState } from 'react'
import { BranchIcon } from '../components/BranchIcon'
import { BranchOverview } from '../components/BranchOverview'
import type { Workspace } from '../real/branchApi'
import '../inventory.css'

/** Figma node 41:1300 — illustrative inventory, not a backend inventory API. */
type StockStatus = 'Available' | 'Low stock' | 'Out of stock'
export type InventoryItem = {
  name: string
  category: string
  sku: string
  status: StockStatus
  quantity: number
  notes: string
}

const sampleItems: InventoryItem[] = [
  { name: 'Milk', category: 'Dairy', sku: 'SKU-001', status: 'Low stock', quantity: 2, notes: 'Replenishment needed' },
  { name: 'Rice', category: 'Grains', sku: 'SKU-002', status: 'Available', quantity: 48, notes: '—' },
  { name: 'Sugar', category: 'Pantry', sku: 'SKU-003', status: 'Out of stock', quantity: 0, notes: 'Replenishment needed' },
  { name: 'Tea', category: 'Beverages', sku: 'SKU-004', status: 'Available', quantity: 12, notes: '—' },
  { name: 'Flour', category: 'Baking', sku: 'SKU-005', status: 'Low stock', quantity: 6, notes: 'Replenishment needed' },
  { name: 'Eggs', category: 'Dairy', sku: 'SKU-006', status: 'Available', quantity: 24, notes: '—' },
  { name: 'Oil', category: 'Pantry', sku: 'SKU-007', status: 'Out of stock', quantity: 0, notes: 'Replenishment needed' },
]

function DownloadIcon() {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M7 11h10M10 15h4" /></svg>
}

function exportCsv(items: InventoryItem[], filename:string) {
  const headings = ['Item', 'Category', 'SKU', 'Stock status', 'Branch stock (units)', 'Notes']
  // Quote each column to keep CSV valid if sample data contains commas or quotation marks.
  const escape = (value: string | number) => `"${String(value).replace(/^[\s]*[=+@-]/, m => "'"+m).replace(/"/g, '""')}"`
  const records = items.map(item => [item.name, item.category, item.sku, item.status, item.quantity, item.notes])
  const csv = '\uFEFF' + [headings, ...records].map(row => row.map(escape).join(',')).join('\r\n')
  const file = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function InventoryPage({items=sampleItems,branch,workspace}:{items?:InventoryItem[];branch?:string;workspace?:Workspace}={}) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StockStatus | null>(null)
  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return items.filter(item => {
      const matchesQuery = !query || [item.name, item.category, item.sku, item.status, item.notes]
        .some(value => value.toLocaleLowerCase().includes(query))
      return matchesQuery && (!status || item.status === status)
    })
  }, [search, status, items])

  return <div className="bm-home bm-inventory-page" aria-label="Branch Manager Inventory Dashboard">
    {(!branch||workspace) && <BranchOverview workspace={workspace} />}
    <section className="bm-inventory-card" aria-label="Branch inventory stock table">
      <div className="bm-inventory-toolbar">
        <div className="bm-inventory-heading"><h2>Branch inventory</h2><p>Item-level stock</p></div>
        <div className="bm-inventory-controls">
          <label className="bm-inventory-search">
            <BranchIcon name="search" size={20}/>
            <input aria-label="Search inventory items" placeholder="Search items..." type="search" value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          <select className="bm-inventory-location" aria-label="Branch location" value={branch??'Moratuwa Branch'} disabled>
            <option>{branch??'Moratuwa Branch'}</option>
          </select>
          <button className="bm-inventory-export" type="button" onClick={() => exportCsv(visibleItems,branch?'branch-inventory.csv':'aurevix-moratuwa-inventory-demo.csv')} title="Export currently displayed inventory rows as CSV">
            <DownloadIcon /> Export CSV
          </button>
        </div>
      </div>
      {status && <div className="bm-inventory-active-filter" role="status">Showing: {status}
        <button type="button" onClick={() => setStatus(null)}>Clear status filter <span aria-hidden="true">×</span></button>
      </div>}
      <div className="bm-inventory-table-scroll">
        <div className="bm-inventory-table" role="table" aria-label={(branch??'Moratuwa Branch demo')+' inventory'}>
          <div className="bm-inventory-columns" role="row">
            <span role="columnheader">Item / Category</span><span role="columnheader">SKU</span>
            <span role="columnheader">Stock status</span><span role="columnheader">Branch stock</span><span role="columnheader">Notes</span>
          </div>
          {visibleItems.map(item => <div className="bm-inventory-row" role="row" key={item.sku}>
            <span role="cell" className="bm-inventory-product"><strong>{item.name}</strong><small>{item.category}</small></span>
            <span role="cell" className="bm-inventory-sku">{item.sku}</span>
            <span role="cell"><button type="button" title={`Filter by ${item.status}`} onClick={() => setStatus(previous => previous === item.status ? null : item.status)}
              aria-pressed={status === item.status} className={`bm-inventory-status bm-inventory-status--${item.status.toLowerCase().replaceAll(' ', '-')}`}>{item.status}</button></span>
            <span role="cell" className={item.quantity === 0 ? 'bm-inventory-zero' : ''}>{item.quantity} units</span>
            <span role="cell" className={item.notes !== '—' ? 'bm-inventory-note-warning' : 'bm-inventory-note-empty'}>{item.notes}</span>
          </div>)}
          {visibleItems.length === 0 && <div className="bm-inventory-no-results" role="row"><span role="cell">No matching inventory items. <button type="button" onClick={() => {setSearch('');setStatus(null)}}>Clear filters</button></span></div>}
        </div>
      </div>
      <footer className="bm-inventory-footer"><span className="bm-inventory-green-dot" aria-hidden="true"/>
        {branch ? visibleItems.length+" items shown" : <>{visibleItems.length} sample {visibleItems.length === 1 ? 'item' : 'items'} shown · Summary covers 438 SKUs · Pending approval: 3 damaged items</>}
      </footer>
    </section>
  </div>
}
