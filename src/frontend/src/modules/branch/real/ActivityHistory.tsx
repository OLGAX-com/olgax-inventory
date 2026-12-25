import { useState } from 'react'
import { Pager, Panel, Status } from '../components/ui/BranchUI'
import { memberName, productById } from '../services/branchViews'
import type { Entry, Workspace } from './branchApi'
import { activityMatches } from './managerRecords'

const rowsPerPage = 8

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
  const matches = entries.filter(
    (entry) => activityMatches(entry, data, query) && (!status || status === entry.status),
  )
  const pages = Math.max(1, Math.ceil(matches.length / rowsPerPage))
  const current = Math.min(page, pages)
  const statuses = data.entries
    .filter((entry) => entry.kind !== 'Message')
    .map((entry) => entry.status)
  return (
    <Panel
      title="Branch activity"
      action={
        <select
          aria-label="Activity status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value)
            setPage(1)
          }}
        >
          <option value="">All statuses</option>
          {[...new Set(statuses)].sort().map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      }
    >
      {matches.slice((current - 1) * rowsPerPage, current * rowsPerPage).map((entry) => (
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
            {memberName(data, entry.actorId)} · {entry.id}
          </small>
          {entry.productSkuId && (
            <p>
              {productById(data, entry.productSkuId)?.name ?? 'Unavailable item'} · {entry.quantity}{' '}
              units
            </p>
          )}
        </details>
      ))}
      {!matches.length && <p className="bp-empty-inline">No matching activity.</p>}
      {pages > 1 && (
        <Pager page={current} pages={pages} label={`${current} / ${pages}`} onChange={setPage} />
      )}
    </Panel>
  )
}
