import { useState } from 'react'
import type { PurchasingData, PurchasingRoute, PurchasingWorkspaceService } from '../types/domain'
import { ActionBar, Metrics, Panel, SelectField } from '../components/WorkspaceUI'
import { dateLabel, supplierName, warehouseName } from '../utils/workspace'
import { filterRealDrafts, getRealDraftMetrics } from '../utils/realDashboard'
import { filterQuotationActivity, getQuotationActivityReport, quotationSupplierOptions } from '../utils/quotationActivity'
import { useRealQuotations } from '../hooks/useRealQuotations'

export function RealDraftDashboard({ data, search, supplierId, onSupplierChange, navigate, service }: {
  data: PurchasingData
  search: string
  supplierId: string
  onSupplierChange: (supplierId: string) => void
  navigate: (route: PurchasingRoute) => void
  service: PurchasingWorkspaceService
}) {
  const [month, setMonth] = useState('')
  const { state: quotationState, retry } = useRealQuotations(service)
  const metrics = getRealDraftMetrics(data)
  const drafts = filterRealDrafts(data, search, supplierId).filter(order => !month || order.createdOn.startsWith(month))
  const quotations = quotationState.status === 'ready' ? quotationState.quotations : []
  const recentQuotes = filterQuotationActivity(quotations, { search, supplierId, month }).slice(0, 5)
  const quotationMetrics = getQuotationActivityReport(quotations)
  const suppliers = quotationSupplierOptions(quotations, data)
  const months = [...new Set([
    ...data.orders.filter(order => order.status === 'Draft').map(order => order.createdOn.slice(0, 7)),
    ...quotations.map(quotation => quotation.createdAtUtc.slice(0, 7)),
  ])].sort().reverse()

  return <>
    <Metrics items={[
      { label: 'Saved Drafts', value: metrics.draftCount, note: 'Persisted by the authenticated Purchasing API' },
      { label: 'Draft lines', value: metrics.lineCount, note: 'Across your saved Drafts' },
      { label: 'Saved quotations', value: quotationState.status === 'ready' ? quotationMetrics.quotationCount : quotationState.status === 'loading' ? 'Loading…' : 'Unavailable', note: 'Purchasing records from the quotation API' },
      { label: 'Quoted product lines', value: quotationState.status === 'ready' ? quotationMetrics.lineCount : quotationState.status === 'loading' ? 'Loading…' : 'Unavailable', note: 'No spend or payable totals calculated' },
    ]} />
    <div className="p-filter-bar">
      <SelectField label="Supplier" value={supplierId} onChange={onSupplierChange}
        options={suppliers.map(([value, label]) => ({ value, label }))} />
      <SelectField label="Activity month" value={month} onChange={setMonth}
        options={months.map(value => ({ value, label: value }))} />
    </div>
    <Panel title="Your Draft purchase orders" subtitle="Only Drafts returned for your authenticated account are shown. Approval, dispatch, receipt, and financial totals are not part of the current REAL API contract.">
      {drafts.length === 0 ? <p className="p01-empty" role="status">{data.orders.length ? 'No Drafts match this search and filter.' : 'You have no saved Drafts yet.'}</p> :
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
    <Panel title="Recent saved quotation activity" subtitle="Quotation records are Purchasing-owned captures of values supplied externally; the Supplier API has not verified them.">
      {quotationState.status === 'loading' && <p role="status">Loading persisted quotations…</p>}
      {quotationState.status === 'error' && <div role="alert"><p>{quotationState.message} No demo quotations were substituted.</p><button type="button" onClick={retry}>Retry quotation request</button></div>}
      {quotationState.status === 'ready' && recentQuotes.length === 0 && <p className="p01-empty" role="status">No persisted quotations match the current search and filters.</p>}
      {quotationState.status === 'ready' && recentQuotes.length > 0 && <div className="p-table-wrap"><table className="p-table">
        <caption className="p01-sr-only">Recent persisted quotation activity</caption>
        <thead><tr><th scope="col">Record</th><th scope="col">Supplier snapshot</th><th scope="col">Saved</th><th scope="col">Products</th><th scope="col">Lines</th><th scope="col">Currency</th><th scope="col">Open</th></tr></thead>
        <tbody>{recentQuotes.map(quotation => <tr key={quotation.id}>
          <th scope="row">{quotation.reference}<small className="p-quote-secondary">{quotation.externalQuotationReference || 'No external reference'}</small></th>
          <td>{quotation.supplierNameSnapshot}</td><td>{dateLabel(quotation.createdAtUtc.slice(0, 10))}</td>
          <td>{new Set(quotation.lines.map(line => line.productExternalId)).size}</td><td>{quotation.lines.length}</td><td>{quotation.currencyCode}</td>
          <td><button type="button" onClick={() => navigate({ screen: 'P06', quotationId: quotation.id, supplierId: quotation.supplierExternalId })}>Open in comparison</button></td>
        </tr>)}</tbody>
      </table></div>}
    </Panel>
    <ActionBar title="Purchasing workspace" note="Dashboard records are authenticated API data. Quotation snapshots are not Supplier-verified; no expenditure is inferred.">
      <button type="button" onClick={() => navigate({ screen: 'P03' })}>Open reports</button>
      <button type="button" onClick={() => navigate({ screen: 'P08' })}>Open history</button>
      <button type="button" onClick={() => navigate({ screen: 'P06' })}>Compare quotations</button>
      <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>Create a Draft</button>
    </ActionBar>
  </>
}
