import type { PurchasingData, PurchasingRoute } from '../domain'
import { ActionBar, Metrics, Panel, SelectField } from '../components/WorkspaceUI'
import { dateLabel, supplierName, warehouseName } from '../utils/workspace'
import { filterRealDrafts, getRealDraftMetrics } from '../utils/realDashboard'

export function RealDraftDashboard({ data, search, supplierId, onSupplierChange, navigate }: {
  data: PurchasingData
  search: string
  supplierId: string
  onSupplierChange: (supplierId: string) => void
  navigate: (route: PurchasingRoute) => void
}) {
  const drafts = filterRealDrafts(data, search, supplierId)
  const metrics = getRealDraftMetrics(data)

  return <>
    <Metrics items={[
      { label: 'Your saved Drafts', value: metrics.draftCount, note: 'Persisted by the Purchasing API' },
      { label: 'Draft lines', value: metrics.lineCount, note: 'Across your saved Drafts' },
      { label: 'Suppliers in Drafts', value: metrics.supplierCount, note: 'Distinct recorded supplier references' },
    ]} />
    <div className="p-filter-bar">
      <SelectField label="Supplier" value={supplierId} onChange={onSupplierChange}
        options={data.suppliers.map(supplier => ({ value: supplier.id, label: supplier.name }))} />
    </div>
    <Panel title="Your Draft purchase orders" subtitle="Only Drafts returned for your authenticated account are shown. Approval, dispatch, receipt, and financial totals are not part of the current REAL API contract.">
      {drafts.length === 0 ? <p className="p01-empty" role="status">{data.orders.length ? 'No Drafts match this search and supplier filter.' : 'You have no saved Drafts yet.'}</p> :
        <div className="p-table-wrap p-real-draft-table-wrap"><table className="p-table">
          <caption className="p01-sr-only">Saved Draft purchase orders</caption>
          <thead><tr><th scope="col">PO reference</th><th scope="col">Supplier</th><th scope="col">Destination</th><th scope="col">Created</th><th scope="col">Lines</th><th scope="col">Quantity</th><th scope="col">Status</th><th scope="col"><span className="p01-sr-only">Actions</span></th></tr></thead>
          <tbody>{drafts.map(order => <tr key={order.id}>
            <th scope="row"><button className="p-order-link" onClick={() => navigate({ screen: 'P05', orderId: order.id })}>{order.reference}</button></th>
            <td>{supplierName(data, order.supplierId)}</td><td>{warehouseName(data, order.warehouseId)}</td>
            <td>{dateLabel(order.createdOn)}</td><td>{order.lines.length}</td>
            <td>{order.lines.reduce((total, line) => total + line.quantity, 0)}</td><td><span className="p01-status p01-status-draft">Draft</span></td>
            <td><button type="button" onClick={() => navigate({ screen: 'P04', orderId: order.id })}>Edit</button></td>
          </tr>)}</tbody>
        </table></div>}
    </Panel>
    <ActionBar title="Draft purchase orders" note="Real Drafts are stored in PostgreSQL. This workspace does not approve or send orders.">
      <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>Create a Draft</button>
    </ActionBar>
  </>
}
