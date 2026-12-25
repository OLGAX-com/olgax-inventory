import {
  statusTone,
  type DeliveryRecord,
  type OrderRecord,
  type ReturnRecord,
} from '../../services/orderRecords'
import { CardHeading, EmptyRows, OrderTable, Pill, RowButton } from './OrderUI'

type TableProps = {
  /** Real mode names the warehouse of each order. The demo data has only one warehouse. */
  live: boolean
  onOpen: (id: string) => void
}

export function OrdersTable({ orders, live, onOpen }: TableProps & { orders: OrderRecord[] }) {
  return (
    <section className="spo-card spo-requests">
      <CardHeading
        title="Purchase Requests from Purchasing Manager"
        subtitle={`Requests issued by Purchasing Manager for ${live ? 'warehouse' : 'Central Warehouse'} delivery.`}
        badge={<span className="spo-heading-badge spo-blue">PURCHASING MANAGER</span>}
      />
      <OrderTable
        className="spo-orders-table"
        columns={[
          'PURCHASE ORDER',
          'PRODUCT / QTY',
          'REQUESTED FOR',
          'DUE DATE',
          'STATUS',
          'DETAILS',
        ]}
      >
        {orders.map((order) => (
          <div className="spo-table-row" key={order.id}>
            <div>
              <strong>{order.id}</strong>
              <small>Issued by Purchasing</small>
            </div>
            <div>
              <span>{order.product}</span>
              <small>{order.quantity} units</small>
            </div>
            <div>
              <span>{order.warehouse ?? 'Central Warehouse'}</span>
            </div>
            <div>
              <span>{order.due}</span>
            </div>
            <div>
              <Pill tone={statusTone(order.status)}>{order.status}</Pill>
            </div>
            <div>
              <RowButton onClick={() => onOpen(order.id)}>View details</RowButton>
            </div>
          </div>
        ))}
        {!orders.length && <EmptyRows>No purchase orders match your search.</EmptyRows>}
      </OrderTable>
      <p className="spo-caption">
        Supplier responses and warehouse receipt quantities are recorded separately.
      </p>
    </section>
  )
}

export function DeliveriesTable({
  deliveries,
  live,
  onOpen,
}: TableProps & { deliveries: DeliveryRecord[] }) {
  return (
    <section className="spo-card spo-deliveries">
      <CardHeading
        title="Goods Supplied to Warehouse"
        subtitle="Recorded deliveries received by the warehouse receiving team."
      />
      <OrderTable
        className="spo-delivery-table"
        columns={['DELIVERY / PO', 'PRODUCT / SENT', 'RECEIVED', 'ACTION']}
      >
        {!deliveries.length && <EmptyRows>No warehouse receipts yet.</EmptyRows>}
        {deliveries.map((delivery) => (
          <div className="spo-table-row" key={delivery.id}>
            <div>
              <strong>{delivery.id}</strong>
              <small>{delivery.po}</small>
            </div>
            <div>
              <span>{delivery.product}</span>
              <small>
                {delivery.shipped} units {live ? 'ordered' : 'shipped'}
              </small>
            </div>
            <div>
              <span>{delivery.received} units</span>
              <small className={`spo-status-text spo-text-${delivery.tone}`}>{delivery.note}</small>
            </div>
            <div>
              <RowButton onClick={() => onOpen(delivery.id)}>Details</RowButton>
            </div>
          </div>
        ))}
      </OrderTable>
      <p className="spo-caption">
        Delivered quantities are subject to warehouse inspection and returns.
      </p>
    </section>
  )
}

export function ReturnsTable({ returns, live, onOpen }: TableProps & { returns: ReturnRecord[] }) {
  return (
    <section className="spo-card spo-returns">
      <CardHeading
        title="Damaged & Expired Returns"
        subtitle={`Products sent back to the supplier after ${live ? 'warehouse' : 'Central Warehouse'} inspection.`}
        badge={<span className="spo-heading-badge spo-red">WAREHOUSE-INITIATED</span>}
      />
      <OrderTable
        className="spo-returns-table"
        columns={['RETURN ID', 'PRODUCT / PO', 'REASON', 'QUANTITY', 'REPORTED ON', 'ACTION']}
      >
        {!returns.length && <EmptyRows>No returns reported.</EmptyRows>}
        {returns.map((item) => (
          <div className="spo-table-row" key={item.id}>
            <div>
              <strong title={item.id}>{live ? 'RET-' + item.id.slice(0, 8) : item.id}</strong>
              <small>{item.po}</small>
            </div>
            <div>
              <strong>{item.product}</strong>
              <small>{item.context}</small>
            </div>
            <div>
              <Pill tone={item.reason === 'Damaged' ? 'red' : 'orange'}>{item.reason}</Pill>
            </div>
            <div>
              <strong>{item.quantity} units</strong>
            </div>
            <div>
              <strong
                className={`spo-return-status spo-text-${item.reason === 'Damaged' ? 'red' : 'orange'}`}
              >
                {item.reportedOn}
              </strong>
            </div>
            <div>
              <RowButton onClick={() => onOpen(item.id)}>View return</RowButton>
            </div>
          </div>
        ))}
      </OrderTable>
      <p className="spo-return-note">
        Warehouse inspection findings are shown here. Credit and replacement outcomes are not
        tracked in this workflow.
      </p>
    </section>
  )
}
