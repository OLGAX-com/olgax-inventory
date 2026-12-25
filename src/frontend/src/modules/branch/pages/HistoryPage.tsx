import { useMemo, useState } from 'react'
import { saveCsv } from '../data/portalData'
import { useBranchDemo } from '../data/branchDemoStore'
import { PageFrame, Panel, RequestTable } from './Shared'
const removals = [
  {
    id: 'EXP-0103',
    name: 'Milk',
    staff: 'Nethmi Perera',
    amount: '2 units',
    expiry: '19 Oct 2026',
    approved: 'Sandeepa Dilmina',
    date: '20 Oct 2026 · 08:40',
  },
  {
    id: 'EXP-0102',
    name: 'Eggs',
    staff: 'Kasun Fernando',
    amount: '4 units',
    expiry: '18 Oct 2026',
    approved: 'Sandeepa Dilmina',
    date: '19 Oct 2026 · 11:10',
  },
  {
    id: 'EXC-0101',
    name: 'Flour',
    staff: 'Tharushi Silva',
    amount: '2 units',
    expiry: '16 Oct 2026',
    approved: 'Sandeepa Dilmina',
    date: '17 Oct 2026 · 09:20',
  },
]
const downloads = [
  { id: 'RPT-0046', name: 'Branch stock snapshot', date: '20 Oct 2026 · 08:15', type: 'CSV' },
  { id: 'RPT-0045', name: 'Low & out-of-stock report', date: '19 Oct 2026 · 16:45', type: 'PDF' },
  { id: 'RPT-0044', name: 'Branch stock snapshot', date: '16 Oct 2026 · 17:30', type: 'CSV' },
]
export function HistoryPage() {
  const { requests } = useBranchDemo()
  const [query, setQuery] = useState(''),
    [period, setPeriod] = useState('all')
  const filtered = useMemo(
    () =>
      requests.filter(
        (r) =>
          [r.id, ...r.items.map((i) => i.name)]
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          (period === 'all' || r.date.includes(period)),
      ),
    [requests, query, period],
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
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search ID, item, staff or report..."
          aria-label="Search request history"
        />
        <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Date filter">
          <option value="all">All dates</option>
          <option value="20 Oct">20 Oct 2026</option>
          <option value="19 Oct">19 Oct 2026</option>
          <option value="18 Oct">18 Oct 2026</option>
        </select>
        <span>All three histories shown below</span>
      </div>
      <Panel
        title="Warehouse request history"
        subtitle="Requests sent by Sandeepa Dilmina to the warehouse"
        action={<span className="bp-pill">{filtered.length} requests</span>}
      >
        <RequestTable requests={filtered} showControls />
      </Panel>
      <Panel
        title="Approved expired-item removals"
        subtitle="Illustrative staff requests accepted by the branch manager"
        action={<span className="bp-pill">3 approvals · 8 units</span>}
      >
        <div className="bp-table-scroll">
          <table className="bp-native-table">
            <thead>
              <tr>
                <th>Request / Requesting staff</th>
                <th>Item / Removal quantity</th>
                <th>Expiry date</th>
                <th>Approved by / Approval date</th>
                <th>Request status</th>
              </tr>
            </thead>
            <tbody>
              {removals
                .filter((x) =>
                  [x.id, x.name, x.staff].join(' ').toLowerCase().includes(query.toLowerCase()),
                )
                .map((x) => (
                  <tr key={x.id}>
                    <td>
                      <b className="bp-blue">⬡ {x.id}</b>
                      <small>{x.staff}</small>
                    </td>
                    <td>
                      <b>
                        {x.name} · {x.amount}
                      </b>
                      <small>Expired before approval</small>
                    </td>
                    <td>{x.expiry}</td>
                    <td>
                      {x.approved}
                      <small>{x.date}</small>
                    </td>
                    <td>
                      <span className="bp-status bp-status--approved">● Approved</span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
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
          <table className="bp-native-table">
            <thead>
              <tr>
                <th>Report / Report ID</th>
                <th>Downloaded on</th>
                <th>Format</th>
                <th>Downloaded by</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {downloads
                .filter((x) => [x.name, x.id].join(' ').toLowerCase().includes(query.toLowerCase()))
                .map((x) => (
                  <tr key={x.id}>
                    <td>
                      <b>▤ {x.name}</b>
                      <small>{x.id} · Moratuwa Branch</small>
                    </td>
                    <td>{x.date}</td>
                    <td>
                      <span className="bp-pill">{x.type}</span>
                    </td>
                    <td>
                      Sandeepa Dilmina<small>Branch Manager</small>
                    </td>
                    <td>
                      <button
                        className="bp-secondary bp-small"
                        onClick={() =>
                          saveCsv(`${x.id}.csv`, [
                            ['Report', x.name],
                            ['Downloaded by', 'Sandeepa Dilmina'],
                            ['Type', x.type],
                          ])
                        }
                      >
                        Download sample
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </PageFrame>
  )
}
