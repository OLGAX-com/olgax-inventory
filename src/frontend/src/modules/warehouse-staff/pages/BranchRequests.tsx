import { useMemo, useState } from 'react'
import { WarehouseStaffMetrics, WarehouseStaffPanel, WarehouseStaffTitle } from '../components/WarehouseStaffChrome'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { PickingTaskApi } from '../../../services/api/warehouseService'

type FilterStage = 'all' | 'pending' | 'active' | 'summary' | 'dispatch' | 'completed'

function getTaskStatusTone(status: PickingTaskApi['status']) {
  if (status === 'Completed') return 'ws-pill--green'
  if (status === 'Packed' || status === 'Picked') return 'ws-pill--green'
  if (status === 'In Progress' || status === 'Packing' || status === 'On Hold') return 'ws-pill--amber'
  if (status === 'Discrepancy' || status === 'Rejected') return 'ws-pill--red'
  return 'ws-pill--blue'
}

/**
 * Warehouse Staff Branch Picking queue showing assigned dispatch lists, packing status, and completion progress.
 */
export function BranchRequests() {
  const { live, demoPicking, isRealMode, refreshStaffWarehouse } = useWarehouseStaff()
  const workflow = live ?? demoPicking
  const tasks = useMemo(() => workflow?.pickingTasks ?? [], [workflow])

  const [stage, setStage] = useState<FilterStage>('all')
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')

  const counts = useMemo(() => ({
    pendingPick: tasks.filter((t) => t.status === 'Pending' || t.status === 'Discrepancy').length,
    pickingPacking: tasks.filter((t) => t.status === 'In Progress' || t.status === 'Picked' || t.status === 'Packing').length,
    finalCheck: tasks.filter((t) => t.status === 'Packed').length,
    dispatchedOrDone: tasks.filter((t) => t.status === 'Ready for Dispatch' || t.status === 'On Hold' || t.status === 'Completed').length,
    rejected: tasks.filter((t) => t.status === 'Rejected').length,
  }), [tasks])

  const rejectedTasks = useMemo(
    () => tasks.filter((t) => t.status === 'Rejected'),
    [tasks]
  )

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase()
    return tasks.filter((task) => {
      if (task.status === 'Rejected') return false
      if (stage === 'pending' && task.status !== 'Pending' && task.status !== 'Discrepancy') return false
      if (stage === 'active' && !['In Progress', 'Picked', 'Packing'].includes(task.status)) return false
      if (stage === 'summary' && task.status !== 'Packed') return false
      if (stage === 'dispatch' && !['Ready for Dispatch', 'On Hold'].includes(task.status)) return false
      if (stage === 'completed' && task.status !== 'Completed') return false

      if (!q) return true
      return [task.id, task.requestId, task.branchName, task.branchCode, task.productName, task.sku, task.barcode, task.packingSlipId ?? '']
        .some((val) => val.toLowerCase().includes(q))
    })
  }, [tasks, stage, search])

  return (
    <div className="ws-page ws-fade-in">
      <WarehouseStaffTitle
        eyebrow="WAREHOUSE STAFF WORKSPACE / BRANCH REQUESTS"
        title="Approved Branch Requests"
        description="Pick, pack, verify final outbound details, and submit approved branch requests to the manager's Ready for Dispatch stage."
      >
        {isRealMode && (
          <button
            type="button"
            className="ws-btn ws-btn--outline"
            onClick={() => void refreshStaffWarehouse()}
          >
            Refresh Requests
          </button>
        )}
      </WarehouseStaffTitle>

      <WarehouseStaffMetrics
        cards={[
          { title: 'Approved to Pick', value: String(counts.pendingPick).padStart(2, '0'), caption: 'Manager-approved & waiting for pick', accentColor: '#2563eb' },
          { title: 'Picking & Packing', value: String(counts.pickingPacking).padStart(2, '0'), caption: 'In progress on warehouse floor', accentColor: '#d97706' },
          { title: 'Final Summary Check', value: String(counts.finalCheck).padStart(2, '0'), caption: 'Packed · review & mark ready', accentColor: '#0d9488' },
          { title: 'Ready / Completed', value: String(counts.dispatchedOrDone).padStart(2, '0'), caption: 'Staged for dispatch or completed', accentColor: '#16a34a' },
        ]}
      />

      {notice && (
        <div className="ws-sop-context-card" role="status">
          <div className="ws-sop-context-head">
            <strong>{notice}</strong>
            <button type="button" className="ws-btn ws-btn--outline ws-btn--sm" onClick={() => setNotice('')}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      <WarehouseStaffPanel
        title="Branch Fulfillment Queue"
        description={
          isRealMode
            ? 'Requests approved by the Warehouse Manager. Open requests can be claimed here; whichever staff member starts picking is recorded in Picking & Packing.'
            : 'Demo · Practice picking, packing, final summary review, and dispatch handoff.'
        }
      >
        <div className="ws-branch-toolbar">
          <div className="ws-sop-tabs" role="tablist" aria-label="Filter branch request stages">
            {[
              { id: 'all', label: `All (${tasks.length})` },
              { id: 'pending', label: `Pending Pick (${counts.pendingPick})` },
              { id: 'active', label: `Picking & Packing (${counts.pickingPacking})` },
              { id: 'summary', label: `Final Check (${counts.finalCheck})` },
              { id: 'dispatch', label: 'Ready for Dispatch' },
              { id: 'completed', label: 'Completed' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={stage === tab.id}
                className={`ws-sop-tab ${stage === tab.id ? 'active' : ''}`}
                onClick={() => setStage(tab.id as FilterStage)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="ws-branch-search"
            placeholder="Search request ID, branch, SKU, or product..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {!filteredTasks.length ? (
          <div className="ws-branch-empty">
            <strong>No approved branch requests match this stage.</strong>
            <p>
              {isRealMode
                ? 'When the Warehouse Manager approves a branch request and releases it to the warehouse floor, it appears here ready for picking.'
                : 'Try switching filter tabs to inspect other fulfillment stages.'}
            </p>
          </div>
        ) : (
          <div className="ws-branch-list">
            {filteredTasks.map((task) => (
              <BranchRequestTaskCard
                key={task.id + task.status + task.pickedQty}
                task={task}
                workflow={workflow}
                onNotice={setNotice}
              />
            ))}
          </div>
        )}
      </WarehouseStaffPanel>

      <WarehouseStaffPanel
        title={`Rejected by Warehouse Manager (${counts.rejected})`}
        description="Dispatches rejected at the manager review stage. Review the rejection reason before re-staging or clarifying."
      >
        {!rejectedTasks.length ? (
          <div className="ws-branch-empty">
            <strong>No rejected dispatches.</strong>
            <p>Dispatches rejected by the Warehouse Manager from Ready for Dispatch will appear here with the reason.</p>
          </div>
        ) : (
          <div className="ws-table-container">
            <table className="ws-table">
              <thead>
                <tr>
                  <th>Picking ID</th>
                  <th>Request ID</th>
                  <th>Branch</th>
                  <th>Product &amp; SKU</th>
                  <th>Qty</th>
                  <th>Rejection Reason</th>
                  <th>Date &amp; Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rejectedTasks.map((task) => (
                  <tr key={task.id}>
                    <td><strong>{task.id}</strong></td>
                    <td>{task.requestId}</td>
                    <td>
                      <strong>{task.branchName}</strong>
                      <div style={{ fontSize: '11px', color: 'var(--ws-muted)' }}>{task.branchCode}</div>
                    </td>
                    <td>
                      <strong>{task.productName}</strong>
                      <div style={{ fontSize: '11px', color: 'var(--ws-muted)' }}>SKU: {task.sku}</div>
                    </td>
                    <td><strong>{task.approvedQty} units</strong></td>
                    <td>{task.discrepancyNote || 'Rejected by Warehouse Manager'}</td>
                    <td>{task.completedAt || task.startedAt || 'Recorded'}</td>
                    <td>
                      <span className="ws-pill ws-pill--red">Rejected</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </WarehouseStaffPanel>
    </div>
  )
}

function BranchRequestTaskCard({
  task,
  workflow,
  onNotice,
}: {
  task: PickingTaskApi
  workflow?: ReturnType<typeof useWarehouseStaff>['live']
  onNotice: (msg: string) => void
}) {
  const { id, status, pickedQty, approvedQty, remainingQty } = task
  const [barcode, setBarcode] = useState('')
  const [qty, setQty] = useState(String(approvedQty > pickedQty ? approvedQty : remainingQty || approvedQty))
  const [discrepancyOpen, setDiscrepancyOpen] = useState(false)
  const [discrepancyNote, setDiscrepancyNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const runStep = async (action: () => Promise<boolean> | undefined, successMessage: string) => {
    if (!action || busy) return
    setError('')
    setBusy(true)
    try {
      const ok = await action()
      if (ok !== false) onNotice(successMessage)
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="ws-branch-card">
      <div className="ws-branch-card-head">
        <div>
          <div className="ws-branch-id-row">
            <span className="ws-branch-req-badge">{task.requestId}</span>
            <span className="ws-branch-task-id">{id}</span>
            {task.packingSlipId && <span className="ws-branch-slip-badge">{task.packingSlipId}</span>}
          </div>
          <h3>{task.productName} · {task.sku}</h3>
          <p className="ws-branch-dest">
            Destination: <strong>{task.branchName}</strong> ({task.branchCode})
          </p>
        </div>
        <span className={`ws-pill ${getTaskStatusTone(status)}`}>{status}</span>
      </div>

      <div className="ws-branch-meta-grid">
        <div>
          <small>STORAGE LOCATION</small>
          <strong>{task.storageLocation || 'Central Warehouse'}</strong>
          <span>{task.rackShelf || 'Standard Bay'}</span>
        </div>
        <div>
          <small>BATCH &amp; EXPIRY</small>
          <strong>{task.batchNumber || '—'}</strong>
          <span>{task.expiryDate ? `Exp: ${task.expiryDate}` : 'FEFO Checked'}</span>
        </div>
        <div>
          <small>BARCODE</small>
          <strong>{task.barcode || 'No barcode'}</strong>
          <span>Approved Qty: {approvedQty} units</span>
        </div>
        <div>
          <small>PICK PROGRESS</small>
          <strong>{pickedQty} / {approvedQty} units ({task.progress}%)</strong>
          <span>Remaining: {remainingQty} units</span>
        </div>
      </div>

      {task.discrepancyNote && (
        <div className="ws-branch-note-banner">
          <strong>Note:</strong> {task.discrepancyNote}
        </div>
      )}

      {(status === 'Pending' || status === 'Discrepancy') && (
        <div className="ws-branch-actions-bar">
          <button
            type="button"
            className="ws-btn-primary"
            disabled={busy}
            onClick={() =>
              void runStep(
                () => workflow?.startPicking(id),
                `Started picking ${task.requestId} (${task.productName}). Updated Warehouse Manager's Picking & Packing stage.`
              )
            }
          >
            {status === 'Pending' ? 'Pick Request' : 'Resume Picking'}
          </button>
        </div>
      )}

      {status === 'In Progress' && (
        <div className="ws-branch-stage-box">
          <form
            className="ws-form-grid"
            onSubmit={(event) => {
              event.preventDefault()
              if (!task.barcode || barcode.trim() !== task.barcode) {
                setError(`Barcode does not match this SKU (${task.barcode || 'none'}).`)
                return
              }
              const parsedQty = Number(qty)
              if (!Number.isFinite(parsedQty) || parsedQty <= pickedQty || parsedQty > approvedQty) {
                setError(`Enter a total picked quantity between ${pickedQty + 1} and ${approvedQty}.`)
                return
              }
              void runStep(
                () => workflow?.confirmPicked(id, parsedQty, barcode.trim()),
                `Confirmed ${parsedQty} picked units for ${task.productName} (${id}).`
              )
            }}
          >
            <label>
              Scan / Enter Item Barcode (Expected: {task.barcode || '—'})
              <input
                required
                placeholder={task.barcode || 'Enter barcode'}
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
              />
            </label>
            <label>
              Total Picked Quantity
              <input
                type="number"
                required
                min={pickedQty + 1}
                max={approvedQty}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </label>
            <div className="ws-branch-form-actions">
              <button type="submit" className="ws-btn-primary" disabled={busy}>
                Confirm Picked Qty
              </button>
              <button
                type="button"
                className="ws-btn-secondary"
                onClick={() => setDiscrepancyOpen((open) => !open)}
              >
                {discrepancyOpen ? 'Hide Discrepancy' : 'Report Discrepancy'}
              </button>
            </div>
            {error && <p className="ws-col-full ws-branch-error" role="alert">{error}</p>}
          </form>

          {discrepancyOpen && (
            <form
              className="ws-form-grid ws-branch-discrepancy-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (!discrepancyNote.trim()) return
                void runStep(
                  () => workflow?.discrepancy(id, discrepancyNote.trim()),
                  `Reported discrepancy on ${id}.`
                )
              }}
            >
              <label className="ws-col-full">
                Discrepancy Reason / Damage Details
                <input
                  required
                  maxLength={500}
                  placeholder="e.g. Damaged packaging or short stock in bin"
                  value={discrepancyNote}
                  onChange={(e) => setDiscrepancyNote(e.target.value)}
                />
              </label>
              <button type="submit" className="ws-btn-secondary" disabled={busy || !discrepancyNote.trim()}>
                Submit Discrepancy
              </button>
            </form>
          )}
        </div>
      )}

      {status === 'Picked' && (
        <div className="ws-branch-actions-bar">
          <button
            type="button"
            className="ws-btn-primary"
            disabled={busy}
            onClick={() =>
              void runStep(
                () => workflow?.startPacking(id),
                `Started packing ${task.productName} (${id}).`
              )
            }
          >
            Start Packing
          </button>
        </div>
      )}

      {status === 'Packing' && (
        <div className="ws-branch-actions-bar">
          <button
            type="button"
            className="ws-btn-primary"
            disabled={busy}
            onClick={() =>
              void runStep(
                () => workflow?.completePacking(id),
                `Packing completed for ${id}. Review final outbound summary before marking Ready for Dispatch.`
              )
            }
          >
            Complete Packing &amp; Review Summary
          </button>
        </div>
      )}

      {status === 'Packed' && (
        <div className="ws-branch-summary-card">
          <div className="ws-branch-summary-head">
            <div>
              <strong>Final Outbound Details Summary</strong>
              <p>Verify all branch, product, batch, and quantity details before sending to Ready for Dispatch.</p>
            </div>
            <span className="ws-pill ws-pill--green">Slip: {task.packingSlipId || id}</span>
          </div>
          <div className="ws-branch-summary-grid">
            <div><span>Branch Request</span><strong>{task.requestId} → {task.branchName} ({task.branchCode})</strong></div>
            <div><span>Product &amp; SKU</span><strong>{task.productName} ({task.sku})</strong></div>
            <div><span>Final Quantity</span><strong>{approvedQty} units ({pickedQty} picked &amp; packed)</strong></div>
            <div><span>Batch &amp; Expiry</span><strong>{task.batchNumber} · Exp {task.expiryDate || '—'}</strong></div>
            <div><span>Barcode Verified</span><strong>{task.barcode || '—'}</strong></div>
            <div><span>Staging / Bin</span><strong>{task.storageLocation} ({task.rackShelf})</strong></div>
          </div>
          <div className="ws-branch-actions-bar">
            <button
              type="button"
              className="ws-btn-secondary"
              disabled={busy}
              onClick={() =>
                void runStep(
                  () => workflow?.reopenPacking(id),
                  `Reopened ${id} to Packing stage for edits.`
                )
              }
            >
              Edit / Cancel
            </button>
            <button
              type="button"
              className="ws-btn ws-btn--success"
              disabled={busy}
              onClick={() =>
                void runStep(
                  () => workflow?.submitDispatch(id),
                  `${id} (${task.productName}) sent to Warehouse Manager's Ready for Dispatch stage.`
                )
              }
            >
              Done · Ready for Dispatch
            </button>
          </div>
        </div>
      )}

      {status === 'Ready for Dispatch' && (
        <div className="ws-branch-state-note ws-branch-state-note--blue">
          Sent to Warehouse Manager&apos;s <strong>Ready for Dispatch</strong> stage for final approval.
        </div>
      )}
      {status === 'On Hold' && (
        <div className="ws-branch-state-note ws-branch-state-note--amber">
          Placed <strong>On Hold</strong> by Warehouse Manager{task.discrepancyNote ? `: ${task.discrepancyNote}` : '.'}
        </div>
      )}
      {status === 'Rejected' && (
        <div className="ws-branch-state-note ws-branch-state-note--red">
          <strong>Rejected</strong> by Warehouse Manager{task.discrepancyNote ? `: ${task.discrepancyNote}` : '.'}
        </div>
      )}
      {status === 'Completed' && (
        <div className="ws-branch-state-note ws-branch-state-note--green">
          Approved &amp; dispatched to <strong>{task.branchName}</strong> (Completed).
        </div>
      )}
    </article>
  )
}
