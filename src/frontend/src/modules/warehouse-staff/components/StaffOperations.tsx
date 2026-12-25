import { useState } from 'react'
import { WarehouseStaffPanel } from './WarehouseStaffChrome'
import { useWarehouseStaff, type WarehouseProduct } from '../data/warehouseStaffStore'
import type { StaffOperations } from '../data/warehouseStaffDemo'
import type { PickingTaskApi } from '../../../services/api/warehouseService'

export function PickingPanel() {
  const { live, refreshStaffWarehouse } = useWarehouseStaff()
  if (!live) return null
  return (
    <WarehouseStaffPanel
      title="My picking & packing"
      description="Assigned request lines · Quantities are cumulative"
      extra={
        <button
          type="button"
          className="ws-btn-secondary"
          onClick={() => void refreshStaffWarehouse()}
        >
          Refresh
        </button>
      }
    >
      {!live.pickingTasks.length && <p>No picking tasks assigned.</p>}
      {live.pickingTasks.map((task) => (
        <Pick key={task.id + task.status + task.pickedQty} task={task} live={live} />
      ))}
    </WarehouseStaffPanel>
  )
}

function Pick({ task, live }: { task: PickingTaskApi; live: StaffOperations }) {
  const { id, status, pickedQty, approvedQty } = task
  const [barcode, setBarcode] = useState('')
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  return (
    <article className="ws-operation">
      <div className="ws-operation-caption">
        <strong>
          {task.productName} · {task.sku}
        </strong>
        <span className="ws-pill ws-pill--blue">{status}</span>
      </div>
      <small>
        {id} · {task.requestId} · {task.branchName} · {pickedQty} of {approvedQty} picked
      </small>
      <p>
        {[
          task.storageLocation,
          task.rackShelf,
          task.batchNumber,
          task.expiryDate,
          task.packingSlipId,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {task.discrepancyNote && <p>Discrepancy — {task.discrepancyNote}</p>}
      {(status === 'Pending' || status === 'Discrepancy') && (
        <button className="ws-btn-primary" onClick={() => void live.startPicking(id)}>
          {status === 'Pending' ? 'Start picking' : 'Resume picking'}
        </button>
      )}
      {status === 'In Progress' && (
        <form
          className="ws-form-grid"
          onSubmit={(event) => {
            event.preventDefault()
            if (!task.barcode || barcode.trim() !== task.barcode)
              return setError('Barcode does not match this task.')
            setError('')
            void live.confirmPicked(id, Number(qty), barcode.trim())
          }}
        >
          <label>
            Scan item barcode
            <input required value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          </label>
          <label>
            Total picked
            <input
              type="number"
              required
              min={pickedQty + 1}
              max={approvedQty}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="ws-btn-primary">Confirm quantity</button>
        </form>
      )}
      {(status === 'Pending' || status === 'In Progress') && (
        <form
          className="ws-form-grid"
          onSubmit={(event) => {
            event.preventDefault()
            if (note.trim()) void live.discrepancy(id, note.trim())
          }}
        >
          <label>
            Discrepancy note
            <input
              required
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button className="ws-btn-secondary" disabled={!note.trim()}>
            Report discrepancy
          </button>
        </form>
      )}
      {status === 'Picked' && (
        <button className="ws-btn-primary" onClick={() => void live.startPacking(id)}>
          Start packing
        </button>
      )}
      {status === 'Packing' && (
        <button className="ws-btn-primary" onClick={() => void live.completePacking(id)}>
          Complete packing
        </button>
      )}
      {status === 'Packed' && <p>Awaiting manager dispatch.</p>}
    </article>
  )
}

export function AdjustmentPanel({ item }: { item?: WarehouseProduct }) {
  const { live } = useWarehouseStaff()
  const [sent, setSent] = useState(false)
  if (!live) return null
  return (
    <WarehouseStaffPanel
      title="Stock adjustments"
      description="Submit a count for manager review. The request leaves the stock balance unchanged."
    >
      {item ? (
        <form
          className="ws-form-grid"
          onChange={() => setSent(false)}
          onSubmit={async (event) => {
            event.preventDefault()
            const form = event.currentTarget
            const data = new FormData(form)
            if (
              await live.adjust({
                sku: item.sku,
                product: item.name,
                recordedQty: item.stock,
                location: [item.zone, item.bin].filter(Boolean).join(' / ') || item.sku,
                countedQty: Number(data.get('count')),
                reason: String(data.get('reason')).trim(),
              })
            ) {
              form.reset()
              setSent(true)
            }
          }}
        >
          <label>
            Counted units · {item.sku} ({item.stock} on record)
            <input type="number" name="count" min="0" max="1000000" required />
          </label>
          <label>
            Reason
            <select required name="reason">
              {[
                'Cycle count discrepancy',
                'Damaged goods',
                'Packaging tear',
                'Spillage',
                'Missing items',
              ].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <button className="ws-btn-primary">Submit adjustment</button>
          {sent && <span role="status">Adjustment submitted.</span>}
        </form>
      ) : (
        <p>Identify a product to submit an adjustment.</p>
      )}
      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>Request</th>
              <th>SKU</th>
              <th>Recorded</th>
              <th>Counted</th>
              <th>Reason</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {!live.adjustments.length && (
              <tr>
                <td colSpan={6}>No adjustment requests.</td>
              </tr>
            )}
            {live.adjustments.map((a) => (
              <tr key={a.id}>
                <td>{a.id}</td>
                <td>{a.sku}</td>
                <td>{a.recordedQty}</td>
                <td>{a.countedQty}</td>
                <td>{a.reason}</td>
                <td>{a.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WarehouseStaffPanel>
  )
}

export function ReceivingPanel() {
  const { live, products } = useWarehouseStaff()
  const [reference, select] = useState('')
  const [message, setMessage] = useState('')
  if (!live) return null
  const orders =
    live.inboundPurchaseOrders?.filter((o) => o.lines.some((l) => l.receivedQty < l.orderedQty)) ??
    []
  const requests = live.replenishments?.filter((r) => r.status !== 'Received') ?? []
  const po = orders.find((o) => o.reference === reference)
  const request = requests.find((r) => r.id === reference)
  const outstanding = po?.lines.filter((l) => l.orderedQty > l.receivedQty) ?? []
  return (
    <WarehouseStaffPanel
      title="Receive inbound goods"
      description="Record received units against a purchase order or replenishment request."
    >
      {!orders.length && !requests.length ? (
        <p>No outstanding deliveries.</p>
      ) : (
        <form
          className="ws-form-grid"
          onSubmit={async (event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const item = products.find((i) => i.sku === data.get('sku'))
            const lines = po
              ? outstanding
                  .map((line) => ({
                    sku: line.productCode,
                    productName: line.productName,
                    orderedQty: line.orderedQty,
                    receivedQty: Number(data.get('qty-' + line.productCode)),
                    batchNumber: String(data.get('batch-' + line.productCode) ?? ''),
                  }))
                  .filter((l) => l.receivedQty > 0)
              : request && item
                ? [
                    {
                      sku: item.sku,
                      productName: item.name,
                      orderedQty: Number(data.get('ordered')),
                      receivedQty: Number(data.get('received')),
                      batchNumber: String(data.get('batch') ?? ''),
                    },
                  ]
                : []
            if (!lines.length) return setMessage('Enter at least one received quantity.')
            setMessage('')
            if (
              await live.receive({
                linkedReference: reference,
                supplierName: po?.supplierName ?? String(data.get('supplier')).trim(),
                lines,
              })
            ) {
              select('')
              setMessage('Receipt recorded.')
            }
          }}
        >
          <label className="ws-col-full">
            Delivery reference
            <select
              value={reference}
              required
              onChange={(e) => {
                select(e.target.value)
                setMessage('')
              }}
            >
              <option value="">Select delivery</option>
              {orders.map((o) => (
                <option key={o.id} value={o.reference}>
                  {o.reference} · {o.supplierName} · {o.status}
                </option>
              ))}
              {requests.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {r.items} · {r.qty} · {r.status}
                </option>
              ))}
            </select>
          </label>
          {outstanding.map((l) => (
            <div key={reference + l.productCode} className="ws-form-grid ws-col-full">
              <label>
                {l.productCode} · {l.productName} · {l.orderedQty - l.receivedQty} {l.unit}{' '}
                outstanding
                <input
                  type="number"
                  min="0"
                  max={l.orderedQty - l.receivedQty}
                  name={'qty-' + l.productCode}
                />
              </label>
              <label>
                Batch number
                <input name={'batch-' + l.productCode} maxLength={64} />
              </label>
            </div>
          ))}
          {request && (
            <div key={reference} className="ws-form-grid ws-col-full">
              <label>
                Stock item
                <select name="sku" required>
                  <option value="">Select SKU</option>
                  {products.map((p) => (
                    <option key={p.sku} value={p.sku}>
                      {p.sku} · {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Supplier
                <input name="supplier" required maxLength={160} />
              </label>
              <label>
                Outstanding units
                <input name="ordered" type="number" min="1" required />
              </label>
              <label>
                Received units
                <input name="received" type="number" min="1" required />
              </label>
              <label>
                Batch number
                <input name="batch" maxLength={64} />
              </label>
            </div>
          )}
          {(po || request) && <button className="ws-btn-primary">Record receipt</button>}
        </form>
      )}
      {message && <p role="status">{message}</p>}
      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>Receipt</th>
              <th>Reference</th>
              <th>Supplier</th>
              <th>Items</th>
              <th>Quantity</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {!live.goodsReceipts?.length && (
              <tr>
                <td colSpan={6}>No receipts recorded.</td>
              </tr>
            )}
            {live.goodsReceipts?.map((r) => (
              <tr key={r.ref}>
                <td>{r.ref}</td>
                <td>{r.linked}</td>
                <td>{r.supplier}</td>
                <td>{r.items}</td>
                <td>{r.qty}</td>
                <td>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WarehouseStaffPanel>
  )
}
