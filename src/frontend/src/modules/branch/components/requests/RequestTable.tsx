import { useState } from 'react'
import { matchesSearch } from '../../../../utils/search'
import type { StockRequest } from '../../types/branchTypes'
import { Status } from '../ui/BranchUI'

type RequestRecord = Omit<StockRequest, 'status'> & { status: string }

const rowsPerPage = 5
const mainStatuses = ['Pending', 'Approved', 'Rejected']

const demoActivity: Record<string, string> = {
  Pending: 'Awaiting warehouse review',
  Approved: 'Approved by warehouse',
  Rejected: 'Rejected — review requested quantities',
}

/** The live table can contain more statuses than the sample data, for example Completed. */
export function RequestTable({
  requests,
  live = false,
}: {
  requests: RequestRecord[]
  live?: boolean
}) {
  const [status, setStatus] = useState('All')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<string | null>(requests[0]?.id ?? null)
  const [page, setPage] = useState(1)

  const tabs = [...new Set(['All', ...mainStatuses, ...requests.map((request) => request.status)])]
  const countOf = (tab: string) =>
    tab === 'All' ? requests.length : requests.filter((request) => request.status === tab).length
  const filtered = requests.filter(
    (request) =>
      (status === 'All' || request.status === status) &&
      matchesSearch(search, [
        [
          request.id,
          ...(live ? [request.destination, request.actor] : []),
          ...request.items.map((item) => item.name),
        ].join(' '),
      ]),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / rowsPerPage))
  // A refresh can return fewer requests while a later page is open.
  const current = Math.min(page, pages)
  const start = (current - 1) * rowsPerPage
  const visible = filtered.slice(start, start + rowsPerPage)

  return (
    <>
      <div className="bp-request-filters">
        <div className="bp-tabs">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              className={status === tab ? 'is-active' : ''}
              onClick={() => {
                setStatus(tab)
                setPage(1)
              }}
            >
              {tab === 'All' ? 'All requests' : tab}{' '}
              <small>{String(countOf(tab)).padStart(2, '0')}</small>
            </button>
          ))}
        </div>
        <input
          value={search}
          type="search"
          placeholder="Search request ID or item..."
          aria-label="Search requests"
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
        />
      </div>
      <div className="bp-table-scroll">
        <div className="bp-request-table">
          <div className="bp-request-cols">
            <span>Request ID / Destination</span>
            <span>Sent on</span>
            <span>Requested items</span>
            <span>Total quantity</span>
            <span>Status</span>
            <span />
          </div>
          {visible.map((request) => (
            <RequestRow
              key={request.id}
              request={request}
              destination={live ? request.destination : 'To warehouse'}
              activity={live ? request.status : demoActivity[request.status]}
              expanded={expanded === request.id}
              onToggle={() => setExpanded(expanded === request.id ? null : request.id)}
            />
          ))}
          {!visible.length && (
            <div className="bp-empty-inline">No requests match the selected filters.</div>
          )}
        </div>
      </div>
      <div className="bp-table-footer">
        <span>
          Showing {visible.length ? start + 1 : 0}–{start + visible.length} of {filtered.length}{' '}
          requests
        </span>
        <div>
          <button disabled={current === 1} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <b>
            {current} / {pages}
          </b>
          <button disabled={current === pages} onClick={() => setPage(current + 1)}>
            Next →
          </button>
        </div>
      </div>
    </>
  )
}

function RequestRow({
  request,
  destination,
  activity,
  expanded,
  onToggle,
}: {
  request: RequestRecord
  destination: string
  activity: string
  expanded: boolean
  onToggle: () => void
}) {
  const units = request.items.reduce((sum, item) => sum + item.quantity, 0)
  return (
    <div>
      <button
        type="button"
        className={`bp-request-row ${expanded ? 'is-expanded' : ''}`}
        onClick={onToggle}
        aria-expanded={expanded}
      >
        <span className="bp-request-name">
          <b className="bp-cube">⬡</b>
          <span>
            <strong>{request.id}</strong>
            <small>{destination}</small>
          </span>
        </span>
        <span>{request.date}</span>
        <span>
          <strong>{request.items.map((item) => item.name).join(', ')}</strong>
          <small>
            {request.items.length} {request.items.length === 1 ? 'item' : 'items'}
          </small>
        </span>
        <span>{units} units</span>
        <Status status={request.status} />
        <b>{expanded ? '⌃' : '⌄'}</b>
      </button>
      {expanded && (
        <div className="bp-request-expand">
          <div>
            <strong>{request.id} · Item details</strong>
            {request.items.map((item) => (
              <p key={item.sku}>
                {item.sku} · {item.name}
                <span>{item.quantity} units</span>
              </p>
            ))}
          </div>
          <div>
            <strong>Request activity</strong>
            <p className="bp-color-green">
              ✓ Sent by {request.actor} · {request.date}
            </p>
            <p>{activity}</p>
          </div>
        </div>
      )}
    </div>
  )
}
