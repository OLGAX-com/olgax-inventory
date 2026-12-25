import { useState } from 'react'
import { Invoice } from '../../supplier/pages/LiveOperations'
import { dashboard, dateLabel, match, stage } from '../../supplier/services/presentation'
import type { Workspace } from '../../supplier/types/portal'
import {
  DefinitionList,
  Metrics,
  Panel,
  RecordButton,
  RecordList,
  SearchField,
  SelectField,
} from '../components/WorkspaceUI'
import type { PurchasingRoute } from '../types/domain'
import { downloadCsv } from '../utils/workspace'

export function IssuedOrders({
  workspace,
  error,
  refresh,
  route,
  navigate,
  search,
  onSearch,
}: {
  workspace?: Workspace
  error?: string
  refresh: () => void
  route: PurchasingRoute
  navigate: (route: PurchasingRoute) => void
  search: string
  onSearch: (value: string) => void
}) {
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState('')
  const [selectedId, setSelectedId] = useState(route.deliveryId ?? route.orderId)
  const [exportError, setExportError] = useState(false)
  if (error)
    return (
      <Panel title="Issued orders">
        <p role="alert">{error}</p>
        <button onClick={refresh}>Retry</button>
      </Panel>
    )
  if (!workspace) return <p role="status">Loading issued orders…</p>
  const tracking = route.screen === 'P11'
  const report = route.screen === 'P03'
  const { orders, events } = workspace
  const { open, awaiting } = dashboard(workspace, '')
  const visible = orders
    .filter(
      (order) =>
        (!filter || stage(order) === filter) &&
        match(
          search,
          order.reference,
          order.warehouse,
          order.supplier,
          stage(order),
          order.shipment,
          order.response,
          ...order.lines.flatMap((line) => [line.sku, line.product]),
          ...order.receipts.map((receipt) => receipt.reference),
        ),
    )
    .sort((a, b) =>
      sort === 'supplier'
        ? a.supplier.localeCompare(b.supplier)
        : Date.parse(b.issuedAt) - Date.parse(a.issuedAt),
    )
  const selected = visible.find((order) => order.id === selectedId) ?? visible[0]
  const exportRows = () => {
    try {
      downloadCsv('aurevix-issued-orders.csv', [
        [
          'Order',
          'Issued UTC',
          'Supplier',
          'Warehouse',
          'Response',
          'Shipment',
          'Stage',
          'Invoice UTC',
          'Order value LKR',
        ],
        ...visible.map((order) => [
          order.reference,
          order.issuedAt,
          order.supplier,
          order.warehouse,
          order.response,
          order.shipment,
          stage(order),
          order.invoicedAt,
          order.total,
        ]),
      ])
      setExportError(false)
    } catch {
      setExportError(true)
    }
  }
  return (
    <>
      {tracking && (
        <Metrics
          items={[
            { label: 'Open purchase orders', value: open, note: 'Awaiting supplier or delivery' },
            { label: 'Awaiting reply', value: awaiting, note: 'Supplier response pending' },
            {
              label: 'Partially received',
              value: orders.filter((order) => stage(order) === 'Partially received').length,
              note: 'Warehouse receipts recorded',
            },
            ...(tracking
              ? [
                  {
                    label: 'Invoiced',
                    value: orders.filter((order) => order.invoicedAt).length,
                    note: 'Supplier invoices received',
                  },
                ]
              : []),
          ]}
        />
      )}
      <div className="p-filter-bar">
        <SearchField
          label="Search issued orders"
          placeholder="Search PO, supplier or SKU"
          value={search}
          onChange={onSearch}
        />
        <SelectField
          label="Order stage"
          value={filter}
          onChange={setFilter}
          options={[...new Set(orders.map(stage))].map((value) => ({ value, label: value }))}
        />
        <SelectField
          label="Sort"
          all="Latest issue"
          value={sort}
          onChange={setSort}
          options={[{ value: 'supplier', label: 'Supplier' }]}
        />
        <button onClick={refresh}>Refresh orders</button>
        {report && (
          <button className="p01-primary" disabled={!visible.length} onClick={exportRows}>
            Export issued orders
          </button>
        )}
      </div>
      {exportError && <p role="alert">Could not prepare the issued orders CSV.</p>}
      <div className="p01-columns p-two-column">
        <Panel
          title={tracking ? 'Track incoming deliveries' : 'Issued purchase orders'}
          subtitle={
            report
              ? 'All issue dates. These filters apply to the issued order export.'
              : 'Select an order to review its delivery and invoice.'
          }
        >
          <RecordList
            key={JSON.stringify([search, filter, sort])}
            records={visible}
            empty={
              orders.length ? 'No issued orders match these filters.' : 'No orders issued yet.'
            }
            render={(order) => (
              <RecordButton
                title={order.reference + ' · ' + order.supplier}
                status={stage(order)}
                selected={order.id === selected?.id}
                note={order.warehouse + ' · Due ' + dateLabel(order.due)}
                onClick={() => setSelectedId(order.id)}
              />
            )}
          />
        </Panel>
        <Panel title="Selected delivery details">
          {selected ? (
            <>
              <DefinitionList
                items={[
                  ['Order', selected.reference],
                  ['Issued', dateLabel(selected.issuedAt)],
                  ['Supplier response', selected.response],
                  ['Shipment', selected.shipment ?? 'No update'],
                  ['Supplier note', selected.note || 'None'],
                  ['Invoice', selected.invoicedAt ? dateLabel(selected.invoicedAt) : 'Not issued'],
                ]}
              />
              {selected.lines.map((line) => (
                <p key={line.sku}>
                  {line.sku} · {line.received} of {line.quantity} {line.unit} received
                </p>
              ))}
              {route.screen === 'P08' && (
                <button onClick={() => navigate({ screen: 'P08', orderId: selected.id })}>
                  View draft revisions
                </button>
              )}
              {tracking ? (
                <details className="p-issued-detail">
                  <summary>Review events and order value</summary>
                  {events
                    .filter(
                      (event) => event.reference === selected.reference && event.kind !== 'Chat',
                    )
                    .map((event) => (
                      <p key={event.id}>
                        {new Date(event.at).toLocaleString()} · {event.kind} · {event.status}
                      </p>
                    ))}
                  <Invoice order={selected} />
                </details>
              ) : (
                <button onClick={() => navigate({ screen: 'P11', deliveryId: selected.id })}>
                  View tracking
                </button>
              )}
            </>
          ) : (
            <p>No order selected.</p>
          )}
        </Panel>
      </div>
    </>
  )
}
