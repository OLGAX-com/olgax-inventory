import { useState } from 'react'
import { matchesSearch } from '../../../utils/search'
import { RequestTable } from '../components/requests/RequestTable'
import { BranchTable, PageFrame, Panel } from '../components/ui/BranchUI'
import { memberName, productById } from '../services/branchViews'
import type { Entry, SaveBranchRecord, Workspace } from './branchApi'
import { warehouseRequests } from './managerRecords'
import { WarehouseRequest } from './WarehouseRequest'

export function RealManagerRequests({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const requests = warehouseRequests(data)
  const pending = requests.filter((request) => request.status === 'Pending').length
  return (
    <PageFrame
      workspace={data}
      title="Requests"
      subtitle="Request stock from the warehouse and track your branch's requests."
      tag={`${pending} pending requests`}
    >
      <WarehouseRequest data={data} save={save} />
      <Panel title="Sent requests" subtitle={`Warehouse request history for ${data.member.name}`}>
        <RequestTable requests={requests} live />
      </Panel>
      <StaffRequests data={data} save={save} />
    </PageFrame>
  )
}

function StaffRequests({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const [query, setQuery] = useState('')
  const requests = data.entries.filter((entry) => entry.kind === 'Request')
  const productName = (entry: Entry) => productById(data, entry.productSkuId)?.name
  const visible = requests.filter((entry) =>
    matchesSearch(query, [[entry.id, entry.note, productName(entry) ?? ''].join(' ')]),
  )
  const review = (entry: Entry, status: 'Approved' | 'Rejected') =>
    void save(`entries/${entry.id}`, 'PATCH', { status })
  return (
    <Panel
      title="Staff stock requests"
      subtitle="Shortage requests submitted by branch staff; review them from the Requests activity list."
    >
      <div className="bp-toolbar">
        <input
          type="search"
          aria-label="Search staff requests"
          placeholder="Search staff requests…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="bp-stats bp-stats--three">
        {['Pending', 'Approved', 'Rejected'].map((status) => (
          <article className="bp-stat" key={status}>
            <span>{status.toUpperCase()}</span>
            <strong>{requests.filter((entry) => entry.status === status).length}</strong>
            <small>Staff requests</small>
          </article>
        ))}
      </div>
      <div className="bp-table-scroll">
        <BranchTable
          columns={[
            'Request / Item',
            'Quantity',
            'Priority',
            'Submitted by',
            'Date',
            'Status / Action',
          ]}
        >
          {visible.map((entry) => (
            <tr key={entry.id}>
              <td>
                <b>
                  {entry.id.slice(0, 8)} · {productName(entry) ?? 'Unknown SKU'}
                </b>
                <small>{entry.note}</small>
              </td>
              <td>{entry.quantity} units</td>
              <td>{entry.priority ?? '—'}</td>
              <td>{memberName(data, entry.actorId)}</td>
              <td>{new Date(entry.createdUtc).toLocaleString()}</td>
              <td>
                {entry.status === 'Pending' ? (
                  <div className="bp-button-inline">
                    <button
                      className="bp-primary bp-small"
                      onClick={() => review(entry, 'Approved')}
                    >
                      Approve
                    </button>
                    <button
                      className="bp-secondary bp-small"
                      onClick={() => review(entry, 'Rejected')}
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  entry.status
                )}
              </td>
            </tr>
          ))}
        </BranchTable>
        {!visible.length && <p>No staff requests match the current search.</p>}
      </div>
    </Panel>
  )
}
