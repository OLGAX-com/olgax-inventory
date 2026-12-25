import { useEffect, useState } from 'react'
import { WarehouseStaffPanel } from './WarehouseStaffChrome'
import { useWarehouseStaff, type WarehouseProduct } from '../data/warehouseStaffStore'
import type { StaffOperations } from '../data/warehouseStaffDemo'
import type { PickingTaskApi, WarehouseStockEntryApi } from '../../../services/api/warehouseService'
import { formatWarehouseLocalDateTime, getSavedProductSpecs } from '../../warehouse/data/expiryRulesAndSpecs'
import { resolveScannedProductMetadata } from '../data/stockLookup'

function parseReceiptBoxReason(reason: string): { receiptQty: string; boxQty: string } {
  const match = /Receipt:\s*(\d+),\s*Box:\s*(\d+)/i.exec(reason)
  return match ? { receiptQty: match[1], boxQty: match[2] } : { receiptQty: '', boxQty: '' }
}

function validateAndBuildAdjustmentPayload(
  target: WarehouseProduct,
  receiptRaw: string,
  boxRaw: string
): { error?: string; payload?: Parameters<StaffOperations['adjust']>[0] } {
  const parsedReceipt = receiptRaw === '' ? NaN : Number(receiptRaw)
  const parsedBox = boxRaw === '' ? NaN : Number(boxRaw)
  if (!Number.isInteger(parsedReceipt) || parsedReceipt < 0 || !Number.isInteger(parsedBox) || parsedBox < 0) {
    return { error: 'Enter valid whole numbers for Supplier Receipt Qty and Actual Box Qty.' }
  }
  const diff = parsedBox - parsedReceipt
  if (diff === 0) {
    return { error: 'Supplier receipt quantity matches actual box quantity. Only differences should be submitted as a Stock Correction Request.' }
  }
  if (target.stock + diff < 0 && target.stock === 0) {
    return { error: `Recorded inventory for ${target.sku} is currently 0 units. Scan/receive stock into inventory first or adjust existing balance.` }
  }
  return {
    payload: {
      sku: target.sku,
      product: target.name,
      recordedQty: target.stock,
      location: `Inbound Purchasing / Receiving · ${[target.zone, target.bin].filter(Boolean).join(' · ') || target.sku}`,
      countedQty: Math.max(0, target.stock + diff),
      reason: `Supplier receipt vs box variance (Receipt: ${parsedReceipt}, Box: ${parsedBox})`,
    },
  }
}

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
      const result = validateAndBuildAdjustmentPayload(activeTarget, receiptQty, boxQty)
      if (result.error || !result.payload) {
        setError(result.error ?? 'Invalid correction values.')
        return
      }
      setError('')
      if (await live.adjust(result.payload)) {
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
        {!live.adjustments.filter(a => a.status === 'Pending Review' || a.status === 'Recount Requested').length && <tr><td colSpan={8}>No active pending stock correction requests.</td></tr>}
        {live.adjustments.filter(a => a.status === 'Pending Review' || a.status === 'Recount Requested').map(a => <tr key={a.id}>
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
            <span className="ws-pill ws-pill--amber">
              {a.status}
            </span>
          </td>
        </tr>)}
      </tbody>
    </table></div>
  </WarehouseStaffPanel>
}

