import { useState } from 'react'
import { ConfirmStatusModal, OrderDetailsModal } from '../components/orders/OrderModals'
import { DeliveriesTable, OrdersTable, ReturnsTable } from '../components/orders/OrderTables'
import { OrderIcon } from '../components/orders/OrderUI'
import type { OrderResponse } from '../components/orders/statusChoices'
import { SupplyWorkflow } from '../components/orders/SupplyWorkflow'
import {
  DemoDeliveryModal,
  DemoReturnModal,
  WarehouseRecordModal,
} from '../components/orders/WarehouseRecordModals'
import { sampleDeliveries, sampleOrders, sampleReturns } from '../data/demo/orders'
import { deliveryRecords, orderRecords, returnRecords } from '../services/orderRecords'
import { formatCount, match } from '../services/presentation'
import type { Portal } from '../types/portal'

type OpenRecord =
  | { type: 'order'; id: string }
  | { type: 'confirm'; id: string; selected: OrderResponse }
  | { type: 'delivery'; id: string }
  | { type: 'return'; id: string }

/** Real mode gets "live" with the supplier's own records. Without it the page shows sample records. */
export function SupplierPurchaseOrders({ search = '', live }: { search?: string; live?: Portal }) {
  const [demoOrders, setDemoOrders] = useState(sampleOrders)
  const [opened, setOpened] = useState<OpenRecord | null>(null)
  const [toast, setToast] = useState('')
  const close = () => setOpened(null)

  const orders = live ? orderRecords(live.data) : demoOrders
  const deliveries = live ? deliveryRecords(live.data) : sampleDeliveries
  const returns = live ? returnRecords(live.data) : sampleReturns
  const company = live
    ? live.data.profile.company || live.data.profile.name
    : 'LankaTrade Distributors'

  const matchingOrders = orders.filter((order) =>
    match(search, order.id, order.product, order.status),
  )
  // The demo metric starts at 3, because the sample list shows only some of the open orders.
  const awaiting = live
    ? orders.filter((order) => order.status === 'Awaiting reply').length
    : orders[0].status === 'Awaiting reply'
      ? 3
      : 2

  const order = orders.find((item) => item.id === opened?.id)
  const issued = live?.data.orders.find((item) => item.reference === order?.id)
  const delivery =
    opened?.type === 'delivery' ? deliveries.find((item) => item.id === opened.id) : undefined
  const returned =
    opened?.type === 'return' ? returns.find((item) => item.id === opened.id) : undefined

  const confirmUpdate = async (id: string, status: OrderResponse, note: string) => {
    if (live) {
      const body = { version: issued?.version, status, note }
      if (!issued || !(await live.save(`orders/${issued.id}/response`, body))) return
      setToast(`${id} · ${status}. Purchasing has been notified.`)
    } else {
      setDemoOrders((current) =>
        current.map((item) => (item.id === id ? { ...item, status } : item)),
      )
      setToast(
        `${id} status changed to ${status} in this demo. Purchasing Manager notification is a preview only${note.trim() ? ' (note included)' : ''}.`,
      )
    }
    close()
  }

  return (
    <div className="spo-page" data-figma-node="872:3823">
      <div className="spo-company-tag">{company}</div>
      <section className="spo-policy" aria-label="Warehouse delivery policy">
        <span className="spo-policy-rail" />
        <span className="spo-policy-icon">
          <OrderIcon name="warehouse" size={24} />
        </span>
        <div>
          <strong>
            {live
              ? 'Ship to the warehouse named on each order'
              : 'Delivery destination: AUREVIX Central Warehouse ONLY'}
          </strong>
          <p>
            Purchasing Manager issues POs · Supplier dispatches directly to warehouse · Returns come
            from warehouse inspection.
          </p>
        </div>
      </section>
      <section className="spo-metrics" aria-label="Purchase order statistics">
        {[
          {
            label: 'TOTAL PURCHASE ORDERS',
            value: live ? formatCount(orders.length) : '07',
            detail: 'Issued by Purchasing Manager',
            tone: 'blue',
            icon: 'clipboard',
          },
          {
            label: 'AWAITING RESPONSE',
            value: formatCount(awaiting),
            detail: 'Review and confirm supply',
            tone: 'orange',
            icon: 'clock',
          },
          {
            label: 'UNITS SUPPLIED',
            value: live ? formatCount(deliveries.reduce((n, d) => n + d.received, 0)) : '304',
            detail: 'Recent warehouse receipts',
            tone: 'green',
            icon: 'truck',
          },
          {
            label: 'RETURN REQUESTS',
            value: live ? formatCount(returns.length) : '02',
            detail: 'Damage / expiry reported',
            tone: 'red',
            icon: 'return',
          },
        ].map((metric) => (
          <article key={metric.label} className={`spo-metric spo-${metric.tone}`}>
            <span className="spo-metric-label">{metric.label}</span>
            <span className="spo-metric-icon">
              <OrderIcon name={metric.icon} size={21} />
            </span>
            <strong>{metric.value}</strong>
            <small>{metric.detail}</small>
          </article>
        ))}
      </section>

      <OrdersTable
        orders={matchingOrders}
        live={Boolean(live)}
        onOpen={(id) => setOpened({ type: 'order', id })}
      />

      <div className="spo-two-column">
        <DeliveriesTable
          deliveries={deliveries}
          live={Boolean(live)}
          onOpen={(id) => setOpened({ type: 'delivery', id })}
        />
        <SupplyWorkflow live={Boolean(live)} />
      </div>

      <ReturnsTable
        returns={returns}
        live={Boolean(live)}
        onOpen={(id) => setOpened({ type: 'return', id })}
      />

      <section className="spo-card spo-responsibilities">
        <span className="spo-responsibility-icon">
          <OrderIcon name="info" size={24} />
        </span>
        <div>
          <h2>Supplier responsibilities</h2>
          <p>
            Review Purchasing Manager POs, confirm available quantities, dispatch to{' '}
            {live ? 'the assigned warehouse' : 'Central Warehouse'}, and follow up on inspected
            returns.
          </p>
          {!live && (
            <small>
              Illustrative records only · No real orders, deliveries, returns or warehouse stock are
              changed by this Figma prototype.
            </small>
          )}
        </div>
      </section>

      {toast && (
        <div className="spo-toast" role="status">
          <OrderIcon name="check" size={20} />
          <div>
            <strong>{live ? 'Order updated' : 'Demo status updated'}</strong>
            <p>{toast}</p>
          </div>
          <button aria-label="Dismiss message" type="button" onClick={() => setToast('')}>
            <OrderIcon name="close" size={16} />
          </button>
        </div>
      )}

      {opened?.type === 'order' && order && (
        <OrderDetailsModal
          order={order}
          issued={issued}
          company={company}
          onSelect={(selected) => setOpened({ type: 'confirm', id: order.id, selected })}
          onClose={close}
        />
      )}
      {opened?.type === 'confirm' && order && (
        <ConfirmStatusModal
          order={order}
          selected={opened.selected}
          live={live}
          onConfirm={(note) => void confirmUpdate(order.id, opened.selected, note)}
          onChangeSelection={() => setOpened({ type: 'order', id: order.id })}
          onClose={close}
        />
      )}
      {live && (delivery || returned) && (
        <WarehouseRecordModal delivery={delivery} returned={returned} onClose={close} />
      )}
      {!live && delivery && <DemoDeliveryModal delivery={delivery} onClose={close} />}
      {!live && returned && <DemoReturnModal returned={returned} onClose={close} />}
    </div>
  )
}
