import { useEffect, useState } from 'react'
import type { PurchasingData, PurchasingRoute, PurchasingWorkspaceService } from '../types/domain'
import { ActionBar, Metrics, Panel, RecordList } from '../components/WorkspaceUI'
import type { Workspace } from '../../supplier/types/portal'
import { dashboard, match, stage } from '../../supplier/services/presentation'
import type { OrderFilters as Filters } from '../types/types'
import { OrderFilters } from '../components/OrderFilters'
import { emptyFilters } from '../utils/dashboard'
import { isWarehouseLowStock } from '../services/realStockPositionService'
import { dateLabel, supplierName, warehouseName } from '../utils/workspace'
import { filterRealDrafts, getRealDraftMetrics } from '../utils/realDashboard'
import {
  filterQuotationActivity,
  getQuotationActivityReport,
  quotationSupplierOptions,
} from '../utils/quotationActivity'
import { useRealQuotations } from '../hooks/useRealQuotations'

function countLabel(value: number | undefined) {
  return value === undefined ? '—' : String(value).padStart(2, '0')
}

export function RealDraftDashboard({
  data,
  filters,
  onFiltersChange,
  navigate,
  service,
  workspace,
  error,
  refresh,
}: {
  data: PurchasingData
  filters: Filters
  onFiltersChange: (filters: Filters) => void
  workspace?: Workspace
  error?: string
  refresh: () => void
  navigate: (route: PurchasingRoute) => void
  service: PurchasingWorkspaceService
}) {
  const { month, search, supplierId, status } = filters
  const [lowStock, setLowStock] = useState<number>()
  useEffect(() => {
    let active = true
    service
      .getStockPositions?.()
      .then((positions) => {
        if (active) setLowStock(positions.filter(isWarehouseLowStock).length)
      })
      .catch(() => {
        if (active) setLowStock(undefined)
      })
    return () => {
      active = false
    }
  }, [service])
  const { state: quotationState, retry } = useRealQuotations(service)
  const metrics = getRealDraftMetrics(data)
  const drafts = filterRealDrafts(data, search, supplierId).filter(
    (order) => !month || order.createdOn.startsWith(month),
  )
  const quotations = quotationState.status === 'ready' ? quotationState.quotations : []
  const recentQuotes = filterQuotationActivity(quotations, { search, supplierId, month }).slice(
    0,
    5,
  )
  const quotationMetrics = getQuotationActivityReport(quotations)
  const suppliers = new Map(quotationSupplierOptions(quotations, data))
  const draftsById = new Map(data.orders.map((order) => [order.id, order]))
  const issued = workspace?.orders ?? []
  const issuedIds = new Set(issued.map((order) => order.id))
  const rows = issued.map((order) => {
    const supplier =
      draftsById.get(order.id)?.supplierId ??
      data.suppliers.find((item) => item.name === order.supplier)?.id ??
      'supplier-' + order.supplier
    if (!suppliers.has(supplier)) suppliers.set(supplier, order.supplier)
    return {
      id: order.id,
      reference: order.reference,
      supplier,
      status: stage(order),
      issued: true,
      date: order.issuedAt,
      note: [order.warehouse, order.response, order.shipment].filter(Boolean).join(' · '),
      keywords: [
        ...order.lines.flatMap((line) => [line.sku, line.product]),
        ...order.receipts.map((receipt) => receipt.reference),
      ],
    }
  })
  for (const draft of data.orders) {
    if (issuedIds.has(draft.id)) continue
    rows.push({
      id: draft.id,
      reference: draft.reference,
      supplier: draft.supplierId,
      status: draft.status,
      issued: false,
      date: draft.createdAtUtc ?? draft.createdOn,
      note: draft.warehouse + ' · Saved draft',
      keywords: [draft.notes],
    })
  }
  rows.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
  const visible = rows.filter(
    (row) =>
      (!status || row.status === status) &&
      (!supplierId || row.supplier === supplierId) &&
      (!month || row.date.startsWith(month)) &&
      match(
        search,
        row.reference,
        suppliers.get(row.supplier),
        row.status,
        row.note,
        ...row.keywords,
      ),
  )
  const months = [
    ...new Set([
      ...rows.map((row) => row.date.slice(0, 7)),
      ...quotations.map((quotation) => quotation.createdAtUtc.slice(0, 7)),
    ]),
  ]
    .sort()
    .reverse()
  const pending = workspace?.proposals.filter(
    (proposal) => proposal.status === 'Pending review',
  ).length
  const partial = workspace?.orders.filter((order) => stage(order) === 'Partially received').length
  const queue = [
    {
      label: 'Supplier proposals',
      value: pending,
      note: 'Awaiting purchasing review',
      screen: 'P07',
    },
    {
      label: 'Supplier replies',
      value: workspace?.orders.filter((order) => order.response !== 'Awaiting reply').length,
      note: 'Check responses and changes',
      screen: 'P11',
    },
    {
      label: 'Low-stock candidates',
      value: lowStock,
      note: 'Compare warehouse availability',
      screen: 'P02',
    },
    {
      label: 'Pending receipts',
      value: workspace?.orders.filter((order) => order.shipment && !order.received).length,
      note: 'Warehouse confirmation needed',
      screen: 'P11',
    },
  ] as const
  return (
    <>
      <div className="p01-demo-notice" role={error ? 'alert' : 'status'}>
        <strong>REAL MODE</strong> ·{' '}
        {error ??
          (workspace
            ? 'Saved drafts and issued orders from your purchasing account.'
            : 'Loading issued purchase orders...')}
        <button type="button" onClick={refresh}>
          {error ? 'Retry' : 'Refresh orders'}
        </button>
      </div>
      <Metrics
        items={[
          {
            label: 'Open purchase orders',
            value: countLabel(workspace && dashboard(workspace, '').open),
            note: 'Outstanding issued orders',
          },
          {
            label: 'Awaiting action',
            value: countLabel(pending),
            note: 'Supplier proposals requiring review',
          },
          {
            label: 'Partially received',
            value: countLabel(partial),
            note: 'Warehouse receipts pending',
          },
        ]}
      />
      <div className="p01-filters">
        <OrderFilters
          filters={filters}
          onChange={onFiltersChange}
          prefix="desktop"
          months={months}
          statuses={[...new Set(rows.map((row) => row.status))]}
          suppliers={Array.from(suppliers, ([id, name]) => ({ id, name }))}
        />
      </div>
      <div className="p01-columns">
        <section className="p01-panel p01-orders" aria-label="Purchase orders">
          <h2>Purchase orders</h2>
          <p className="p01-muted">Recent order activity and current statuses.</p>
          <RecordList
            key={JSON.stringify(filters)}
            records={visible}
            empty={
              rows.length
                ? 'No purchase orders match these filters.'
                : 'No purchase orders available yet.'
            }
            render={(row) => (
              <button
                className="p01-order"
                onClick={() =>
                  navigate(
                    row.issued
                      ? { screen: 'P11', deliveryId: row.id }
                      : { screen: 'P05', orderId: row.id },
                  )
                }
              >
                <strong>
                  {row.reference} · {suppliers.get(row.supplier)}
                </strong>
                <small>{row.note}</small>
                <span
                  className={
                    'p01-status p01-status-' + row.status.toLowerCase().replaceAll(' ', '-')
                  }
                >
                  {row.status}
                </span>
              </button>
            )}
          />
          {Object.values(filters).some(Boolean) && (
            <button className="p01-clear" onClick={() => onFiltersChange(emptyFilters)}>
              Clear filters
            </button>
          )}
          <aside className="p01-responsibility">
            <h3>Purchasing responsibility</h3>
            <p>
              Purchasing issues approved orders and reviews supplier responses. Warehouse staff
              record received stock. Approval and closure actions depend on assigned permissions.
            </p>
          </aside>
        </section>
        <aside className="p01-panel p01-queue" aria-label="Purchasing work queue">
          <h2>Purchasing work queue</h2>
          <p className="p01-muted">Review items requiring action.</p>
          <ul>
            {queue.map((item) => (
              <li key={item.label}>
                <button onClick={() => navigate({ screen: item.screen })}>{item.label}</button>
                <p>
                  {countLabel(item.value)} · {item.note}
                </p>
              </li>
            ))}
          </ul>
          <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>
            Create purchase order
          </button>
        </aside>
      </div>
      <ActionBar
        title="Purchase order monitoring"
        note="Review stock alerts and prepare orders for your suppliers."
      >
        <button onClick={() => navigate({ screen: 'P02' })}>View low-stock alerts</button>
        <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>
          Create new PO
        </button>
      </ActionBar>
      <details className="p01-activity">
        <summary>Drafts and quotations</summary>
        <div className="p-history-heading">
          <p className="p01-muted">
            {metrics.draftCount} drafts · {metrics.lineCount} lines
            {quotationState.status === 'ready' &&
              ` · ${quotationMetrics.quotationCount} quotations · ${quotationMetrics.lineCount} quoted lines`}
          </p>
        </div>
        <Panel
          title="Your Draft purchase orders"
          subtitle="Review your saved drafts. Open Order Management to issue an eligible order or check supplier responses."
        >
          {drafts.length === 0 ? (
            <p className="p01-empty" role="status">
              {data.orders.length
                ? 'No Drafts match this search and filter.'
                : 'You have no saved Drafts yet.'}
            </p>
          ) : (
            <div className="p-table-wrap p-real-draft-table-wrap">
              <table className="p-table">
                <caption className="p01-sr-only">Saved Draft purchase orders</caption>
                <thead>
                  <tr>
                    <th scope="col">PO reference</th>
                    <th scope="col">Supplier</th>
                    <th scope="col">Destination</th>
                    <th scope="col">Created</th>
                    <th scope="col">Lines</th>
                    <th scope="col">Quantity</th>
                    <th scope="col">Status</th>
                    <th scope="col">
                      <span className="p01-sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {drafts.map((order) => (
                    <tr key={order.id}>
                      <th scope="row">
                        <button
                          className="p-order-link"
                          onClick={() => navigate({ screen: 'P05', orderId: order.id })}
                        >
                          {order.reference}
                        </button>
                      </th>
                      <td>{supplierName(data, order.supplierId)}</td>
                      <td>{warehouseName(data, order.warehouseId)}</td>
                      <td>{dateLabel(order.createdOn)}</td>
                      <td>{order.lines.length}</td>
                      <td>{order.lines.reduce((total, line) => total + line.quantity, 0)}</td>
                      <td>
                        <span className="p01-status p01-status-draft">Draft</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => navigate({ screen: 'P04', orderId: order.id })}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel
          title="Recent saved quotation activity"
          subtitle="Quotation records are Purchasing-owned captures of values supplied externally; the Supplier API has not verified them."
        >
          {quotationState.status === 'loading' && <p role="status">Loading saved quotations…</p>}
          {quotationState.status === 'error' && (
            <div role="alert">
              <p>{quotationState.message} No demo quotations were substituted.</p>
              <button type="button" onClick={retry}>
                Retry quotation request
              </button>
            </div>
          )}
          {quotationState.status === 'ready' && recentQuotes.length === 0 && (
            <p className="p01-empty" role="status">
              No saved quotations match the current search and filters.
            </p>
          )}
          {quotationState.status === 'ready' && recentQuotes.length > 0 && (
            <div className="p-table-wrap">
              <table className="p-table">
                <caption className="p01-sr-only">Recent saved quotation activity</caption>
                <thead>
                  <tr>
                    <th scope="col">Record</th>
                    <th scope="col">Supplier snapshot</th>
                    <th scope="col">Saved</th>
                    <th scope="col">Products</th>
                    <th scope="col">Lines</th>
                    <th scope="col">Currency</th>
                    <th scope="col">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {recentQuotes.map((quotation) => (
                    <tr key={quotation.id}>
                      <th scope="row">
                        {quotation.reference}
                        <small className="p-quote-secondary">
                          {quotation.externalQuotationReference || 'No external reference'}
                        </small>
                      </th>
                      <td>{quotation.supplierNameSnapshot}</td>
                      <td>{dateLabel(quotation.createdAtUtc.slice(0, 10))}</td>
                      <td>{new Set(quotation.lines.map((line) => line.productExternalId)).size}</td>
                      <td>{quotation.lines.length}</td>
                      <td>{quotation.currencyCode}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() =>
                            navigate({
                              screen: 'P06',
                              quotationId: quotation.id,
                              supplierId: quotation.supplierExternalId,
                            })
                          }
                        >
                          Open in comparison
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <ActionBar
          title="Purchasing workspace"
          note="Review saved activity or prepare a new order."
        >
          <button type="button" onClick={() => navigate({ screen: 'P03' })}>
            Open reports
          </button>
          <button type="button" onClick={() => navigate({ screen: 'P08' })}>
            Open history
          </button>
          <button type="button" onClick={() => navigate({ screen: 'P06' })}>
            Compare quotations
          </button>
          <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>
            Create a Draft
          </button>
        </ActionBar>
      </details>
    </>
  )
}
