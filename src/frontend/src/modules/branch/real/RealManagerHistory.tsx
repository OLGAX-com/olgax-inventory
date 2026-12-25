import { useState } from 'react'
import { downloadCsv } from '../../../utils/csv'
import { matchesSearch } from '../../../utils/search'
import { RequestTable } from '../components/requests/RequestTable'
import { BranchTable, PageFrame, Panel, Status } from '../components/ui/BranchUI'
import { branchReport, reportFromNote } from '../services/branchReports'
import { isException, isWithinDays, reportPeriods } from '../services/branchRules'
import { memberName, productById } from '../services/branchViews'
import { ActivityHistory } from './ActivityHistory'
import type { Entry, SaveBranchRecord, Workspace } from './branchApi'
import { warehouseRequests } from './managerRecords'

const allDates = 'all'
const sampleMark = '[DEVELOPMENT SAMPLE] '

export function RealManagerHistory({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState(allDates)
  const [openedAt] = useState(() => Date.now())

  const entries = data.entries.filter(
    (entry) => period === allDates || isWithinDays(entry.createdUtc, Number(period), openedAt),
  )
  const isFound = (...values: string[]) => matchesSearch(query, [values.join(' ')])
  const productName = (entry: Entry) => productById(data, entry.productSkuId)?.name

  const requests = warehouseRequests(data, entries)
  const removals = entries.filter(
    (entry) =>
      isException(entry) &&
      ['Removed', 'Resolved'].includes(entry.status) &&
      isFound(entry.id, entry.note, productName(entry) ?? '', memberName(data, entry.actorId)),
  )
  const reports = entries.filter(
    (entry) =>
      entry.kind === 'Report export' &&
      isFound(entry.id, entry.note, memberName(data, entry.actorId)),
  )

  async function download(entry: Entry) {
    const report = reportFromNote(entry.note)
    if (!(await save('report-exports', 'POST', { report, format: 'CSV' }))) return
    const { columns, rows } = branchReport(report, data, entries)
    downloadCsv(`branch-${report.toLowerCase().replaceAll(' ', '-')}.csv`, [columns, ...rows])
  }

  return (
    <PageFrame
      workspace={data}
      title="History"
      subtitle="Track warehouse requests, approved exception decisions and report downloads."
      tag={data.member.name}
    >
      <div className="bp-history-search">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search ID, item, staff or report..."
          aria-label="Search branch history"
        />
        <select
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          aria-label="Date filter"
        >
          <option value={allDates}>All dates</option>
          {reportPeriods.map((days) => (
            <option value={days} key={days}>
              Last {days} days
            </option>
          ))}
        </select>
        <span>Live branch records</span>
      </div>
      <ActivityHistory query={query} data={data} entries={entries} />
      <Panel
        title="Warehouse request history"
        subtitle={`Requests sent by ${data.member.fullName ?? 'branch members'} to an active warehouse`}
        action={<span className="bp-pill">{requests.length} requests</span>}
      >
        <RequestTable
          requests={requests.filter((request) =>
            isFound(request.id, request.destination, ...request.items.map((item) => item.name)),
          )}
          live
        />
        {!requests.length && (
          <p className="bp-empty-inline">No warehouse request history is recorded.</p>
        )}
      </Panel>
      <Panel
        title="Approved expired-item removals"
        subtitle="Only reviewed exception entries are shown; batch and expiry dates are unavailable in the current schema."
        action={<span className="bp-pill">{removals.length} reviewed</span>}
      >
        <div className="bp-table-scroll">
          <BranchTable
            columns={[
              'Request / Requesting staff',
              'Item / Removal quantity',
              'Batch / Expiry date',
              'Reviewed by / Date',
              'Status',
            ]}
          >
            {removals.map((entry) => (
              <tr key={entry.id}>
                <td>
                  <b>{entry.id.slice(0, 8)}</b>
                  <small>{memberName(data, entry.actorId)}</small>
                </td>
                <td>
                  <b>
                    {productName(entry) ?? 'Unknown SKU'} · {entry.quantity} units
                  </b>
                </td>
                <td>Unavailable</td>
                <td>
                  {memberName(data, entry.reviewedById)}
                  <small>
                    {entry.reviewedUtc
                      ? new Date(entry.reviewedUtc).toLocaleString()
                      : 'Unavailable'}
                  </small>
                </td>
                <td>
                  <Status status={entry.status} />
                </td>
              </tr>
            ))}
          </BranchTable>
          {!removals.length && <p>No reviewed exception removals are recorded.</p>}
        </div>
        <p className="bp-info">
          Review decisions are persisted. Physical stock changes are recorded only for approved
          removals marked Removed.
        </p>
      </Panel>
      <Panel
        title="Stock report downloads"
        subtitle="Export requests are persisted; CSV files are generated from current API data when downloaded."
        action={<span className="bp-pill">{reports.length} export requests</span>}
      >
        <div className="bp-table-scroll">
          <BranchTable
            columns={['Report / Request ID', 'Requested on', 'Format', 'Requested by', 'Action']}
          >
            {reports.map((entry) => (
              <tr key={entry.id}>
                <td>
                  <b>{entry.note.replace(sampleMark, '')}</b>
                  <small>
                    {entry.id.slice(0, 8)} · {data.member.name}
                  </small>
                </td>
                <td>{new Date(entry.createdUtc).toLocaleString()}</td>
                <td>{entry.note.split(' · ').at(-1) || 'Unavailable'}</td>
                <td>{memberName(data, entry.actorId)}</td>
                <td>
                  <button className="bp-secondary bp-small" onClick={() => void download(entry)}>
                    Download CSV
                  </button>
                </td>
              </tr>
            ))}
          </BranchTable>
          {!reports.length && <p>No report export requests are recorded.</p>}
        </div>
      </Panel>
    </PageFrame>
  )
}
