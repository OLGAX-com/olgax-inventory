import { useEffect, useState } from 'react'
import { WarehouseStaffPanel } from './WarehouseStaffChrome'
import { useWarehouseStaff, type WarehouseProduct } from '../data/warehouseStaffStore'
import type { StaffOperations } from '../data/warehouseStaffDemo'
import type { PickingTaskApi } from '../../../services/api/warehouseService'
import { formatWarehouseLocalDateTime } from '../../warehouse/data/expiryRulesAndSpecs'

export function PickingPanel() {
  const { live, refreshStaffWarehouse } = useWarehouseStaff()
  if (!live) return null
  return <WarehouseStaffPanel title="Picking & Packing · Approved Branch Requests" description="Approved branch requests assigned for picking and packing · Quantities are cumulative"
    extra={<button type="button" className="ws-btn-secondary" onClick={() => void refreshStaffWarehouse()}>Refresh</button>}>
    {!live.pickingTasks.length && <p>No approved picking &amp; packing tasks assigned yet.</p>}
    {live.pickingTasks.map(task => <Pick key={task.id + task.status + task.pickedQty} task={task} live={live} />)}
  </WarehouseStaffPanel>
}

function Pick({ task, live }: { task: PickingTaskApi; live: StaffOperations }) {
  const { id, status, pickedQty, approvedQty } = task
  const [barcode, setBarcode] = useState('')
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  return <article className="ws-operation">
    <div className="ws-operation-caption">
      <strong>{task.productName} · {task.sku}</strong>
      <span className="ws-pill ws-pill--blue">{status}</span>
    </div>
    <small>{id} · {task.requestId} · {task.branchName} · {pickedQty} of {approvedQty} picked</small>
    <p>{[task.barcode ? `Barcode: ${task.barcode}` : '', task.storageLocation, task.rackShelf, task.batchNumber, task.expiryDate, task.packingSlipId].filter(Boolean).join(' · ')}</p>
    {task.discrepancyNote && <p>Discrepancy — {task.discrepancyNote}</p>}
    {(status === 'Pending' || status === 'Discrepancy') &&
      <button className="ws-btn-primary" onClick={() => void live.startPicking(id)}>
        {status === 'Pending' ? 'Start picking' : 'Resume picking'}
      </button>}
    {status === 'In Progress' && <form className="ws-form-grid" onSubmit={event => {
      event.preventDefault()
      if (!task.barcode || barcode.trim() !== task.barcode) return setError('Barcode does not match this task.')
      setError('')
      void live.confirmPicked(id, Number(qty), barcode.trim())
    }}>
      <label>Scan item barcode<input required value={barcode} onChange={e => setBarcode(e.target.value)} /></label>
      <label>Total picked<input type="number" required min={pickedQty + 1} max={approvedQty} value={qty} onChange={e => setQty(e.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button className="ws-btn-primary">Confirm quantity</button>
    </form>}
    {(status === 'Pending' || status === 'In Progress') && <form className="ws-form-grid" onSubmit={event => {
      event.preventDefault()
      if (note.trim()) void live.discrepancy(id, note.trim())
    }}>
      <label>Discrepancy note<input required maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
      <button className="ws-btn-secondary" disabled={!note.trim()}>Report discrepancy</button>
    </form>}
    {status === 'Picked' && <button className="ws-btn-primary" onClick={() => void live.startPacking(id)}>Start packing</button>}
    {status === 'Packing' && <button className="ws-btn-primary" onClick={() => void live.completePacking(id)}>Complete packing</button>}
    {status === 'Packed' && <div className="ws-branch-actions-bar">
      <button type="button" className="ws-btn-secondary" onClick={() => void live.reopenPacking(id)}>Edit / Cancel</button>
      <button type="button" className="ws-btn-primary" onClick={() => void live.submitDispatch(id)}>Done · Ready for Dispatch</button>
    </div>}
    {status === 'Ready for Dispatch' && <p>Awaiting manager dispatch approval.</p>}
    {status === 'On Hold' && <p>Dispatch placed on hold by Warehouse Manager.</p>}
    {status === 'Completed' && <p>Approved and dispatched.</p>}
  </article>
}

export function AdjustmentPanel({ item }: { item?: WarehouseProduct }) {
  const { live, products, refreshStaffWarehouse } = useWarehouseStaff()
  const [selectedSku, setSelectedSku] = useState(item?.sku ?? products[0]?.sku ?? '')
  const [receiptQty, setReceiptQty] = useState('')
  const [boxQty, setBoxQty] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [nowIso, setNowIso] = useState(() => new Date().toISOString())

  useEffect(() => {
    const timer = window.setInterval(() => setNowIso(new Date().toISOString()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  if (!live) return null

  const activeTarget = products.find((p) => p.sku === selectedSku) || item || products[0]
  const parsedReceipt = receiptQty === '' ? NaN : Number(receiptQty)
  const parsedBox = boxQty === '' ? NaN : Number(boxQty)
  const variance =
    Number.isFinite(parsedReceipt) && Number.isFinite(parsedBox)
      ? parsedBox - parsedReceipt
      : null

  return <WarehouseStaffPanel
    title="Stock correction request"
    description="Submit a correction request when the quantity on the supplier receipt differs from the actual quantity in the box. Leaves recorded stock unchanged until approved."
    extra={<button type="button" className="ws-btn-secondary" onClick={() => void refreshStaffWarehouse()}>Refresh</button>}
  >
    {activeTarget ? <form className="ws-form-grid" onSubmit={async event => {
      event.preventDefault()
      setSent(false)
      if (!Number.isInteger(parsedReceipt) || parsedReceipt < 0 || !Number.isInteger(parsedBox) || parsedBox < 0) {
        setError('Enter valid whole numbers for Supplier Receipt Qty and Actual Box Qty.')
        return
      }
      const diff = parsedBox - parsedReceipt
      if (diff === 0) {
        setError('Supplier receipt quantity matches actual box quantity. Only differences should be submitted as a Stock Correction Request.')
        return
      }
      if (activeTarget.stock + diff < 0 && activeTarget.stock === 0) {
        setError(`Recorded inventory for ${activeTarget.sku} is currently 0 units. Scan/receive stock into inventory first or adjust existing balance.`)
        return
      }
      setError('')
      const nextCounted = Math.max(0, activeTarget.stock + diff)
      if (await live.adjust({
        sku: activeTarget.sku,
        product: activeTarget.name,
        recordedQty: activeTarget.stock,
        location: `Inbound Purchasing / Receiving · ${[activeTarget.zone, activeTarget.bin].filter(Boolean).join(' · ') || activeTarget.sku}`,
        countedQty: nextCounted,
        reason: `Supplier receipt vs box variance (Receipt: ${parsedReceipt}, Box: ${parsedBox})`,
      })) {
        setReceiptQty('')
        setBoxQty('')
        setSent(true)
      }
    }}>
      <label className="ws-col-full">Product / SKU
        <select value={activeTarget.sku} onChange={e => { setSelectedSku(e.target.value); setSent(false); setError('') }}>
          {products.map((p) => (
            <option key={p.sku} value={p.sku}>
              {p.sku} · {p.name} ({p.stock} on record)
            </option>
          ))}
        </select>
      </label>
      <label>Supplier receipt qty *
        <input
          type="number"
          min="0"
          max="1000000"
          required
          placeholder="e.g. 50"
          value={receiptQty}
          onChange={(e) => { setReceiptQty(e.target.value); setSent(false); setError('') }}
        />
      </label>
      <label>Actual box qty *
        <input
          type="number"
          min="0"
          max="1000000"
          required
          placeholder="e.g. 42"
          value={boxQty}
          onChange={(e) => { setBoxQty(e.target.value); setSent(false); setError('') }}
        />
      </label>
      {variance !== null && (
        <p className="ws-col-full" style={{ margin: 0, fontSize: '12px', fontWeight: 600, color: variance === 0 ? 'var(--ws-muted)' : variance < 0 ? 'var(--ws-red)' : 'var(--ws-primary)' }}>
          Difference: {variance > 0 ? `+${variance}` : variance} units ({variance === 0 ? 'matched — no correction needed' : variance < 0 ? `${Math.abs(variance)} units short against supplier receipt` : `${variance} extra units received`})
        </p>
      )}
      <p className="ws-col-full" style={{ margin: 0, fontSize: '12px', color: 'var(--ws-muted)' }}>
        Current Local Date &amp; Time (Sri Lanka): <strong style={{ color: 'var(--ws-text)' }}>{formatWarehouseLocalDateTime(nowIso)}</strong>
      </p>
      {error && <p className="ws-col-full" role="alert" style={{ color: 'var(--ws-red)', margin: 0, fontSize: '12px', fontWeight: 600 }}>{error}</p>}
      <div className="ws-col-full" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <button type="submit" className="ws-btn-primary">Submit correction request</button>
        {sent && <span role="status" style={{ fontSize: '12px', fontWeight: 600, color: '#15803d' }}>Stock correction request submitted to Warehouse Manager.</span>}
      </div>
    </form> : <p>No inventory products loaded yet.</p>}
    <div className="ws-table-container"><table className="ws-table">
      <thead><tr><th>Request</th><th>SKU</th><th>Date &amp; Time</th><th>Recorded</th><th>Adjusted</th><th>Diff</th><th>Reason</th><th>Status</th></tr></thead>
      <tbody>
        {!live.adjustments.length && <tr><td colSpan={8}>No stock correction requests.</td></tr>}
        {live.adjustments.map(a => <tr key={a.id}>
          <td><strong>{a.id}</strong></td>
          <td>{a.sku}</td>
          <td>{formatWarehouseLocalDateTime(a.createdAtUtc || a.date)}</td>
          <td>{a.recordedQty}</td>
          <td>{a.countedQty}</td>
          <td style={{ color: a.variance < 0 ? 'var(--ws-red)' : a.variance > 0 ? '#15803d' : undefined, fontWeight: 600 }}>
            {a.variance > 0 ? `+${a.variance}` : a.variance}
          </td>
          <td>{a.reason}</td>
          <td>
            <span className={`ws-pill ${a.status === 'Approved' ? 'ws-pill--green' : a.status === 'Rejected' ? 'ws-pill--red' : 'ws-pill--amber'}`}>
              {a.status}
            </span>
          </td>
        </tr>)}
      </tbody>
    </table></div>
  </WarehouseStaffPanel>
}

export function ReceivingPanel() {
  const { live, products } = useWarehouseStaff()
  const [reference, select] = useState('')
  const [message, setMessage] = useState('')
  if (!live) return null
  const orders = live.inboundPurchaseOrders?.filter(o => o.lines.some(l => l.receivedQty < l.orderedQty)) ?? []
  const requests = live.replenishments?.filter(r => r.status !== 'Received') ?? []
  const po = orders.find(o => o.reference === reference)
  const request = requests.find(r => r.id === reference)
  const outstanding = po?.lines.filter(l => l.orderedQty > l.receivedQty) ?? []
  return <WarehouseStaffPanel title="Receive inbound goods" description="Record received units against a purchase order or replenishment request.">
    {!orders.length && !requests.length ? <p>No outstanding deliveries.</p> : <form className="ws-form-grid" onSubmit={async event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const item = products.find(i => i.sku === data.get('sku'))
      const lines = po ? outstanding.map(line => ({
        sku: line.productCode, productName: line.productName, orderedQty: line.orderedQty,
        receivedQty: Number(data.get('qty-' + line.productCode)), batchNumber: String(data.get('batch-' + line.productCode) ?? ''),
      })).filter(l => l.receivedQty > 0) : request && item ? [{
        sku: item.sku, productName: item.name, orderedQty: Number(data.get('ordered')),
        receivedQty: Number(data.get('received')), batchNumber: String(data.get('batch') ?? ''),
      }] : []
      if (!lines.length) return setMessage('Enter at least one received quantity.')
      setMessage('')
      if (await live.receive({ linkedReference: reference, supplierName: po?.supplierName ?? String(data.get('supplier')).trim(), lines })) {
        select('')
        setMessage('Receipt recorded.')
      }
    }}>
      <label className="ws-col-full">Delivery reference<select value={reference} required onChange={e => { select(e.target.value); setMessage('') }}>
        <option value="">Select delivery</option>
        {orders.map(o => <option key={o.id} value={o.reference}>{o.reference} · {o.supplierName} · {o.status}</option>)}
        {requests.map(r => <option key={r.id} value={r.id}>{r.id} · {r.items} · {r.qty} · {r.status}</option>)}
      </select></label>
      {outstanding.map(l => <div key={reference + l.productCode} className="ws-form-grid ws-col-full">
        <label>{l.productCode} · {l.productName} · {l.orderedQty - l.receivedQty} {l.unit} outstanding
          <input type="number" min="0" max={l.orderedQty - l.receivedQty} name={'qty-' + l.productCode} /></label>
        <label>Batch number<input name={'batch-' + l.productCode} maxLength={64} /></label>
      </div>)}
      {request && <div key={reference} className="ws-form-grid ws-col-full">
        <label>Stock item<select name="sku" required><option value="">Select SKU</option>
          {products.map(p => <option key={p.sku} value={p.sku}>{p.sku} · {p.name}</option>)}</select></label>
        <label>Supplier<input name="supplier" required maxLength={160} /></label>
        <label>Outstanding units<input name="ordered" type="number" min="1" required /></label>
        <label>Received units<input name="received" type="number" min="1" required /></label>
        <label>Batch number<input name="batch" maxLength={64} /></label>
      </div>}
      {(po || request) && <button className="ws-btn-primary">Record receipt</button>}
    </form>}
    {message && <p role="status">{message}</p>}
    <div className="ws-table-container"><table className="ws-table">
      <thead><tr><th>Receipt</th><th>Reference</th><th>Supplier</th><th>Items</th><th>Quantity</th><th>Status</th></tr></thead>
      <tbody>
        {!live.goodsReceipts?.length && <tr><td colSpan={6}>No receipts recorded.</td></tr>}
        {live.goodsReceipts?.map(r => <tr key={r.ref}><td>{r.ref}</td><td>{r.linked}</td><td>{r.supplier}</td>
          <td>{r.items}</td><td>{r.qty}</td><td>{r.status}</td></tr>)}
      </tbody>
    </table></div>
  </WarehouseStaffPanel>
}
