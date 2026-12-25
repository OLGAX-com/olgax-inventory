import { useState } from 'react'
import { ActivityHistory } from './ActivityHistory'
import { saveCsv } from '../data/portalData'
import { PageFrame, Panel, RequestTable, Status } from '../pages/Shared'
import { warehouseRequests } from './managerRecords'
import type { Entry, Workspace } from './branchApi'

type Save = (path: string, method: string, body: unknown) => Promise<boolean>
function displayName(data: Workspace, id: string | null) {
  return data.members.find((member) => member.id === id)?.name ?? 'Branch member'
}
export function RealManagerHistory({ data, save }: { data: Workspace; save: Save }) {
  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState('all')
  const [asOf] = useState(() => Date.now())
  const entries = data.entries.filter(
    (entry) => period === 'all' || Date.parse(entry.createdUtc) >= asOf - Number(period) * 86400000,
  )
  const requests = warehouseRequests(data, entries)
  const matches = (values: (string | null | undefined)[]) =>
    values.join(' ').toLowerCase().includes(query.toLowerCase())
  const removals = entries.filter(
    (entry) =>
      ['Damage', 'Expiry', 'Near expiry'].includes(entry.kind) &&
      ['Removed', 'Resolved'].includes(entry.status) &&
      matches([
        entry.id,
        entry.note,
        data.catalog.find((product) => product.id === entry.productSkuId)?.name,
        displayName(data, entry.actorId),
      ]),
  )
  const reports = entries.filter(
    (entry) =>
      entry.kind === 'Report export' &&
      matches([entry.id, entry.note, displayName(data, entry.actorId)]),
  )
  const download = async (entry: Entry) => {
    const report = entry.note.includes('Low stock')
      ? 'Low stock'
      : entry.note.includes('Movement')
        ? 'Movement'
        : entry.note.includes('Exceptions')
          ? 'Exceptions'
          : 'Inventory'
    const ok = await save('report-exports', 'POST', { report, format: 'CSV' })
    if (!ok) return
    const rows =
      report === 'Inventory' || report === 'Low stock'
        ? data.stocks
            .filter((stock) => report === 'Inventory' || stock.quantity <= stock.threshold)
            .map((stock) => {
              const item = data.catalog.find((product) => product.id === stock.skuId)
              return [
                item?.sku ?? '',
                item?.name ?? '',
                item?.category ?? '',
                stock.quantity,
                stock.threshold,
              ]
            })
        : entries
            .filter(
              (item) =>
                item.productSkuId &&
                (report === 'Movement'
                  ? item.kind === 'Count'
                  : ['Expiry', 'Damage', 'Near expiry'].includes(item.kind)),
            )
            .map((item) => [
              item.createdUtc,
              data.catalog.find((product) => product.id === item.productSkuId)?.sku ?? '',
              item.kind,
              item.quantity,
              item.status,
            ])
    const headings =
      report === 'Inventory' || report === 'Low stock'
        ? ['SKU', 'Product', 'Category', 'Quantity', 'Threshold']
        : ['Date', 'SKU', 'Activity', 'Quantity', 'Status']
    saveCsv(`branch-${report.toLowerCase().replaceAll(' ', '-')}.csv`, [
      headings,
      ...rows.map((row) =>
        row.map((value) =>
          typeof value === 'string' && /^\s*[=+@-]/.test(value) ? "'" + value : value,
        ),
      ),
    ])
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
          <option value="all">All dates</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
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
            matches([request.id, request.destination, ...request.items.map((item) => item.name)]),
          )}
          showControls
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
          <table className="bp-native-table">
            <thead>
              <tr>
                <th>Request / Requesting staff</th>
                <th>Item / Removal quantity</th>
                <th>Batch / Expiry date</th>
                <th>Reviewed by / Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {removals.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <b>{entry.id.slice(0, 8)}</b>
                    <small>{displayName(data, entry.actorId)}</small>
                  </td>
                  <td>
                    <b>
                      {data.catalog.find((product) => product.id === entry.productSkuId)?.name ??
                        'Unknown SKU'}{' '}
                      · {entry.quantity} units
                    </b>
                  </td>
                  <td>Unavailable</td>
                  <td>
                    {displayName(data, entry.reviewedById)}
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
            </tbody>
          </table>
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
          <table className="bp-native-table">
            <thead>
              <tr>
                <th>Report / Request ID</th>
                <th>Requested on</th>
                <th>Format</th>
                <th>Requested by</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <b>{entry.note.replace('[DEVELOPMENT SAMPLE] ', '')}</b>
                    <small>
                      {entry.id.slice(0, 8)} · {data.member.name}
                    </small>
                  </td>
                  <td>{new Date(entry.createdUtc).toLocaleString()}</td>
                  <td>{entry.note.split(' · ').at(-1) || 'Unavailable'}</td>
                  <td>{displayName(data, entry.actorId)}</td>
                  <td>
                    <button className="bp-secondary bp-small" onClick={() => void download(entry)}>
                      Download CSV
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!reports.length && <p>No report export requests are recorded.</p>}
        </div>
      </Panel>
    </PageFrame>
  )
}
