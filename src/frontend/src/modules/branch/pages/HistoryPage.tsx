import { useState } from 'react'
import { downloadCsv } from '../../../utils/csv'
import { matchesSearch } from '../../../utils/search'
import { RequestTable } from '../components/requests/RequestTable'
import { BranchTable, PageFrame, Panel } from '../components/ui/BranchUI'
import { useBranchDemo } from '../data/branchDemoStore'
import { demoDownloads, demoRemovals } from '../data/demo/history'

const allDates = 'all'
const sampleDays = ['20 Oct', '19 Oct', '18 Oct']

export function HistoryPage() {
  const { requests } = useBranchDemo()
  const [query, setQuery] = useState('')
  const [day, setDay] = useState(allDates)
  const isFound = (...values: string[]) => matchesSearch(query, [values.join(' ')])
  const visibleRequests = requests.filter(
    (request) =>
      isFound(request.id, ...request.items.map((item) => item.name)) &&
      (day === allDates || request.date.includes(day)),
  )
  return (
    <PageFrame
      title="History"
      subtitle="Track warehouse requests, approved expiry removals and stock report downloads."
      tag="Moratuwa Branch · BR_001"
    >
      <div className="bp-history-search">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search ID, item, staff or report..."
          aria-label="Search request history"
        />
        <select
          value={day}
          onChange={(event) => setDay(event.target.value)}
          aria-label="Date filter"
        >
          <option value={allDates}>All dates</option>
          {sampleDays.map((sampleDay) => (
            <option value={sampleDay} key={sampleDay}>
              {sampleDay} 2026
            </option>
          ))}
        </select>
        <span>All three histories shown below</span>
      </div>
      <Panel
        title="Warehouse request history"
        subtitle="Requests sent by Sandeepa Dilmina to the warehouse"
        action={<span className="bp-pill">{visibleRequests.length} requests</span>}
      >
        <RequestTable requests={visibleRequests} />
      </Panel>
      <Panel
        title="Approved expired-item removals"
        subtitle="Illustrative staff requests accepted by the branch manager"
        action={<span className="bp-pill">3 approvals · 8 units</span>}
      >
        <div className="bp-table-scroll">
          <BranchTable
            columns={[
              'Request / Requesting staff',
              'Item / Removal quantity',
              'Expiry date',
              'Approved by / Approval date',
              'Request status',
            ]}
          >
            {demoRemovals
              .filter((removal) => isFound(removal.id, removal.name, removal.staff))
              .map((removal) => (
                <tr key={removal.id}>
                  <td>
                    <b className="bp-blue">⬡ {removal.id}</b>
                    <small>{removal.staff}</small>
                  </td>
                  <td>
                    <b>
                      {removal.name} · {removal.amount}
                    </b>
                    <small>Expired before approval</small>
                  </td>
                  <td>{removal.expiry}</td>
                  <td>
                    {removal.approved}
                    <small>{removal.date}</small>
                  </td>
                  <td>
                    <span className="bp-status bp-status--approved">● Approved</span>
                  </td>
                </tr>
              ))}
          </BranchTable>
        </div>
        <p className="bp-info">
          ⓘ Approval history only. A completed inventory adjustment or disposal is not confirmed by
          these records.
        </p>
      </Panel>
      <Panel
        title="Stock report downloads"
        subtitle="Illustrative download log for branch stock reports"
        action={<span className="bp-pill">3 downloads</span>}
      >
        <div className="bp-table-scroll">
          <BranchTable
            columns={['Report / Report ID', 'Downloaded on', 'Format', 'Downloaded by', 'Action']}
          >
            {demoDownloads
              .filter((download) => isFound(download.name, download.id))
              .map((download) => (
                <tr key={download.id}>
                  <td>
                    <b>▤ {download.name}</b>
                    <small>{download.id} · Moratuwa Branch</small>
                  </td>
                  <td>{download.date}</td>
                  <td>
                    <span className="bp-pill">{download.type}</span>
                  </td>
                  <td>
                    Sandeepa Dilmina<small>Branch Manager</small>
                  </td>
                  <td>
                    <button
                      className="bp-secondary bp-small"
                      onClick={() =>
                        downloadCsv(`${download.id}.csv`, [
                          ['Report', download.name],
                          ['Downloaded by', 'Sandeepa Dilmina'],
                          ['Type', download.type],
                        ])
                      }
                    >
                      Download sample
                    </button>
                  </td>
                </tr>
              ))}
          </BranchTable>
        </div>
      </Panel>
    </PageFrame>
  )
}
