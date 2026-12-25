import { useState } from 'react'
import {
  WarehouseStaffTitle,
  WarehouseStaffMetrics,
  WarehouseStaffPanel,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { ManagerInstruction } from '../data/warehouseStaffStore'

export function Exceptions() {
  const {
    isRealMode,
    products,
    exceptions,
    managerInstructions,
    acknowledgeInstruction,
    addException,
  } = useWarehouseStaff()

  const [issueSource, setIssueSource] = useState<'Supplier arrival' | 'Stored stock'>(
    'Stored stock',
  )
  const [exceptionType, setExceptionType] = useState<'Damaged' | 'Expired' | 'Near Expiry'>(
    'Expired',
  )
  const [selectedSku, setSelectedSku] = useState(isRealMode ? '' : 'SKU-CL04')
  const [batchInput, setBatchInput] = useState(isRealMode ? '' : 'BJ-0710')
  const [qtyInput, setQtyInput] = useState(isRealMode ? '' : '12')
  const [expiryInput, setExpiryInput] = useState(isRealMode ? '' : '2026-10-19')
  const [supplierInput, setSupplierInput] = useState(isRealMode ? '' : 'Ceylon Beverages · PO-4582')
  const [noteInput, setNoteInput] = useState(
    isRealMode
      ? ''
      : 'During the inbound check, 12 bottled juice units were found expired upon delivery.',
  )
  const [errorMessage, setErrorMessage] = useState('')

  const [feedbackModal, setFeedbackModal] = useState<{
    title: string
    badgeText: string
    description: string
    summaryTitle: string
    summaryBadge?: string
    details: React.ReactNode
    backLabel: string
    tone: 'green' | 'amber' | 'blue' | 'red'
    footNote?: string
  } | null>(null)

  const activeProduct =
    products.find((p) => p.sku === selectedSku) ?? (isRealMode ? undefined : products[0])

  async function handleAcknowledge(inst: ManagerInstruction) {
    if ((await acknowledgeInstruction(inst.id)) === false) return
    setFeedbackModal({
      title: 'Task acknowledged!',
      badgeText: `${inst.tag.toUpperCase()} ACKNOWLEDGED`,
      description: isRealMode
        ? inst.detail
        : 'Task acknowledged for ' + inst.product + '. Proceed with quarantine isolation.',
      summaryTitle: 'TASK INSTRUCTION',
      summaryBadge: 'Acknowledged',
      details: (
        <>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Task</span>
            <strong>{inst.title}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Target Product</span>
            <strong>{inst.product}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Instructions</span>
            <small style={{ color: 'var(--ws-fg)' }}>{inst.note}</small>
          </div>
        </>
      ),
      backLabel: 'Back to Exceptions',
      tone: inst.tone === 'red' ? 'red' : 'blue',
      footNote: isRealMode
        ? undefined
        : 'Acknowledging this instruction flags the task as in-progress. Record destruction or return manifests separately.',
    })
  }

  async function handleSendReport() {
    if (!activeProduct) return setErrorMessage('Select an inventory item.')
    const qty = Number(qtyInput)
    if (!batchInput.trim()) {
      setErrorMessage('Batch number is required.')
      return
    }
    if (isNaN(qty) || qty <= 0 || !Number.isInteger(qty)) {
      setErrorMessage('Please enter a valid affected quantity.')
      return
    }
    if (!noteInput.trim()) {
      setErrorMessage('Message to warehouse manager is required.')
      return
    }
    setErrorMessage('')

    const caseId = await addException({
      sku: activeProduct.sku,
      product: activeProduct.name,
      type: exceptionType,
      source: issueSource,
      qty,
      batch: batchInput,
      note: noteInput,
      supplier: supplierInput,
      expiryDate: expiryInput,
      location: `${activeProduct.zone} / ${activeProduct.bin}`,
    })
    if (!caseId) return
    if (isRealMode) {
      setQtyInput('')
      setNoteInput('')
    }
    setFeedbackModal({
      title: 'Exception report sent!',
      badgeText: 'EXCEPTION REPORT SENT',
      description:
        'The exception has been sent to the Warehouse Manager. Review status in the history table below.',
      summaryTitle: 'REPORT SUMMARY',
      summaryBadge: 'Pending Review',
      details: (
        <>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Case Reference</span>
            <strong>{caseId}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Product</span>
            <strong>{activeProduct.name}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Exception Type</span>
            <strong>{exceptionType}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Affected Quantity</span>
            <strong>{qty} units</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Batch / Expiry</span>
            <strong>
              {batchInput} · {expiryInput}
            </strong>
          </div>
        </>
      ),
      backLabel: 'Back to Exceptions',
      tone: 'green',
      footNote: isRealMode ? undefined : 'This is recorded in your browser-local workspace.',
    })
  }

  const unacknowledgedCount = managerInstructions.filter((i) => !i.acknowledged).length

  return (
    <>
      <WarehouseStaffTitle
        eyebrow="EXCEPTIONS"
        title="Warehouse Product Exceptions"
        description="Report damaged, expired and near-expiry goods, isolate stock and respond to Warehouse Manager tasks."
      />

      <WarehouseStaffMetrics
        cards={[
          {
            title: 'OPEN EXCEPTIONS',
            value: isRealMode
              ? String(exceptions.filter((e) => e.status !== 'Resolved').length)
              : '04',
            caption: 'Damage or expiry checks',
            accentColor: '#bd4850',
          },
          {
            title: 'REPORTS SUBMITTED',
            value: String(isRealMode ? exceptions.length : 12 + exceptions.length - 3),
            caption: 'To Warehouse Manager',
            accentColor: '#2563eb',
          },
          {
            title: 'MANAGER INSTRUCTIONS',
            value: String(managerInstructions.length).padStart(2, '0'),
            caption: `${unacknowledgedCount} awaiting response`,
            accentColor: '#a76813',
          },
          {
            title: 'RESOLVED CASES',
            value: isRealMode
              ? String(exceptions.filter((e) => e.status === 'Resolved').length)
              : '09',
            caption: 'Previously completed',
            accentColor: '#15803d',
          },
        ]}
      />

      <div className="ws-warning-box">
        <strong>! &nbsp; SAFETY & QUARANTINE FIRST</strong>
        <p style={{ margin: '4px 0 0' }}>
          Quarantine goods on arrival or in storage. Staff can acknowledge a manager task, but
          return, removal and disposal require approval and a recorded action.
        </p>
      </div>

      {/* Instructions from Warehouse Manager (Figma 593:2549) */}
      <WarehouseStaffPanel
        title="Instructions from Warehouse Manager"
        description={
          isRealMode
            ? 'Review shared warehouse instructions and acknowledge them once.'
            : 'Acknowledge your assigned tasks, then record the completed action separately.'
        }
        extra={<span className="ws-pill ws-pill--amber">{unacknowledgedCount} to review</span>}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {!managerInstructions.length && <p>No manager instructions.</p>}
          {managerInstructions.map((inst) => (
            <article
              key={inst.id}
              className={`ws-instruction-card ${
                inst.tone === 'red' ? 'ws-instruction-card--red' : 'ws-instruction-card--blue'
              }`}
            >
              <div className="ws-instruction-info">
                <strong>{inst.title}</strong>
                <small>
                  {inst.product} · {inst.detail}
                </small>
                <p>{inst.note}</p>
              </div>

              <div className="ws-instruction-actions">
                <span
                  className={`ws-pill ${
                    inst.tag.includes('Return') || inst.tag.includes('Dispose')
                      ? 'ws-pill--red'
                      : 'ws-pill--blue'
                  }`}
                >
                  {inst.tag}
                </span>
                <button
                  type="button"
                  className={inst.acknowledged ? 'ws-btn-secondary' : 'ws-btn-primary'}
                  style={{ minHeight: '34px', fontSize: '12px' }}
                  onClick={() => handleAcknowledge(inst)}
                  disabled={inst.acknowledged}
                >
                  {inst.acknowledged ? '✓ Acknowledged' : inst.actionLabel}
                </button>
              </div>
            </article>
          ))}
        </div>
      </WarehouseStaffPanel>

      <div className="ws-grid-2">
        {/* Report a Product Exception Form (Figma 593:2549) */}
        <WarehouseStaffPanel
          title="Report a Product Exception"
          description="Send damage, expiry or near-expiry details to your Warehouse Manager."
        >
          <div style={{ marginBottom: '14px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--ws-muted)',
                display: 'block',
                marginBottom: '6px',
              }}
            >
              SOURCE OF ISSUE
            </span>
            <div className="ws-source-selector">
              <button
                type="button"
                className={issueSource === 'Supplier arrival' ? 'selected' : ''}
                onClick={() => setIssueSource('Supplier arrival')}
              >
                {issueSource === 'Supplier arrival' ? '●' : '○'} &nbsp; Supplier arrival
              </button>
              <button
                type="button"
                className={issueSource === 'Stored stock' ? 'selected' : ''}
                onClick={() => setIssueSource('Stored stock')}
              >
                {issueSource === 'Stored stock' ? '●' : '○'} &nbsp; Stored stock
              </button>
            </div>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--ws-muted)',
                display: 'block',
                marginBottom: '6px',
              }}
            >
              EXCEPTION TYPE
            </span>
            <div className="ws-type-selector">
              {(['Damaged', 'Expired', 'Near Expiry'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={exceptionType === t ? 'selected' : ''}
                  onClick={() => setExceptionType(t)}
                >
                  {exceptionType === t ? '◉' : '○'} &nbsp; {t}
                </button>
              ))}
            </div>
          </div>

          <div className="ws-form-grid">
            <label className="ws-col-full">
              PRODUCT / SKU
              <select
                value={selectedSku}
                onChange={(e) => {
                  setSelectedSku(e.target.value)
                  const p = products.find((x) => x.sku === e.target.value)
                  if (p) setBatchInput(p.batch)
                  if (isRealMode) {
                    setSupplierInput(p?.supplier ?? '')
                    setExpiryInput(p?.expiry ?? '')
                  }
                }}
              >
                {isRealMode && (
                  <option value="">
                    {products.length ? 'Select a product' : 'No products recorded'}
                  </option>
                )}
                {products.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.name} · {p.sku}
                  </option>
                ))}
              </select>
            </label>

            <label>
              BATCH NUMBER
              <input value={batchInput} onChange={(e) => setBatchInput(e.target.value)} />
            </label>

            <label>
              AFFECTED QUANTITY
              <input
                type="number"
                min="1"
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
              />
            </label>

            <label>
              EXPIRY DATE (IF RELEVANT)
              <input
                type="date"
                value={expiryInput}
                onChange={(e) => setExpiryInput(e.target.value)}
              />
            </label>

            <label>
              SUPPLIER / PURCHASE ORDER
              <input value={supplierInput} onChange={(e) => setSupplierInput(e.target.value)} />
            </label>

            <label className="ws-col-full">
              MESSAGE TO WAREHOUSE MANAGER
              <textarea rows={4} value={noteInput} onChange={(e) => setNoteInput(e.target.value)} />
            </label>
          </div>

          {errorMessage && (
            <p style={{ color: 'var(--ws-red)', fontSize: '12px', margin: '10px 0 0' }}>
              {errorMessage}
            </p>
          )}

          <button
            type="button"
            className="ws-btn-primary ws-btn-wide"
            style={{ marginTop: '16px', minHeight: '44px' }}
            onClick={handleSendReport}
          >
            ➤ &nbsp; Send Exception Report
          </button>
        </WarehouseStaffPanel>

        {/* Exception Handling Procedure (Figma 593:2549) */}
        <WarehouseStaffPanel
          title="Exception handling procedure"
          description="Standard operating protocols for Central Warehouse"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '8px',
                background: 'var(--ws-soft)',
                border: '1px solid var(--ws-border)',
                borderLeft: '4px solid var(--ws-primary)',
              }}
            >
              <strong style={{ fontSize: '13px', display: 'block', marginBottom: '4px' }}>
                1. Identify & Record
              </strong>
              <small style={{ color: 'var(--ws-muted)' }}>
                Record product ID, batch number, affected quantity, supplier and expiry date.
              </small>
            </div>

            <div
              style={{
                padding: '14px 16px',
                borderRadius: '8px',
                background: 'var(--ws-soft)',
                border: '1px solid var(--ws-border)',
                borderLeft: '4px solid var(--ws-amber)',
              }}
            >
              <strong style={{ fontSize: '13px', display: 'block', marginBottom: '4px' }}>
                2. Isolate Affected Items
              </strong>
              <small style={{ color: 'var(--ws-muted)' }}>
                Relocate goods away from pickable stock into designated isolation bay.
              </small>
            </div>

            <div
              style={{
                padding: '14px 16px',
                borderRadius: '8px',
                background: 'var(--ws-soft)',
                border: '1px solid var(--ws-border)',
                borderLeft: '4px solid var(--ws-blue)',
              }}
            >
              <strong style={{ fontSize: '13px', display: 'block', marginBottom: '4px' }}>
                3. Notify Warehouse Manager
              </strong>
              <small style={{ color: 'var(--ws-muted)' }}>
                Submit the digital exception report. The manager evaluates supplier return vs
                disposal.
              </small>
            </div>

            <div
              style={{
                padding: '14px 16px',
                borderRadius: '8px',
                background: 'var(--ws-soft)',
                border: '1px solid var(--ws-border)',
                borderLeft: '4px solid var(--ws-green)',
              }}
            >
              <strong style={{ fontSize: '13px', display: 'block', marginBottom: '4px' }}>
                4. Follow Approved Action
              </strong>
              <small style={{ color: 'var(--ws-muted)' }}>
                Acknowledge manager instruction, print quarantine manifest and confirm action.
              </small>
            </div>
          </div>

          <div className="ws-info-box" style={{ marginTop: '16px' }}>
            <span>ℹ</span>
            <div>
              <strong>REPORT + REVIEW + ACTION</strong>
              <p>
                Staff reports the issue. Manager decides what to do. Staff accepts and completes the
                approved task with a recorded movement.
              </p>
            </div>
          </div>
        </WarehouseStaffPanel>
      </div>

      {/* Exceptions History Table */}
      <WarehouseStaffPanel
        title="Submitted reports and Warehouse Manager decisions"
        description={
          isRealMode ? 'Your reports and review status' : 'Case history log for Central Warehouse'
        }
      >
        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>CASE / PRODUCT</th>
                <th>TYPE</th>
                <th>BATCH</th>
                <th>QUANTITY</th>
                <th>DATE</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {!exceptions.length && (
                <tr>
                  <td colSpan={6}>No exception reports.</td>
                </tr>
              )}
              {exceptions.map((ex) => (
                <tr key={ex.id}>
                  <td>
                    <strong>
                      {ex.id} · {ex.product}
                    </strong>
                    {isRealMode && (
                      <details>
                        <summary>Case details</summary>
                        <p>{ex.note}</p>
                        <p>{ex.actionRequired}</p>
                      </details>
                    )}
                  </td>
                  <td>
                    <span
                      className={`ws-pill ${
                        ex.type === 'Damaged' || ex.type === 'Expired'
                          ? 'ws-pill--red'
                          : 'ws-pill--amber'
                      }`}
                    >
                      {ex.type}
                    </span>
                  </td>
                  <td>{ex.batch}</td>
                  <td>{ex.qty} units</td>
                  <td>{ex.date}</td>
                  <td>
                    <span
                      className={`ws-pill ${
                        ex.status === 'Resolved'
                          ? 'ws-pill--green'
                          : ex.status === 'Task Issued'
                            ? 'ws-pill--blue'
                            : 'ws-pill--amber'
                      }`}
                    >
                      {ex.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </WarehouseStaffPanel>

      <div className="ws-info-box">
        <span>◈</span>
        <p>
          Manager approval and a recorded stock movement are required before returning, disposing of
          or writing off stock.
        </p>
      </div>

      {feedbackModal && (
        <WarehouseConfirmModal
          title={feedbackModal.title}
          badgeText={feedbackModal.badgeText}
          description={feedbackModal.description}
          summaryTitle={feedbackModal.summaryTitle}
          details={feedbackModal.details}
          backLabel={feedbackModal.backLabel}
          onClose={() => setFeedbackModal(null)}
          tone={feedbackModal.tone}
          footNote={feedbackModal.footNote}
        />
      )}
    </>
  )
}
