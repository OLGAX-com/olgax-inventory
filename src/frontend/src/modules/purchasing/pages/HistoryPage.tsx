import { useState } from 'react'
import type { QueueFilter } from '../types/domain'
import type { PageProps } from './pageTypes'
import {
  Metrics,
  Panel,
  SearchField,
  SelectField,
  RecordList,
  RecordButton,
  Information,
  ActionBar,
} from '../components/WorkspaceUI'
import { orderStatuses } from '../types/types'
import { downloadCsv } from '../../../utils/csv'
import { dateLabel, supplierName, ordersForQueue } from '../utils/workspace'

const queueLabels: Record<QueueFilter, string> = {
  review: 'purchasing review',
  replies: 'supplier reply review',
  receipts: 'receipt review',
}

export function HistoryPage({ data, route, navigate, search, onSearch, notify }: PageProps) {
  const [period, setPeriod] = useState('')
  const [status, setStatus] = useState('')
  const [supplier, setSupplier] = useState(route.supplierId ?? '')
  const [scope, setScope] = useState(route.orderId || route.queue ? 'all' : 'historical')
  const [selectedId, setSelectedId] = useState(route.orderId ?? '')
  const records = ordersForQueue(data.orders, route.queue).filter(
    (order) =>
      (scope === 'all' || order.status === 'Received' || order.status === 'Closed') &&
      (!period || order.createdOn.startsWith(period)) &&
      (!status || order.status === status) &&
      (!supplier || order.supplierId === supplier) &&
      `${order.reference} ${supplierName(data, order.supplierId)}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  const selected = records.find((order) => order.id === selectedId) ?? records[0]
  const exportHistory = () => {
    try {
      downloadCsv('aurevix-demo-purchase-history.csv', [
        ['AUREVIX DEMO - fictional order history'],
        ['Reference', 'Supplier', 'Warehouse', 'Status', 'Order date', 'Origin'],
        ...records.map((order) => [
          order.reference,
          supplierName(data, order.supplierId),
          order.warehouse,
          order.status,
          order.createdOn,
          order.origin,
        ]),
      ])
      notify({
        kind: 'success',
        title: 'History CSV prepared',
        message: `${records.length} filtered fictional records were included. No financial performance is inferred.`,
      })
    } catch {
      notify({
        kind: 'error',
        title: 'History export unavailable',
        message: 'The browser could not prepare the CSV download.',
      })
    }
  }
  return (
    <>
      <Metrics
        items={[
          {
            label: 'Closed purchase orders',
            value: data.orders.filter((order) => order.status === 'Closed').length,
            note: 'All demo records',
          },
          {
            label: 'Suppliers in records',
            value: new Set(data.orders.map((order) => order.supplierId)).size,
            note: 'Distinct fictional suppliers',
          },
          {
            label: 'On-time delivery rate',
            value: '-',
            note: 'Definition and receipt evidence required',
          },
        ]}
      />
      <div className="p-filter-bar">
        <SearchField
          label="Search purchase history"
          placeholder="Search PO / supplier..."
          value={search}
          onChange={onSearch}
        />
        <SelectField
          label="History status"
          value={status}
          onChange={setStatus}
          options={orderStatuses.map((value) => ({ value, label: value }))}
        />
        <SelectField
          label="History supplier"
          value={supplier}
          onChange={setSupplier}
          options={data.suppliers.map((item) => ({ value: item.id, label: item.name }))}
        />
        <SelectField
          label="History period"
          value={period}
          onChange={setPeriod}
          options={[...new Set(data.orders.map((order) => order.createdOn.slice(0, 7)))]
            .sort()
            .reverse()
            .map((value) => ({ value, label: value }))}
        />
        <label className="p-filter-field">
          <span className="p01-sr-only">History scope</span>
          <select
            aria-label="History scope"
            value={scope}
            onChange={(event) => setScope(event.target.value)}
          >
            <option value="historical">Received / Closed history</option>
            <option value="all">All order activity (includes drafts)</option>
          </select>
        </label>
      </div>
      {route.queue && (
        <Information title="Dashboard work queue">
          <p>Showing records flagged for {queueLabels[route.queue]}. This is a read-only queue.</p>
          <button onClick={() => navigate({ screen: 'P08' })}>Clear queue filter</button>
        </Information>
      )}
      <div className="p01-columns p-two-column">
        <Panel
          title="Purchase order history"
          subtitle="Historical orders and local draft activity remain clearly distinguished."
        >
          <RecordList
            key={[search, status, supplier, scope, period].join('|')}
            records={records}
            render={(order) => (
              <RecordButton
                selected={selected?.id === order.id}
                title={`${order.reference} - ${supplierName(data, order.supplierId)}`}
                note={`${dateLabel(order.createdOn)} - ${order.origin === 'local' ? 'Local simulated draft' : 'Fictional recorded order'}`}
                status={order.status}
                onClick={() => setSelectedId(order.id)}
              />
            )}
          />
          {selected && (
            <Information title={`Selected record - ${selected.reference}`}>
              <p>{selected.note}</p>
              <button onClick={() => navigate({ screen: 'P05', orderId: selected.id })}>
                View PO details
              </button>
            </Information>
          )}
        </Panel>
        <Panel
          title="Supplier performance"
          subtitle="Descriptive record counts only; performance formulas are unresolved."
        >
          <ul className="p-record-list">
            {data.suppliers.map((item) => {
              const orders = data.orders.filter((order) => order.supplierId === item.id)
              return (
                <li className="p-stat-record" key={item.id}>
                  <strong>{item.name}</strong>
                  <p>
                    {orders.length} recorded orders;{' '}
                    {orders.filter((order) => order.status === 'Closed').length} closed.
                  </p>
                  <p>
                    Last recorded order:{' '}
                    {orders.length
                      ? dateLabel(
                          orders
                            .map((order) => order.createdOn)
                            .sort()
                            .at(-1)!,
                        )
                      : 'None'}
                  </p>
                </li>
              )
            })}
          </ul>
          <Information title="Measurement prerequisites">
            <p>
              On-time rate, average lead time, and supplier scores require agreed delivery dates,
              receipt timestamps, and definitions (TBD-22). They are not calculated.
            </p>
          </Information>
          <button className="p01-primary" disabled={!records.length} onClick={exportHistory}>
            Export purchase history CSV
          </button>
        </Panel>
      </div>
      <ActionBar
        title="Purchase history and performance"
        note="Browser drafts are not shared transactions."
      >
        <button onClick={() => navigate({ screen: 'P03' })}>View purchasing reports</button>
        <button
          className="p01-primary"
          disabled={!selected}
          onClick={() => navigate({ screen: 'P05', orderId: selected?.id })}
        >
          Open selected order
        </button>
      </ActionBar>
    </>
  )
}
