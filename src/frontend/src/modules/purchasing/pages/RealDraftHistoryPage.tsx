import { useState } from 'react'
import type { PurchasingData, PurchasingRoute } from '../domain'
import type { DialogContent } from '../components/FeedbackDialog'
import { ActionBar, Information, Panel, SelectField } from '../components/WorkspaceUI'
import { dateLabel, downloadCsv } from '../utils/workspace'
import { draftHistoryCsvRows, getDraftHistory } from '../utils/draftHistory'

export function RealDraftHistoryPage({ data, search: workspaceSearch, navigate, notify }: {
  data: PurchasingData
  search: string
  navigate: (route: PurchasingRoute) => void
  notify: (content: DialogContent) => void
}) {
  const [month, setMonth] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [search, setSearch] = useState('')
  const records = getDraftHistory(data, { month, supplierId, search: search || workspaceSearch })
  const months = [...new Set(data.orders.filter(order => order.status === 'Draft').map(order => order.createdOn.slice(0, 7)))].sort().reverse()
  const exportCsv = () => {
    try {
      downloadCsv('aurevix-real-draft-history.csv', draftHistoryCsvRows(records, data))
      notify({ kind: 'success', title: 'Draft history exported', message: `${records.length} filtered API Draft records were included. No financial or performance metrics were calculated.` })
    } catch {
      notify({ kind: 'error', title: 'Draft history export failed', message: 'The browser could not prepare the CSV download.' })
    }
  }

  return <>
    <div className="p-filter-bar">
      <label className="p-filter-field"><span className="p01-sr-only">Search saved Draft history</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search reference, supplier, warehouse, or notes" /></label>
      <SelectField label="Created month" value={month} onChange={setMonth} options={months.map(value => ({ value, label: value }))} />
      <SelectField label="Supplier" value={supplierId} onChange={setSupplierId} options={data.suppliers.map(item => ({ value: item.id, label: item.name }))} />
    </div>
    <Panel title="Persisted Draft history" subtitle="Records are loaded from the Purchasing API for your authenticated account. Latest saved revision and timestamps describe the current Draft record; prior revisions are not retained.">
      {records.length === 0 ? <p className="p01-empty" role="status">{data.orders.some(order => order.status === 'Draft') ? 'No saved Drafts match these filters.' : 'No saved Draft history is available yet.'}</p> :
        <div className="p-table-wrap"><table className="p-table">
          <caption className="p01-sr-only">Persisted Draft history for the authenticated account</caption>
          <thead><tr><th scope="col">PO reference</th><th scope="col">Supplier</th><th scope="col">Warehouse</th><th scope="col">Created UTC</th><th scope="col">Last saved UTC</th><th scope="col">Revision</th><th scope="col">Lines</th><th scope="col">Status</th></tr></thead>
          <tbody>{records.map(order => <tr key={order.id}>
            <th scope="row"><button className="p-order-link" onClick={() => navigate({ screen: 'P05', orderId: order.id })}>{order.reference}</button></th>
            <td>{data.suppliers.find(item => item.id === order.supplierId)?.name ?? 'Saved supplier snapshot'}</td>
            <td>{order.warehouse}</td><td>{dateLabel(order.createdOn)}</td>
            <td>{dateLabel(order.updatedAtUtc?.slice(0, 10) ?? order.createdOn)}</td><td>{order.revision ?? 1}</td>
            <td>{order.lines.length}</td><td><span className="p01-status p01-status-draft">Draft</span></td>
          </tr>)}</tbody>
        </table></div>}
    </Panel>
    <Information title="History coverage"><p>The current API stores Draft orders and their latest revision only. Approval, dispatch, receipt, status-change history, complete purchase history, supplier performance, and cost reports are unavailable until their APIs and business rules are agreed.</p></Information>
    <ActionBar title="Draft history" note="CSV exports only filtered persisted Draft records, UTC timestamps, current revision numbers, line counts, and recorded status.">
      <button type="button" disabled={!records.length} onClick={exportCsv}>Export CSV</button>
      <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>Create Draft</button>
    </ActionBar>
  </>
}
