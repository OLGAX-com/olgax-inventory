import { useState } from 'react'
import type { InboundPurchaseOrderApi } from '../../../../services/api/warehouseApiTypes'
import { outstandingQuantity } from './goodsReceiptRules'
import { useWarehouse } from '../../data/warehouseStore'

/** Received stock, with the purchase orders that can still be received. */
export function GoodsReceiptsSection({
  onRecord,
  onReceiveOrder,
}: {
  onRecord: () => void
  onReceiveOrder: (order: InboundPurchaseOrderApi) => void
}) {
  const { goodsReceipts, inboundPurchaseOrders, isRealMode } = useWarehouse()
  const [status, setStatus] = useState('All')
  const visibleReceipts = goodsReceipts.filter((row) => status === 'All' || row.status === status)

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
            Received Inventory & Inbound Purchase Orders
          </h3>
          <p>Stock received from Purchasing Manager / Suppliers after replenishment approval.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="wm-pill-tabs">
            {['All', 'Received', 'Partially Received'].map((st) => (
              <button
                key={st}
                type="button"
                className={`wm-pill-tab ${status === st ? 'active' : ''}`}
                onClick={() => setStatus(st)}
              >
                {st}
              </button>
            ))}
          </div>
          <button type="button" className="wm-btn wm-btn--primary wm-btn--sm" onClick={onRecord}>
            + Record Goods Receipt
          </button>
        </div>
      </div>

      {isRealMode && inboundPurchaseOrders.length > 0 && (
        <InboundOrdersTable orders={inboundPurchaseOrders} onReceive={onReceiveOrder} />
      )}

      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Receiving Ref</th>
              <th>Linked Replenishment</th>
              <th>Received Items</th>
              <th>Received Date</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {isRealMode && visibleReceipts.length === 0 && (
              <tr>
                <td className="wm-empty-cell" colSpan={5}>
                  No goods receipts match this view.
                </td>
              </tr>
            )}
            {visibleReceipts.map((row) => (
              <tr key={row.ref}>
                <td>
                  <strong>{row.ref}</strong>
                </td>
                <td className="wm-td-muted">{row.linked}</td>
                <td>
                  <strong>{row.items}</strong>
                  <small className="wm-d-block wm-td-muted">{row.qty}</small>
                </td>
                <td className="wm-td-muted">{row.date}</td>
                <td>
                  <span
                    className={`wm-status-pill ${
                      row.status === 'Received'
                        ? 'wm-status-pill--approved'
                        : 'wm-status-pill--pending'
                    }`}
                  >
                    <span className="wm-status-dot" />
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function InboundOrdersTable({
  orders,
  onReceive,
}: {
  orders: InboundPurchaseOrderApi[]
  onReceive: (order: InboundPurchaseOrderApi) => void
}) {
  return (
    <div style={{ marginBottom: '16px' }}>
      <div
        style={{
          fontSize: '12px',
          fontWeight: 700,
          color: 'var(--wm-muted)',
          marginBottom: '8px',
        }}
      >
        LIVE PURCHASING ORDERS IN SYSTEM ({orders.length})
      </div>
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>PO Reference</th>
              <th>Supplier</th>
              <th>Items Ordered</th>
              <th>PO Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((po) => (
              <tr key={po.id}>
                <td>
                  <strong>{po.reference}</strong>
                </td>
                <td>{po.supplierName}</td>
                <td>
                  {po.lines
                    .map((l) => `${l.productName} (${l.receivedQty}/${l.orderedQty})`)
                    .join(', ')}
                </td>
                <td>
                  <span className="wm-status-pill wm-status-pill--blue">{po.status}</span>
                </td>
                <td>
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline wm-btn--xs"
                    disabled={
                      po.status === 'Draft' ||
                      po.status === 'Received' ||
                      !po.lines.some((line) => outstandingQuantity(line) > 0)
                    }
                    onClick={() => onReceive(po)}
                  >
                    Receive Goods
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
