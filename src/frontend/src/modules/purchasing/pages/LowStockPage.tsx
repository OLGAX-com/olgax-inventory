import { useState } from 'react'
import type { PageProps } from './pageTypes'
import {
  Metrics,
  Panel,
  SearchField,
  SelectField,
  RecordList,
  RecordButton,
  DefinitionList,
  Information,
  ActionBar,
} from '../components/WorkspaceUI'
import { findProduct, pendingOrders, warehouseName } from '../utils/workspace'

export function LowStockPage({ data, route, navigate, search, onSearch }: PageProps) {
  const [severity, setSeverity] = useState('')
  const [warehouse, setWarehouse] = useState('')
  const [state, setState] = useState('Active')
  const [selectedId, setSelectedId] = useState(route.alertId ?? '')
  const records = data.alerts.filter((alert) => {
    const product = findProduct(data, alert.productId)!
    return (
      (!severity || alert.severity === severity) &&
      (!warehouse || alert.warehouseId === warehouse) &&
      (!state || alert.state === state) &&
      `${product.name} ${product.sku} ${warehouseName(data, alert.warehouseId)}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
  })
  const selected = records.find((alert) => alert.id === selectedId) ?? records[0]
  const product = selected && findProduct(data, selected.productId)
  const context = selected
    ? { productId: selected.productId, warehouseId: selected.warehouseId, alertId: selected.id }
    : {}
  return (
    <>
      <Metrics
        items={[
          {
            label: 'Low-stock alerts',
            value: data.alerts.length,
            note: 'All fictional shortage records',
          },
          {
            label: 'Critical alerts',
            value: data.alerts.filter((alert) => alert.severity === 'Critical').length,
            note: 'Fixture priority classification',
          },
          {
            label: 'Purchase suggestions',
            value: data.proposals.filter((item) => item.source === 'Suggestion').length,
            note: 'Unapproved replenishment candidates',
          },
        ]}
      />
      <div className="p-filter-bar">
        <SearchField
          label="Search stock alerts"
          placeholder="Search product / SKU..."
          value={search}
          onChange={onSearch}
        />
        <SelectField
          label="Severity"
          value={severity}
          onChange={setSeverity}
          options={['Critical', 'Low', 'Review'].map((value) => ({ value, label: value }))}
        />
        <SelectField
          label="Location"
          value={warehouse}
          onChange={setWarehouse}
          options={data.warehouses.map((item) => ({ value: item.id, label: item.name }))}
        />
        <SelectField
          label="Alert status"
          value={state}
          onChange={setState}
          options={['Active', 'Reviewed'].map((value) => ({ value, label: value }))}
        />
      </div>
      <div className="p01-columns p-two-column">
        <Panel
          title="Low-stock alerts"
          subtitle="Select an alert to review shortage evidence before preparing a draft."
        >
          <RecordList
            key={[search, severity, warehouse, state].join('|')}
            records={records}
            render={(alert) => {
              const item = findProduct(data, alert.productId)!
              return (
                <RecordButton
                  title={`${item.name} - ${item.sku}`}
                  note={`${warehouseName(data, alert.warehouseId)} - On hand: ${alert.onHand} ${item.unit}(s)`}
                  status={alert.severity}
                  selected={alert.id === selected?.id}
                  onClick={() => setSelectedId(alert.id)}
                />
              )
            }}
          />
          <Information title="Alert evaluation">
            <p>
              Check available stock, the configured threshold, reservations, and existing purchase
              orders.
            </p>
            <p>
              No net purchasing quantity is calculated: the replenishment policy is unresolved
              (TBD-11).
            </p>
          </Information>
        </Panel>
        <Panel
          title="Selected shortage details"
          subtitle={product ? `${product.name} - fictional evidence` : 'Select a record'}
        >
          {selected && product ? (
            <>
              <DefinitionList
                items={[
                  ['Product', `${product.name} - ${product.sku}`],
                  ['Location', warehouseName(data, selected.warehouseId)],
                  ['On-hand stock', `${selected.onHand} ${product.unit}(s)`],
                  [
                    'Reorder threshold',
                    `${selected.reorderThreshold} ${product.unit}(s) - fixture configuration`,
                  ],
                  [
                    'Reserved quantity',
                    selected.reserved === null ? 'Not reported' : selected.reserved,
                  ],
                ]}
              />
              <h3 className="p-small-heading">Existing purchase orders</h3>
              {pendingOrders(data, selected).length ? (
                <ul className="p-linked-list">
                  {pendingOrders(data, selected).map(({ order, line }) => (
                    <li key={order.id}>
                      <button onClick={() => navigate({ screen: 'P05', orderId: order.id })}>
                        {order.reference} - {order.status}
                      </button>
                      <p>
                        {line.quantity} on this {order.status === 'Draft' ? 'draft' : 'order'};{' '}
                        {line.receivedQuantity === null
                          ? 'received quantity not reported'
                          : `${line.receivedQuantity} received (fixture)`}
                        .
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p01-muted">No matching open orders in the demo records.</p>
              )}
              <p className="p-caution">
                Review existing replenishment before preparing another draft. No stock is changed
                here.
              </p>
              <button
                className="p01-primary"
                onClick={() => navigate({ screen: 'P07', ...context })}
              >
                View purchase suggestions
              </button>
            </>
          ) : (
            <p className="p01-empty">No alert selected.</p>
          )}
        </Panel>
      </div>
      <ActionBar
        title="Low-stock review"
        note="Preparation only; no purchasing decision or supplier message is sent."
      >
        <button disabled={!selected} onClick={() => navigate({ screen: 'P06', ...context })}>
          Compare suppliers
        </button>
        <button
          className="p01-primary"
          disabled={!selected}
          onClick={() => navigate({ screen: 'P04', ...context })}
        >
          Prepare purchase draft
        </button>
      </ActionBar>
    </>
  )
}
