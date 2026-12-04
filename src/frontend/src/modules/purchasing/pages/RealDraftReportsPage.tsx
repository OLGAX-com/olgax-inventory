import { useState } from 'react'
import type { PurchasingData, PurchasingRoute } from '../domain'
import type { DialogContent } from '../components/FeedbackDialog'
import { ActionBar, Information, Metrics, Panel, SelectField } from '../components/WorkspaceUI'
import { downloadCsv, dateLabel } from '../utils/workspace'
import { draftReportCsvRows, filterDraftsByDatePeriod, getDraftActivityReport } from '../utils/draftReports'

export function RealDraftReportsPage({ data, search: workspaceSearch, navigate, notify, defaultReportPeriodDays }: {
  data: PurchasingData
  search: string
  navigate: (route: PurchasingRoute) => void
  notify: (content: DialogContent) => void
  defaultReportPeriodDays: 30 | 90 | 180 | 365
}) {
  const [month, setMonth] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [search, setSearch] = useState('')
  const [periodDays, setPeriodDays] = useState<number | null>(defaultReportPeriodDays)
  const reportData = filterDraftsByDatePeriod(data, periodDays)
  const report = getDraftActivityReport(reportData, { month, supplierId, search: search || workspaceSearch })
  const months = [...new Set(data.orders.filter(order => order.status === 'Draft').map(order => order.createdOn.slice(0, 7)))].sort().reverse()
  const exportCsv = () => {
    try {
      downloadCsv('aurevix-real-draft-activity.csv', draftReportCsvRows(report.orders, data))
      notify({ kind: 'success', title: 'Draft report exported', message: `${report.orders.length} filtered API records were included. No spend was calculated.` })
    } catch {
      notify({ kind: 'error', title: 'Draft report export failed', message: 'The browser could not prepare the CSV download.' })
    }
  }

  return <>
    <Metrics items={[
      { label: 'Matching Drafts', value: report.draftCount, note: 'Returned by the authenticated Purchasing API' },
      { label: 'Draft lines', value: report.lineCount, note: 'Across the filtered Draft records' },
      { label: 'Requested units', value: report.quantity, note: 'Recorded quantities; not received-stock totals' },
    ]} />
    <div className="p-filter-bar">
      <label className="p-filter-field"><span className="p01-sr-only">Search saved Drafts</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search reference, supplier, warehouse, or notes" /></label>
      <SelectField label="Date range" value={periodDays === null ? '' : String(periodDays)} onChange={value => setPeriodDays(value ? Number(value) : null)} options={[{ value: '', label: 'All dates' }, ...[30, 90, 180, 365].map(days => ({ value: String(days), label: `Last ${days} days` }))]} />
      <SelectField label="Created month" value={month} onChange={setMonth} options={months.map(value => ({ value, label: value }))} />
      <SelectField label="Supplier" value={supplierId} onChange={setSupplierId} options={data.suppliers.map(item => ({ value: item.id, label: item.name }))} />
    </div>
    <Panel title="Saved Draft activity" subtitle="This report contains only Drafts visible to your authenticated account. It does not represent approved spend or complete purchase history.">
      {report.orders.length === 0 ? <p className="p01-empty" role="status">No saved Drafts match these filters.</p> :
        <div className="p-table-wrap"><table className="p-table">
          <caption className="p01-sr-only">Filtered saved Draft activity</caption>
          <thead><tr><th scope="col">PO reference</th><th scope="col">Supplier</th><th scope="col">Warehouse</th><th scope="col">Created</th><th scope="col">Lines</th><th scope="col">Quantity</th><th scope="col">Status</th></tr></thead>
          <tbody>{report.orders.map(order => <tr key={order.id}>
            <th scope="row"><button className="p-order-link" onClick={() => navigate({ screen: 'P05', orderId: order.id })}>{order.reference}</button></th>
            <td>{data.suppliers.find(item => item.id === order.supplierId)?.name ?? 'Saved supplier snapshot'}</td>
            <td>{order.warehouse}</td><td>{dateLabel(order.createdOn)}</td><td>{order.lines.length}</td>
            <td>{order.lines.reduce((sum, line) => sum + line.quantity, 0)}</td><td>Draft</td>
          </tr>)}</tbody>
        </table></div>}
    </Panel>
    <div className="p01-columns p-two-column">
      <Panel title="Drafts by saved supplier" subtitle="Counts and quantities are derived from the returned Draft records.">
        {report.suppliers.length ? <div className="p-table-wrap"><table className="p-table"><thead><tr><th scope="col">Supplier snapshot</th><th scope="col">Drafts</th><th scope="col">Lines</th><th scope="col">Quantity</th></tr></thead><tbody>
          {report.suppliers.map(item => <tr key={item.id}><th scope="row">{item.name}</th><td>{item.draftCount}</td><td>{item.lineCount}</td><td>{item.quantity}</td></tr>)}
        </tbody></table></div> : <p className="p01-empty">No supplier activity for these filters.</p>}
      </Panel>
      <Information title="Report limits"><p>No prices or totals are stored by the current Draft API. Supplier performance, receipts, status history, and complete purchasing costs are not included.</p></Information>
    </div>
    <ActionBar title="REAL Draft activity report" note="CSV contains only the filtered API records, quantities, and Draft status.">
      <button type="button" disabled={!report.orders.length} onClick={exportCsv}>Export CSV</button>
      <button type="button" onClick={() => navigate({ screen: 'P08' })}>Review Draft revision history</button>
      <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>Create Draft</button>
    </ActionBar>
  </>
}
