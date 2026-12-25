import { useState } from 'react'
import type { Entry, Workspace } from './branchApi'
import { Panel, Status } from '../pages/Shared'
import { activityMatches } from './managerRecords'

export function ActivityHistory({
  data,
  entries,
  query,
}: {
  data: Workspace
  entries: Entry[]
  query: string
}) {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const records = entries.filter((entry) => activityMatches(entry, data, query))
  const matches = records.filter((entry) => !status || status === entry.status)
  const pages = Math.max(1, Math.ceil(matches.length / 8))
  const current = Math.min(page, pages)
  return (
    <Panel
      title="Branch activity"
      action={
        <select
          aria-label="Activity status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All statuses</option>
          {[...new Set(data.entries.filter((e) => e.kind !== 'Message').map((e) => e.status))]
            .sort()
            .map((value) => (
              <option key={value}>{value}</option>
            ))}
        </select>
      }
    >
      {matches.slice((current - 1) * 8, current * 8).map((entry) => (
        <details key={entry.id} className="bm-activity-detail">
          <summary>
            <span>
              <b>{entry.kind}</b>
              <small>{new Date(entry.createdUtc).toLocaleString()}</small>
            </span>
            <Status status={entry.status} />
          </summary>
          <p>{entry.note || 'No notes recorded.'}</p>
          <small>
            {data.members.find((m) => m.id === entry.actorId)?.name ?? 'Branch member'} · {entry.id}
          </small>
          {entry.productSkuId && (
            <p>
              {data.catalog.find((p) => p.id === entry.productSkuId)?.name ?? 'Unavailable item'} ·{' '}
              {entry.quantity} units
            </p>
          )}
        </details>
      ))}
      {!matches.length && <p className="bp-empty-inline">No matching activity.</p>}
      {pages > 1 && (
        <div className="bp-table-footer">
          <span>
            {current} / {pages}
          </span>
          <div>
            <button disabled={current === 1} onClick={() => setPage(current - 1)}>
              Previous
            </button>
            <button disabled={current === pages} onClick={() => setPage(current + 1)}>
              Next
            </button>
          </div>
        </div>
      )}
    </Panel>
  )
}