export function RejectedAdjustmentsPanel() {
  const { live, products, refreshStaffWarehouse } = useWarehouseStaff()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [selectedSku, setSelectedSku] = useState('')
  const [receiptQty, setReceiptQty] = useState('')
  const [boxQty, setBoxQty] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  if (!live) return null

  const rejectedItems = live.adjustments.filter((a) => a.status === 'Rejected')
  const activeTarget = products.find((p) => p.sku === selectedSku) || products[0]
  const parsedReceipt = receiptQty === '' ? NaN : Number(receiptQty)
  const parsedBox = boxQty === '' ? NaN : Number(boxQty)
  const editVariance =
    Number.isFinite(parsedReceipt) && Number.isFinite(parsedBox)
      ? parsedBox - parsedReceipt
      : null

  const beginEdit = (adj: (typeof rejectedItems)[number]) => {
    const parsed = parseReceiptBoxReason(adj.reason)
    setEditingId(adj.id)
    setConfirmDeleteId(null)
    setSelectedSku(adj.sku)
    setReceiptQty(parsed.receiptQty || String(adj.recordedQty))
    setBoxQty(parsed.boxQty || String(adj.countedQty))
    setError('')
    setNotice('')
  }

  return (
    <WarehouseStaffPanel
      title="Rejected Stock Correction Requests"
      description="Stock correction requests rejected by the Warehouse Manager. Update the product, supplier receipt qty, or actual box qty to resubmit, or delete the request."
      extra={<button type="button" className="ws-btn-secondary" onClick={() => void refreshStaffWarehouse()}>Refresh</button>}
    >
      {notice && (
        <p role="status" style={{ color: '#15803d', fontSize: '12px', fontWeight: 600, margin: '0 0 10px' }}>
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" style={{ color: 'var(--ws-red)', fontSize: '12px', fontWeight: 600, margin: '0 0 10px' }}>
          {error}
        </p>
      )}

      {editingId && activeTarget && (
        <form
          className="ws-form-grid"
          style={{ padding: '14px', borderRadius: '12px', border: '1px solid #cbd5e1', background: '#f8fafc', marginBottom: '14px' }}
          onSubmit={async (event) => {
            event.preventDefault()
            if (!live.resubmitAdjustment) return
            const result = validateAndBuildAdjustmentPayload(activeTarget, receiptQty, boxQty)
            if (result.error || !result.payload) {
              setError(result.error ?? 'Invalid correction values.')
              return
            }
            setError('')
            setBusyId(editingId)
            try {
              const ok = await live.resubmitAdjustment(editingId, result.payload)
              if (ok) {
                const doneId = editingId
                setEditingId(null)
                setReceiptQty('')
                setBoxQty('')
                setNotice(`Stock correction request ${doneId} updated and sent back to Warehouse Manager.`)
              }
            } finally {
              setBusyId(null)
            }
          }}
        >
          <div className="ws-col-full" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <strong style={{ fontSize: '13px', color: '#0f172a' }}>Edit &amp; Resubmit {editingId}</strong>
            {editVariance !== null && (
              <span style={{ fontSize: '12px', fontWeight: 700, color: editVariance < 0 ? 'var(--ws-red)' : editVariance > 0 ? '#15803d' : '#64748b' }}>
                New Diff: {editVariance > 0 ? `+${editVariance}` : editVariance} units
              </span>
            )}
          </div>
          <label className="ws-col-full">
            Product / SKU
            <select value={activeTarget.sku} onChange={(e) => { setSelectedSku(e.target.value); setError('') }}>
              {products.map((p) => (
                <option key={p.sku} value={p.sku}>
                  {p.sku} · {p.name} ({p.stock} on record)
                </option>
              ))}
            </select>
          </label>
          <label>
            Supplier receipt qty *
            <input
              type="number"
              min="0"
              max="1000000"
              required
              value={receiptQty}
              onChange={(e) => { setReceiptQty(e.target.value); setError('') }}
            />
          </label>
          <label>
            Actual box qty *
            <input
              type="number"
              min="0"
              max="1000000"
              required
              value={boxQty}
              onChange={(e) => { setBoxQty(e.target.value); setError('') }}
            />
          </label>
          <div className="ws-col-full" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="submit" className="ws-btn-primary" disabled={busyId === editingId}>
              {busyId === editingId ? 'Resubmitting...' : 'Resubmit Request'}
            </button>
            <button
              type="button"
              className="ws-btn-secondary"
              disabled={busyId === editingId}
              onClick={() => { setEditingId(null); setError('') }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>Request</th>
              <th>Product / SKU</th>
              <th>Date &amp; Time</th>
              <th>Diff</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {!rejectedItems.length && (
              <tr>
                <td colSpan={7}>No rejected stock correction requests.</td>
              </tr>
            )}
            {rejectedItems.map((a) => (
              <tr key={a.id}>
                <td><strong>{a.id}</strong></td>
                <td>
                  <div style={{ fontWeight: 600 }}>{a.product}</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>{a.sku}</div>
                </td>
                <td>{formatWarehouseLocalDateTime(a.createdAtUtc || a.date)}</td>
                <td style={{ color: a.variance < 0 ? 'var(--ws-red)' : a.variance > 0 ? '#15803d' : undefined, fontWeight: 600 }}>
                  {a.variance > 0 ? `+${a.variance}` : a.variance}
                </td>
                <td>{a.reason}</td>
                <td><span className="ws-pill ws-pill--red">{a.status}</span></td>
                <td>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="ws-btn-secondary"
                      disabled={busyId === a.id}
                      onClick={() => beginEdit(a)}
                    >
                      Edit &amp; Resubmit
                    </button>
                    {confirmDeleteId === a.id ? (
                      <>
                        <button
                          type="button"
                          className="ws-btn-secondary"
                          disabled={busyId === a.id}
                          style={{ color: '#fff', background: '#dc2626', borderColor: '#dc2626' }}
                          onClick={async () => {
                            if (!live.deleteAdjustment) return
                            setError('')
                            setBusyId(a.id)
                            try {
                              if (await live.deleteAdjustment(a.id)) {
                                if (editingId === a.id) setEditingId(null)
                                setConfirmDeleteId(null)
                                setNotice(`Deleted rejected stock correction request ${a.id}.`)
                              }
                            } finally {
                              setBusyId(null)
                            }
                          }}
                        >
                          {busyId === a.id ? 'Deleting...' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          className="ws-btn-secondary"
                          disabled={busyId === a.id}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="ws-btn-secondary"
                        disabled={busyId === a.id}
                        style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                        onClick={() => { setConfirmDeleteId(a.id); setNotice(''); setError('') }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WarehouseStaffPanel>
  )
}

const ROWS_PER_PAGE_OPTIONS = [4, 8, 12, 20] as const

function StaffTablePagination({
  totalCount,
  pageSize,
  currentPage,
  onPageSizeChange,
  onPageChange,
}: {
  totalCount: number
  pageSize: number
  currentPage: number
  onPageSizeChange: (size: number) => void
  onPageChange: (page: number) => void
}) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const safePage = Math.min(Math.max(1, currentPage), totalPages)
  const startIdx = totalCount === 0 ? 0 : (safePage - 1) * pageSize + 1
  const endIdx = Math.min(totalCount, safePage * pageSize)

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginTop: '12px', fontSize: '12px', color: 'var(--ws-muted)' }}>
      <span>
        Showing {startIdx}–{endIdx} of {totalCount} records
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span>Rows per page</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value))
              onPageChange(1)
            }}
            style={{ padding: '4px 8px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '12px' }}
          >
            {ROWS_PER_PAGE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="ws-btn-secondary"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          Previous
        </button>
        <span style={{ fontWeight: 600, color: 'var(--ws-text)' }}>
          {safePage} of {totalPages}
        </span>
        <button
          type="button"
          className="ws-btn-secondary"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next
        </button>
      </div>
    </div>
  )
}

export function AdjustmentHistoryPanel() {
  const { live, refreshStaffWarehouse } = useWarehouseStaff()
  const [sector, setSector] = useState<'all' | 'corrections' | 'rejected'>('all')
  const [pageSize, setPageSize] = useState<number>(4)
  const [page, setPage] = useState<number>(1)

  if (!live) return null

  const allRows = live.adjustmentHistory ?? []
  const correctionRows = allRows.filter((h) => h.status !== 'Rejected')
  const rejectedRows = allRows.filter((h) => h.status === 'Rejected')
  const activeRows = sector === 'corrections' ? correctionRows : sector === 'rejected' ? rejectedRows : allRows

  const totalPages = Math.max(1, Math.ceil(activeRows.length / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const pageRows = activeRows.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <WarehouseStaffPanel
      title="Stock Correction History"
      description="Complete database log of Stock Correction Requests and Rejected Stock Correction Requests."
      extra={<button type="button" className="ws-btn-secondary" onClick={() => void refreshStaffWarehouse()}>Refresh</button>}
    >
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
        {[
          { key: 'all' as const, label: `All (${allRows.length})` },
          { key: 'corrections' as const, label: `Stock Correction Requests (${correctionRows.length})` },
          { key: 'rejected' as const, label: `Rejected Stock Correction Requests (${rejectedRows.length})` },
        ].map((tab) => {
          const active = sector === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              className={active ? 'ws-btn-primary' : 'ws-btn-secondary'}
              style={{ padding: '6px 12px', fontSize: '12px' }}
              onClick={() => {
                setSector(tab.key)
                setPage(1)
              }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>Request</th>
              <th>SKU</th>
              <th>Date &amp; Time</th>
              <th>Recorded</th>
              <th>Adjusted</th>
              <th>Diff</th>
              <th>Reason</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {!pageRows.length && (
              <tr>
                <td colSpan={8}>No stock correction history recorded in this sector.</td>
              </tr>
            )}
            {pageRows.map((h) => (
              <tr key={h.id}>
                <td>
                  <strong>{h.adjustmentCode}</strong>
                  {h.actionType === 'Resubmitted' && (
                    <div style={{ fontSize: '11px', color: '#2563eb' }}>Resubmitted</div>
                  )}
                  {h.actionType === 'Deleted' && (
                    <div style={{ fontSize: '11px', color: '#dc2626' }}>Deleted by staff</div>
                  )}
                </td>
                <td>{h.sku}</td>
                <td>{formatWarehouseLocalDateTime(h.recordedAtUtc || h.date)}</td>
                <td>{h.recordedQty}</td>
                <td>{h.countedQty}</td>
                <td style={{ color: h.variance < 0 ? 'var(--ws-red)' : h.variance > 0 ? '#15803d' : undefined, fontWeight: 600 }}>
                  {h.variance > 0 ? `+${h.variance}` : h.variance}
                </td>
                <td>{h.reason}</td>
                <td>
                  <span className={`ws-pill ${h.status === 'Approved' ? 'ws-pill--green' : h.status === 'Rejected' ? 'ws-pill--red' : 'ws-pill--amber'}`}>
                    {h.status === 'Rejected' ? 'Rejected' : h.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <StaffTablePagination
        totalCount={activeRows.length}
        pageSize={pageSize}
        currentPage={safePage}
        onPageSizeChange={setPageSize}
        onPageChange={setPage}
      />
    </WarehouseStaffPanel>
  )
}

export function ScanIntakeHistoryPanel() {
  const { live, products, refreshStaffWarehouse } = useWarehouseStaff()
  const [pageSize, setPageSize] = useState<number>(4)
  const [page, setPage] = useState<number>(1)
  const [selectedEntry, setSelectedEntry] = useState<WarehouseStockEntryApi | null>(null)

  if (!live) return null

  const intakeRows = live.scanIntakeHistory ?? []
  const totalPages = Math.max(1, Math.ceil(intakeRows.length / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const pageRows = intakeRows.slice((safePage - 1) * pageSize, safePage * pageSize)

  const selectedProduct = selectedEntry ? products.find((p) => p.sku === selectedEntry.sku) : undefined
  const selectedSaved = selectedEntry ? getSavedProductSpecs(selectedEntry.sku, selectedEntry.barcode) : null
  const selectedInferred = selectedEntry
    ? resolveScannedProductMetadata(selectedEntry.barcode || selectedEntry.productName, selectedProduct)
    : null

  return (
    <>
      <WarehouseStaffPanel
        title="Scanned Inventory Intake History"
        description="Products scanned via camera, barcode, or product name and saved into Central Warehouse Inventory."
        extra={<button type="button" className="ws-btn-secondary" onClick={() => void refreshStaffWarehouse()}>Refresh</button>}
      >
        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>Product Name</th>
                <th>Added Quantity</th>
                <th>Date &amp; Time</th>
                <th style={{ textAlign: 'right' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {!pageRows.length && (
                <tr>
                  <td colSpan={4}>No scanned product intake records yet.</td>
                </tr>
              )}
              {pageRows.map((entry) => (
                <tr key={entry.id}>
                  <td><strong>{entry.productName}</strong></td>
                  <td style={{ color: '#15803d', fontWeight: 700 }}>+{entry.addedQty} units</td>
                  <td>{formatWarehouseLocalDateTime(entry.recordedAtUtc)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="ws-btn-secondary"
                      aria-label={`View intake details for ${entry.productName}`}
                      onClick={() => setSelectedEntry(entry)}
                      style={{ padding: '4px 10px', fontSize: '14px', fontWeight: 700 }}
                    >
                      →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <StaffTablePagination
          totalCount={intakeRows.length}
          pageSize={pageSize}
          currentPage={safePage}
          onPageSizeChange={setPageSize}
          onPageChange={setPage}
        />
      </WarehouseStaffPanel>

      {selectedEntry && (
        <div
          className="ws-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedEntry(null)}
        >
          <div
            className="ws-modal-card"
            role="dialog"
            aria-modal="true"
            aria-label={`Intake details for ${selectedEntry.productName}`}
            style={{ maxWidth: '580px', width: '92%' }}
          >
            <button
              type="button"
              className="ws-modal-close-btn"
              onClick={() => setSelectedEntry(null)}
              aria-label="Close"
            >
              ×
            </button>

            <div style={{ marginBottom: '14px' }}>
              <span className="ws-pill ws-pill--blue" style={{ marginBottom: '6px' }}>
                {selectedEntry.entryType === 'Scan Restock' ? 'SCAN RESTOCK INTAKE' : 'NEW PRODUCT SCAN INTAKE'}
              </span>
              <h2 style={{ margin: '2px 0 4px', fontSize: '19px' }}>{selectedEntry.productName}</h2>
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--ws-muted)' }}>
                {selectedEntry.sku} · {selectedEntry.locationSummary || selectedProduct?.zone || 'Central Warehouse'}
              </p>
            </div>

            <div style={{ display: 'grid', gap: '8px', padding: '14px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '13px' }}>
              {[
                ['Product Name', selectedEntry.productName],
                ['SKU / Barcode', `${selectedEntry.sku} · ${selectedEntry.barcode || selectedProduct?.barcode || '—'}`],
                ['Brand Name', selectedEntry.brandName || selectedSaved?.brandName || selectedInferred?.brandName || '—'],
                ['Manufacturer', selectedEntry.manufacturer || selectedSaved?.manufacturer || selectedProduct?.supplier || selectedInferred?.manufacturer || '—'],
                ['Net Weight', selectedEntry.netWeight || selectedSaved?.netWeight || selectedInferred?.netWeight || '—'],
                ['Product Variant (රසය / වර්ගය)', selectedEntry.variant || selectedSaved?.variant || selectedInferred?.variant || '—'],
                ['Country of Registration', selectedEntry.countryOfRegistration || selectedSaved?.countryOfRegistration || selectedInferred?.countryOfRegistration || '—'],
                ['Assigned Department', selectedEntry.department || selectedSaved?.department || selectedInferred?.department || '—'],
                ['Storage Location', selectedEntry.locationSummary || selectedProduct?.zone || '—'],
                ['Batch Number', selectedEntry.batchNumber || selectedProduct?.batch || '—'],
                ['Expiry Date', selectedEntry.expiryDate || selectedProduct?.expiry || '—'],
                ['Added Quantity', `+${selectedEntry.addedQty} units (Stock: ${selectedEntry.stockBefore} → ${selectedEntry.stockAfter})`],
                ['Unit Price', selectedEntry.unitPriceFormatted],
                ['Total Price', selectedEntry.totalPriceFormatted],
                ['Added Date & Time', formatWarehouseLocalDateTime(selectedEntry.recordedAtUtc)],
                ['Added By (Staff Member)', selectedEntry.actor || 'Warehouse Staff'],
              ].map(([label, val]) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', alignItems: 'baseline', borderBottom: '1px solid #e2e8f0', paddingBottom: '6px' }}>
                  <span style={{ color: 'var(--ws-muted)' }}>{label}</span>
                  <strong style={{ textAlign: 'right', color: '#0f172a' }}>{val}</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: '14px' }}>
              <button
                type="button"
                className="ws-btn-secondary"
                onClick={() => setSelectedEntry(null)}
              >
                ← Back
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
