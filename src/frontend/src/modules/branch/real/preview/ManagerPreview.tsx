import { useState } from 'react'
import { Panel } from '../../components/ui/BranchUI'
import { deliveries, lots, receiptTotals, shifts } from './fulfilment'

type ExampleTable = { title: string; headers: string[]; rows: string[][]; filterColumn?: number }
const lotTable: ExampleTable = {
  title: 'Lot availability',
  headers: ['Lot', 'Item', 'SKU', 'Units', 'Stock status', 'Best before'],
  filterColumn: 4,
  rows: lots.map((lot) => [
    lot.lot,
    lot.name,
    lot.sku,
    String(lot.units),
    lot.stock,
    lot.bestBefore,
  ]),
}
const dispatchTable: ExampleTable = {
  title: 'Warehouse fulfilment',
  headers: ['Request', 'Item', 'Lot', 'Requested units', 'Stage', 'Date'],
  filterColumn: 4,
  rows: deliveries.map((row) => [
    row.reference,
    row.product,
    row.lot,
    String(row.requested),
    row.status,
    row.day,
  ]),
}
const panels: Record<string, ExampleTable> = {
  inventory: lotTable,
  requests: dispatchTable,
  history: { ...dispatchTable, title: 'Warehouse fulfilment history' },
  exceptions: {
    ...lotTable,
    title: 'Lots due for expiry review',
    rows: lotTable.rows.filter((row) => Number(row[3]) > 0 && row[5] <= '2027-01-14'),
  },
  staff: {
    title: 'Shift coverage',
    headers: ['Assignment', 'Shift', 'Team', 'Planned staff'],
    rows: shifts,
  },
}

const rowsPerPage = 5

function ExampleRows({ table }: { table: ExampleTable }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const column = table.filterColumn
  const options = column === undefined ? [] : [...new Set(table.rows.map((row) => row[column]))]
  const matches = table.rows.filter(
    (row) =>
      row.join(' ').toLowerCase().includes(query.trim().toLowerCase()) &&
      (!filter || column === undefined || row[column] === filter),
  )
  return (
    <>
      <div className="bp-toolbar">
        <input
          type="search"
          aria-label={'Search ' + table.title}
          placeholder="Search records…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(0)
          }}
        />
        {options.length > 0 && (
          <select
            aria-label={'Filter ' + table.title}
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setPage(0)
            }}
          >
            <option value="">All statuses</option>
            {options.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        )}
      </div>
      <div className="bp-table-scroll">
        <table className="bp-native-table">
          <thead>
            <tr>
              {table.headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matches.slice(page * rowsPerPage, (page + 1) * rowsPerPage).map((row) => (
              <tr key={row[0]}>
                {row.map((value, i) => (
                  <td key={i}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!matches.length && <p className="bp-empty-inline">No matching examples.</p>}
      <div className="bp-table-footer">
        <span>{matches.length} records</span>
        <div>
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>
            {page + 1} / {Math.max(1, Math.ceil(matches.length / rowsPerPage))}
          </span>
          <button
            disabled={(page + 1) * rowsPerPage >= matches.length}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </>
  )
}

export default function ManagerPreview({ page }: { page: string }) {
  if (page === 'notifications') {
    const latest = deliveries.filter((row) => row.status === 'Completed').at(-1)
    return latest ? (
      <article className="bm-np-card bm-np-card--request">
        <div className="bm-np-card-text">
          <h3>Warehouse delivery · Preview data</h3>
          <p>
            {latest.reference} · {latest.requested} units of {latest.product} received
          </p>
          <time>{latest.day}</time>
        </div>
      </article>
    ) : null
  }
  const table = panels[page]
  if (!table && page !== 'home' && page !== 'reports') return null
  const totals = receiptTotals()
  const maximum = Math.max(1, ...totals.map((row) => row.requested))
  return (
    <div className="bm-pages bm-preview-panel">
      <Panel
        title={table?.title ?? 'Warehouse receipts'}
        subtitle="Fictional distribution branch · December 2026"
        action={<span className="bp-pill">Preview data</span>}
      >
        {table ? (
          <ExampleRows key={page} table={table} />
        ) : (
          <>
            <div className="bp-key">
              <span>■ Requested</span>
              <span>■ Received</span>
            </div>
            <div className="bp-bar-chart" aria-label="Example requested and received units">
              {totals.map((row) => (
                <div className="bp-bar-group" key={row.day}>
                  <div className="bp-bars">
                    <div
                      className="bp-bar bp-bar-in"
                      style={{ height: (row.requested / maximum) * 100 + '%' }}
                      title={row.requested + ' requested'}
                    />
                    <div
                      className="bp-bar bp-bar-out"
                      style={{ height: (row.received / maximum) * 100 + '%' }}
                      title={row.received + ' received'}
                    />
                  </div>
                  <small>{row.day.slice(-2)} Dec</small>
                  <small>
                    {row.requested} / {row.received}
                  </small>
                </div>
              ))}
            </div>
          </>
        )}
      </Panel>
    </div>
  )
}
