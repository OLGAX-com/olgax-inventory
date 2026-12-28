import { useMemo, useState } from 'react'
import { priorities } from '../../branch-staff/services/staffRules'
import { BranchIcon } from '../components/BranchIcon'
import { RequestDetails, RequestStatus } from '../components/requests/RequestDetails'
import { Pager } from '../components/ui/BranchUI'
import { inventoryPage } from '../services/inventory'
import {
  emptyFilters,
  filterRequests,
  requestRows,
  requestStatuses,
  requestTime,
  requestTotals,
  requestTypes,
} from '../services/requests'
import type { LoadProducts, SaveBranchRecord, Workspace } from './branchApi'
import { WarehouseRequest } from './WarehouseRequest'
import '../styles/inventory.css'
import '../styles/requests.css'

const cards = [
  ['Total', 'requests', 'blue', 'All branch requests'],
  ['Pending', 'history', 'amber', 'Awaiting review'],
  ['Approved', 'reports', 'green', 'Approval granted'],
  ['Rejected', 'exceptions', 'red', 'Review the reason'],
  ['Fulfilled', 'inventory', 'green', 'Dispatched in full'],
] as const

const selects = [
  ['type', 'Request type', requestTypes],
  ['status', 'Status', requestStatuses],
  ['priority', 'Priority', priorities],
] as const

export function RealManagerRequests({
  data,
  loadProducts,
  save,
  error,
}: {
  data: Workspace
  save: SaveBranchRecord
  loadProducts: LoadProducts
  error?: string
}) {
  const [selected, setSelected] = useState('')
  const [filters, setFilters] = useState(emptyFilters)
  const [size, setSize] = useState(8)
  const [page, setPage] = useState(1)
  const requests = useMemo(() => requestRows(data), [data])
  const totals = requestTotals(requests)
  const filtered = filterRequests(requests, filters)
  const { rows, current, pages, offset } = inventoryPage(filtered, page, size)
  const detail = requests.find((row) => row.id === selected)
  function change(patch: Partial<typeof emptyFilters>) {
    setFilters((previous) => ({ ...previous, ...patch }))
    setPage(1)
  }
  return (
    <div className="bm-inventory-page bm-requests-page">
      <header className="bmi-heading">
        <div>
          <BranchIcon name="requests" size={15} />
          {data.member.name}
        </div>
        <h1>Requests</h1>
        <p>Review staff shortages and track stock requests sent to the central warehouse.</p>
      </header>
      <section className="bmi-metrics" aria-label="Request summary">
        {cards.map(([label, icon, tone, hint]) => (
          <article key={label} className="bmi-metric" data-tone={tone}>
            <div>
              <h2>{label} Requests</h2>
              <span aria-hidden="true">
                <BranchIcon name={icon} size={23} />
              </span>
            </div>
            <strong>{totals[label]}</strong>
            <small>{hint}</small>
          </article>
        ))}
      </section>
      <section className="bmi-card" aria-label="Branch requests">
        <div className="bmi-card-head">
          <div>
            <h2>Branch requests</h2>
            <p>Staff stock requests and warehouse replenishments for {data.member.name}.</p>
          </div>
          <WarehouseRequest loadProducts={loadProducts} data={data} save={save} error={error} />
        </div>
        <div className="bmi-fields">
          <label>
            Search requests
            <span className="bmi-search">
              <BranchIcon name="search" size={16} />
              <input
                type="search"
                placeholder="ID, product, SKU or requester"
                value={filters.query}
                onChange={(event) => change({ query: event.target.value })}
              />
            </span>
          </label>
          {selects.map(([field, label, options]) => (
            <label key={field}>
              {label}
              <select
                aria-label={label}
                value={filters[field]}
                onChange={(event) => change({ [field]: event.target.value })}
              >
                <option value="">All</option>
                {options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Request date
            <input
              type="date"
              value={filters.date}
              onChange={(event) => change({ date: event.target.value })}
            />
          </label>
        </div>
        <div className="bmi-strip">
          <span>Dates and times in Sri Lanka time</span>
          <button type="button" className="bmi-clear" onClick={() => change(emptyFilters)}>
            Clear filters
          </button>
        </div>
        {rows.length ? (
          <div className="bmi-scroll" role="region" aria-label="Request list" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {[
                    'Request ID',
                    'Request title',
                    'Request type',
                    'Requested by',
                    'Request date',
                    'Priority',
                    'Current status',
                    'Last updated',
                    'Actions',
                  ].map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td title={row.id}>
                      {row.id.slice(0, 8)}
                      {row.code && <small>{row.code}</small>}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="bmi-product"
                        onClick={() => setSelected(row.id)}
                      >
                        {row.title}
                      </button>
                      <small>
                        {row.lines.length === 1 ? row.lines[0].sku : row.lines.length + ' products'}
                      </small>
                    </td>
                    <td>{row.type}</td>
                    <td>{row.owner}</td>
                    <td>{requestTime(row.created)}</td>
                    <td>
                      <strong
                        data-tone={
                          row.priority === 'High'
                            ? 'red'
                            : row.priority === 'Medium'
                              ? 'amber'
                              : 'blue'
                        }
                      >
                        {row.priority}
                      </strong>
                    </td>
                    <td>
                      <RequestStatus value={row.status} />
                    </td>
                    <td>{requestTime(row.updated)}</td>
                    <td>
                      <button
                        type="button"
                        className="bmi-button"
                        aria-label={'View details for ' + row.title}
                        onClick={() => setSelected(row.id)}
                      >
                        {row.staff && row.status === 'Pending' ? 'Review' : 'View details'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p role="status" className="bmi-empty">
            {requests.length
              ? 'No requests match these filters.'
              : 'No requests have been submitted for this branch yet.'}
          </p>
        )}
        <footer className="bmi-footer">
          <span aria-live="polite">
            Showing {rows.length ? offset + 1 : 0}–{offset + rows.length} of {filtered.length}{' '}
            requests
          </span>
          <label>
            Rows per page
            <select
              aria-label="Rows per page"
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
      {detail && (
        <RequestDetails
          key={detail.id}
          row={detail}
          branch={data.member}
          save={save}
          error={error}
          onClose={() => setSelected('')}
        />
      )}
    </div>
  )
}
