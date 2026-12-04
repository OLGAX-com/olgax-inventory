import { useCallback, useEffect, useRef, useState } from 'react'
import type { PurchaseOrderRevision, PurchasingData, PurchasingRoute, PurchasingWorkspaceService } from '../domain'
import type { DialogContent } from '../components/FeedbackDialog'
import { ActionBar, Information, Panel, SelectField } from '../components/WorkspaceUI'
import { dateLabel, downloadCsv } from '../utils/workspace'
import { draftHistoryCsvRows, getDraftHistory } from '../utils/draftHistory'

type HistoryState = 'idle' | 'loading' | 'ready' | 'error'

export function RealDraftHistoryPage({ data, search: workspaceSearch, navigate, notify, routeOrderId, service }: {
  data: PurchasingData
  search: string
  navigate: (route: PurchasingRoute) => void
  notify: (content: DialogContent) => void
  routeOrderId?: string
  service: PurchasingWorkspaceService
}) {
  const [month, setMonth] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [search, setSearch] = useState('')
  const [selectedOrderId, setSelectedOrderId] = useState(routeOrderId ?? '')
  const [revisions, setRevisions] = useState<PurchaseOrderRevision[]>([])
  const [historyState, setHistoryState] = useState<HistoryState>('idle')
  const [olderRevision, setOlderRevision] = useState('')
  const [newerRevision, setNewerRevision] = useState('')
  const historyRequest = useRef(0)
  const records = getDraftHistory(data, { month, supplierId, search: search || workspaceSearch })
  const months = [...new Set(data.orders.filter(order => order.status === 'Draft').map(order => order.createdOn.slice(0, 7)))].sort().reverse()

  const loadHistory = useCallback(async (orderId: string) => {
    const requestId = ++historyRequest.current
    setSelectedOrderId(orderId)
    setRevisions([])
    setHistoryState('loading')
    try {
      if (!service.getRevisionHistory) throw new Error('Revision history API is unavailable.')
      const result = await service.getRevisionHistory(orderId)
      if (requestId !== historyRequest.current) return
      setRevisions(result)
      setOlderRevision(result.length > 1 ? String(result[result.length - 2].revision) : '')
      setNewerRevision(result.length ? String(result[result.length - 1].revision) : '')
      setHistoryState('ready')
    } catch {
      if (requestId !== historyRequest.current) return
      setHistoryState('error')
    }
  }, [service])

  useEffect(() => {
    if (routeOrderId) queueMicrotask(() => { void loadHistory(routeOrderId) })
  }, [routeOrderId, loadHistory])

  const exportCsv = () => {
    try {
      downloadCsv('aurevix-real-draft-history.csv', draftHistoryCsvRows(records, data, revisions))
      notify({ kind: 'success', title: 'Draft history exported', message: `${records.length} filtered API Draft records and ${revisions.length} loaded revision snapshots were included. No financial metrics were calculated.` })
    } catch {
      notify({ kind: 'error', title: 'Draft history export failed', message: 'The browser could not prepare the CSV download.' })
    }
  }

  const older = revisions.find(item => String(item.revision) === olderRevision)
  const newer = revisions.find(item => String(item.revision) === newerRevision)
  const options = revisions.map(item => ({ value: String(item.revision), label: `Revision ${item.revision}` }))

  return <>
    <div className="p-filter-bar">
      <label className="p-filter-field"><span className="p01-sr-only">Search saved Draft history</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search reference, supplier, warehouse, or notes" /></label>
      <SelectField label="Created month" value={month} onChange={setMonth} options={months.map(value => ({ value, label: value }))} />
      <SelectField label="Supplier" value={supplierId} onChange={setSupplierId} options={data.suppliers.map(item => ({ value: item.id, label: item.name }))} />
    </div>
    <Panel title="Persisted Draft history" subtitle="Records are loaded from the Purchasing API for your authenticated account. Choose a Draft to inspect its immutable saved revisions.">
      {records.length === 0 ? <p className="p01-empty" role="status">{data.orders.some(order => order.status === 'Draft') ? 'No saved Drafts match these filters.' : 'No saved Draft history is available yet.'}</p> :
        <div className="p-table-wrap"><table className="p-table">
          <caption className="p01-sr-only">Persisted Draft history for the authenticated account</caption>
          <thead><tr><th scope="col">PO reference</th><th scope="col">Supplier</th><th scope="col">Warehouse</th><th scope="col">Created UTC</th><th scope="col">Last saved UTC</th><th scope="col">Revision</th><th scope="col">Lines</th><th scope="col">Status</th><th scope="col">History</th></tr></thead>
          <tbody>{records.map(order => <tr key={order.id}>
            <th scope="row"><button className="p-order-link" onClick={() => navigate({ screen: 'P05', orderId: order.id })}>{order.reference}</button></th>
            <td>{data.suppliers.find(item => item.id === order.supplierId)?.name ?? 'Saved supplier snapshot'}</td>
            <td>{order.warehouse}</td><td>{dateLabel(order.createdOn)}</td>
            <td>{dateLabel(order.updatedAtUtc?.slice(0, 10) ?? order.createdOn)}</td><td>{order.revision ?? 1}</td>
            <td>{order.lines.length}</td><td><span className="p01-status p01-status-draft">Draft</span></td>
            <td><button type="button" onClick={() => void loadHistory(order.id)} aria-pressed={selectedOrderId === order.id}>View revisions</button></td>
          </tr>)}</tbody>
        </table></div>}
    </Panel>
    {selectedOrderId && <Panel title="Revision timeline" subtitle="Each snapshot records the state saved by its authenticated user at the displayed UTC timestamp.">
      {historyState === 'idle' && <p>Choose "View revisions" for this Draft to load its persisted history.</p>}
      {historyState === 'loading' && <p role="status">Loading revision history…</p>}
      {historyState === 'error' && <div role="alert"><p>Revision history could not be loaded. No sample history was substituted.</p><button type="button" onClick={() => void loadHistory(selectedOrderId)}>Retry</button></div>}
      {historyState === 'ready' && revisions.length === 0 && <p className="p01-empty" role="status">No revisions were recorded for this Draft. Existing records are not backfilled with invented actor or change data.</p>}
      {historyState === 'ready' && revisions.length > 0 && <>
        <ol className="p-revision-timeline">{revisions.map(revision => <li key={revision.id}>
          <h3>Revision {revision.revision}</h3>
          <p><strong>{revision.changedByUsername}</strong> | {utcLabel(revision.changedAtUtc)}</p>
          <ul>{revision.changes.map(change => <li key={change}>{change}</li>)}</ul>
          <button type="button" onClick={() => { setOlderRevision(String(revision.revision)); if (revisions.length > 1) setNewerRevision(String(revisions[revisions.length - 1].revision)) }}>Inspect snapshot</button>
        </li>)}</ol>
        {revisions.length > 1 && <section className="p-revision-comparison" aria-label="Compare Draft revisions">
          <h3>Compare revisions</h3>
          <div className="p-filter-bar">
            <SelectField label="Revision A" value={olderRevision} onChange={setOlderRevision} options={options} />
            <SelectField label="Revision B" value={newerRevision} onChange={setNewerRevision} options={options} />
          </div>
          {older && newer && <div className="p01-columns p-two-column"><RevisionSnapshot revision={older} /><RevisionSnapshot revision={newer} /></div>}
        </section>}
      </>}
    </Panel>}
    <Information title="History coverage"><p>The current REAL Draft model does not store unit prices, approval, dispatch, receipt, status transitions, or supplier performance. Revisions created before history tracking was added cannot be reconstructed and are not backfilled.</p></Information>
    <ActionBar title="Draft history" note="CSV contains filtered persisted Drafts and any revision snapshots loaded above. Unrecorded financial or lifecycle history is never inferred.">
      <button type="button" onClick={() => navigate({ screen: 'P03' })}>View Draft activity report</button>
      <button type="button" disabled={!records.length} onClick={exportCsv}>Export CSV</button>
      <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>Create Draft</button>
    </ActionBar>
  </>
}

