import { useState } from 'react'
import { TrackedOrderModal } from '../components/tracking/TrackedOrderModal'
import { TrackingWorkflow } from '../components/tracking/TrackingWorkflow'
import { useOrderUpdates } from '../components/tracking/useOrderUpdates'
import {
  Banner,
  Metrics,
  Note,
  Panel,
  RowAction,
  Table,
  TableCell,
  TableRow,
  Tag,
} from '../components/ui/SupplierUI'
import { amount, formatCount, match, product, quantity, stage } from '../services/presentation'
import type { Portal, PortalOrder } from '../types/portal'

/** Why an order can or cannot be invoiced now. */
function invoiceStatus(order: PortalOrder) {
  if (order.invoicedAt) return 'Sent'
  if (order.canInvoice) return 'Ready to send'
  return order.returns.length ? 'Return reported' : 'On hold'
}

export function LiveTracking({ portal, search }: { portal: Portal; search: string }) {
  const orders = portal.data.orders.filter(
    (order) => order.response === 'Accepted' || order.receipts.length,
  )
  const rows = orders.filter((order) =>
    match(search, order.reference, product(order), order.warehouse, stage(order)),
  )
  const [currentId, setCurrentId] = useState('')
  const [opened, setOpened] = useState<{ order: PortalOrder; status: string }>()
  const [notice, setNotice] = useState('')
  const current =
    rows.find((order) => order.id === currentId) ?? rows.find((order) => order.shipments.length)
  const updates = useOrderUpdates(portal, (savedNotice) => {
    setNotice(savedNotice)
    setOpened(undefined)
  })
  const open = (order: PortalOrder, status = '') => {
    updates.clearError()
    setOpened({ order, status })
  }
  return (
    <div className="srm-page srm-tracking">
      <div className="srm-floating-badge">MANUAL UPDATE</div>
      <Banner
        icon="truck"
        title="Supplier updates dispatch status · Purchasing Manager receives an alert after confirmation"
        subtitle="Supplier-reported tracking is manual, not GPS-live. Warehouse staff alone confirm actual receipt and inspection."
      />
      <Metrics
        items={[
          {
            label: 'ORDERS IN TRACKING',
            value: formatCount(orders.length),
            detail: 'Accepted or received',
            icon: 'clipboard',
            tone: 'blue',
          },
          {
            label: 'IN TRANSIT',
            value: formatCount(orders.filter((order) => stage(order) === 'In Transit').length),
            detail: 'Supplier-reported movement',
            icon: 'truck',
            tone: 'orange',
          },
          {
            label: 'WAREHOUSE RECEIVED',
            value: formatCount(orders.filter((order) => order.received).length),
            detail: 'Fully received',
            icon: 'check',
            tone: 'green',
          },
          {
            label: 'INVOICES READY',
            value: formatCount(orders.filter((order) => order.canInvoice).length),
            detail: 'Available to send',
            icon: 'receipt',
            tone: 'teal',
          },
        ]}
      />
      {notice && <Note>{notice}</Note>}
      <Panel title="Track Supplier Orders" badge={<Tag>SUPPLIER UPDATES</Tag>}>
        <Table
          className="srm-table-tracking"
          columns={['ORDER', 'PRODUCT / QTY', 'CURRENT STATUS', 'WAREHOUSE RECEIPT', 'ACTION']}
        >
          {rows.map((order) => (
            <TableRow
              key={order.id}
              items={[
                order.reference,
                <TableCell primary={product(order)} secondary={quantity(order) + ' units'} />,
                <Tag>{stage(order)}</Tag>,
                <TableCell
                  primary={order.warehouse}
                  secondary={order.receipts.length + ' receipt lines'}
                />,
                <RowAction
                  onClick={() => {
                    setCurrentId(order.id)
                    open(order)
                  }}
                >
                  Details
                </RowAction>,
              ]}
            />
          ))}
          {!rows.length && <p className="sp-live-empty">No matching accepted orders.</p>}
        </Table>
      </Panel>
      <div className="srm-track-grid">
        <TrackingWorkflow />
        <Panel
          title="Update Order Status"
          subtitle="Choose an accepted order and confirm the next shipment update."
        >
          {current ? (
            <>
              <label className="srm-field">
                Order
                <select value={current.id} onChange={(e) => setCurrentId(e.target.value)}>
                  {rows.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.reference} · {order.warehouse}
                    </option>
                  ))}
                </select>
              </label>
              <div className="srm-shipment-summary">
                <strong>{product(current)}</strong>
                <Tag>{stage(current)}</Tag>
                <small>{current.note}</small>
              </div>
              <div className="srm-track-status-grid">
                {current.shipments.map((status) => (
                  <button
                    key={status}
                    className="srm-track-choice"
                    type="button"
                    onClick={() => open(current, status)}
                  >
                    {status}
                  </button>
                ))}
              </div>
              {!current.shipments.length && <p>Warehouse confirmation controls receipt.</p>}
            </>
          ) : (
            <p>No pending shipment updates.</p>
          )}
        </Panel>
      </div>
      <Panel
        title="Digital Invoices"
        subtitle="Orders need a matching full warehouse receipt before invoicing."
      >
        <Table
          className="srm-table-invoice"
          columns={['ORDER', 'PRODUCT / QTY', 'UNIT PRICE', 'TOTAL', 'STATUS', 'ACTIONS']}
        >
          {rows.map((order) => (
            <TableRow
              key={order.id}
              items={[
                order.reference,
                <TableCell primary={product(order)} secondary={quantity(order) + ' units'} />,
                order.lines.length === 1 ? amount(order.lines[0].unitPrice) : 'See details',
                amount(order.total),
                <Tag>{invoiceStatus(order)}</Tag>,
                <RowAction onClick={() => open(order)}>Review</RowAction>,
              ]}
            />
          ))}
          {!rows.length && <p className="sp-live-empty">No matching orders.</p>}
        </Table>
      </Panel>
      {opened && (
        <TrackedOrderModal
          order={opened.order}
          initialStatus={opened.status}
          updates={updates}
          onClose={() => setOpened(undefined)}
        />
      )}
    </div>
  )
}