function RevisionSnapshot({ revision }: { revision: PurchaseOrderRevision }) {
  return <Panel title={`Revision ${revision.revision} snapshot`}>
    <dl className="p-definitions">
      <div><dt>Supplier</dt><dd>{revision.supplierName}</dd></div>
      <div><dt>Warehouse</dt><dd>{revision.warehouseName}</dd></div>
      <div><dt>Order created UTC</dt><dd>{utcLabel(revision.orderCreatedAtUtc)}</dd></div>
      <div><dt>Expected delivery</dt><dd>{revision.expectedDeliveryDate ? dateLabel(revision.expectedDeliveryDate) : 'Not specified'}</dd></div>
      <div><dt>Notes</dt><dd>{revision.notes || 'No notes recorded'}</dd></div>
      <div><dt>Saved by</dt><dd>{revision.changedByUsername}</dd></div>
    </dl>
    <div className="p-table-wrap"><table className="p-table">
      <caption className="p01-sr-only">Lines in revision {revision.revision}</caption>
      <thead><tr><th scope="col">Product</th><th scope="col">Code</th><th scope="col">Quantity</th><th scope="col">Unit</th></tr></thead>
      <tbody>{revision.lines.map(line => <tr key={`${revision.id}-${line.lineNumber}`}><th scope="row">{line.productName}</th><td>{line.productCode}</td><td>{line.quantity}</td><td>{line.unit}</td></tr>)}</tbody>
    </table></div>
  </Panel>
}

function utcLabel(value: string): string {
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.valueOf()) ? 'Invalid timestamp' : `${new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
  }).format(timestamp)} UTC`
}
