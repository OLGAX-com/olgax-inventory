import { useEffect, useState } from 'react'
import {
  WarehouseStaffTitle,
  WarehouseStaffMetrics,
  WarehouseStaffPanel,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { ManagerInstruction } from '../data/warehouseStaffStore'
import {
  classifyProductDepartmentAndZone,
  WAREHOUSE_DEPARTMENTS,
  type WarehouseDepartment,
} from '../data/stockLookup'
import {
  buildStructuredExceptionNote,
  EXCEPTION_ZONE_CATALOG,
  getDamageReasonsForZone,
  inferDefaultScaleForProduct,
  parseStructuredExceptionMeta,
  QUANTITY_SCALE_OPTIONS,
  resolveExceptionZoneByCodeOrLabel,
  type ExceptionSourceChoice,
  type QuantityScaleOption,
} from '../data/exceptionCatalog'
import { formatWarehouseLocalDateTime } from '../../warehouse/data/expiryRulesAndSpecs'

export function Exceptions() {
  const {
    isRealMode,
    products,
    exceptions,
    managerInstructions,
    profile,
    username,
    acknowledgeInstruction,
    addException,
    refreshStaffWarehouse,
  } = useWarehouseStaff()

  const defaultProduct = isRealMode ? undefined : products[0]
  const defaultZoneSpec =
    resolveExceptionZoneByCodeOrLabel(defaultProduct?.zoneCode || defaultProduct?.zone) ||
    resolveExceptionZoneByCodeOrLabel(
      defaultProduct
        ? classifyProductDepartmentAndZone(defaultProduct.name, defaultProduct.category).zoneCode
        : 'ZONE-A'
    ) ||
    EXCEPTION_ZONE_CATALOG[0]

  const [exceptionType, setExceptionType] = useState<'Damaged' | 'Expired'>('Damaged')
  const [issueSource, setIssueSource] = useState<ExceptionSourceChoice>('Within the Warehouse')
  const [selectedSku, setSelectedSku] = useState(defaultProduct?.sku ?? '')
  const [departmentInput, setDepartmentInput] = useState<WarehouseDepartment>(
    defaultZoneSpec.department
  )
  const [zoneCodeInput, setZoneCodeInput] = useState<string>(defaultZoneSpec.zoneCode)
  const [damageReason, setDamageReason] = useState<string>(defaultZoneSpec.damageReasons[0])
  const [qtyInput, setQtyInput] = useState(isRealMode ? '' : '4')
  const [unitScale, setUnitScale] = useState<QuantityScaleOption>(
    defaultProduct ? inferDefaultScaleForProduct(defaultProduct.name) : 'units'
  )
  const [noteInput, setNoteInput] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [nowIso, setNowIso] = useState(() => new Date().toISOString())

  useEffect(() => {
    const timer = window.setInterval(() => setNowIso(new Date().toISOString()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const staffFullName =
    profile.displayName?.trim() ||
    [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() ||
    username ||
    'Warehouse Staff'

  const activeZoneSpec =
    EXCEPTION_ZONE_CATALOG.find((z) => z.zoneCode === zoneCodeInput) ?? EXCEPTION_ZONE_CATALOG[0]
  const zoneDamageReasons = getDamageReasonsForZone(activeZoneSpec.zoneCode)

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

  const activeProduct = products.find(p => p.sku === selectedSku) ?? (isRealMode ? undefined : products[0])

  async function handleAcknowledge(inst: ManagerInstruction) {
    if (await acknowledgeInstruction(inst.id) === false) return
    setFeedbackModal({
      title: 'Task acknowledged!',
      badgeText: `${inst.tag.toUpperCase()} ACKNOWLEDGED`,
      description: isRealMode ? inst.detail : 'Task acknowledged for ' + inst.product + '. Proceed with quarantine isolation.',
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
      footNote: isRealMode ? undefined :
        'Acknowledging this instruction flags the task as in-progress. Record destruction or return manifests separately.',
    })
  }

  function handleProductSelection(nextSku: string) {
    setSelectedSku(nextSku)
    setErrorMessage('')
    const p = products.find((x) => x.sku === nextSku)
    if (!p) return
    setUnitScale(inferDefaultScaleForProduct(p.name))

    const inferred = classifyProductDepartmentAndZone(p.name, p.category)
    const matchedZone =
      resolveExceptionZoneByCodeOrLabel(p.zoneCode || p.zone) ||
      resolveExceptionZoneByCodeOrLabel(inferred.zoneCode) ||
      EXCEPTION_ZONE_CATALOG[0]

    setZoneCodeInput(matchedZone.zoneCode)
    setDepartmentInput(inferred.department || matchedZone.department)
    setDamageReason(matchedZone.damageReasons[0])
  }

  function handleZoneChange(nextZoneCode: string) {
    setZoneCodeInput(nextZoneCode)
    const spec = EXCEPTION_ZONE_CATALOG.find((z) => z.zoneCode === nextZoneCode)
    if (spec) {
      setDepartmentInput(spec.department)
      if (!spec.damageReasons.includes(damageReason)) {
        setDamageReason(spec.damageReasons[0])
      }
    }
  }

  async function handleSendReport() {
    if (!activeProduct) return setErrorMessage('Select a product / SKU.')
    const qty = Number(qtyInput)
    if (isNaN(qty) || qty <= 0 || !Number.isInteger(qty)) {
      setErrorMessage('Enter a valid positive whole number for affected quantity.')
      return
    }
    if (exceptionType === 'Damaged' && !damageReason.trim()) {
      setErrorMessage('Select a damage reason for the selected zone.')
      return
    }
    setErrorMessage('')

    const chosenReason =
      exceptionType === 'Damaged' ? damageReason : `Expired (${issueSource})`
    const productExpiry = activeProduct.expiry || undefined
    const detailText =
      noteInput.trim() ||
      (exceptionType === 'Damaged'
        ? `${damageReason} reported (${qty} ${unitScale}) in ${activeZoneSpec.zoneLabel}.`
        : `Expired product reported (${qty} ${unitScale}${productExpiry ? `, expiry ${productExpiry}` : ''}) under ${issueSource}.`)

    const structuredNote = buildStructuredExceptionNote({
      reason: chosenReason,
      unit: unitScale,
      department: departmentInput,
      zoneLabel: activeZoneSpec.zoneLabel,
      userNote: detailText,
    })

    const submittedAtIso = new Date().toISOString()
    const caseId = await addException({
      sku: activeProduct.sku,
      product: activeProduct.name,
      type: exceptionType,
      source: issueSource,
      qty,
      unit: unitScale,
      department: departmentInput,
      reason: chosenReason,
      batch: activeProduct.batch || 'N/A',
      note: structuredNote,
      supplier: activeProduct.supplier || 'Central Supplier',
      expiryDate: productExpiry,
      location: `${activeZoneSpec.zoneLabel} · ${activeProduct.bin || departmentInput}`,
    })
    if (!caseId) return
    setQtyInput('')
    setNoteInput('')
    setFeedbackModal({
      title: `${exceptionType} report sent to Manager!`,
      badgeText: `${exceptionType.toUpperCase()} REPORT SENT`,
      description:
        `The ${exceptionType.toLowerCase()} report (${issueSource}) has been routed to Warehouse Manager Stock Adjustments (${exceptionType === 'Damaged' ? 'Damaged Products Details' : 'Expired Products Details'}).`,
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
            <strong>{activeProduct.name} · {activeProduct.sku}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Category &amp; Source</span>
            <strong>{exceptionType} · {issueSource}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Department / Zone</span>
            <strong>{departmentInput} · {activeZoneSpec.zoneLabel}</strong>
          </div>
          {exceptionType === 'Damaged' && (
            <div className="ws-modal-item-row">
              <span style={{ color: 'var(--ws-muted)' }}>Damage Reason</span>
              <strong>{damageReason}</strong>
            </div>
          )}
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Affected Quantity</span>
            <strong>{qty} {unitScale}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Reported By &amp; Time</span>
            <strong>{staffFullName} · {formatWarehouseLocalDateTime(submittedAtIso)}</strong>
          </div>
        </>
      ),
      backLabel: 'Back to Exceptions',
      tone: exceptionType === 'Damaged' ? 'amber' : 'red',
      footNote: isRealMode ? undefined : 'Recorded in your browser-local workspace.',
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
            value: isRealMode ? String(exceptions.filter(e => e.status !== 'Resolved').length) : '04',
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
            value: isRealMode ? String(exceptions.filter(e => e.status === 'Resolved').length) : '09',
            caption: 'Previously completed',
            accentColor: '#15803d',
          },
        ]}
      />

      <div className="ws-warning-box">
        <strong>! &nbsp; SAFETY & QUARANTINE FIRST</strong>
        <p style={{ margin: '4px 0 0' }}>
          Quarantine goods on arrival or in storage. Staff can acknowledge a manager task, but return, removal and disposal require approval and a recorded action.
        </p>
      </div>

      {/* Instructions from Warehouse Manager (Figma 593:2549) */}
      <WarehouseStaffPanel
        id="ws-section-exceptions-instructions"
        title="Instructions from Warehouse Manager"
        description={isRealMode ? 'Review shared warehouse instructions and acknowledge them once.' : 'Acknowledge your assigned tasks, then record the completed action separately.'}
        extra={
          <span className="ws-pill ws-pill--amber">
            {unacknowledgedCount} to review
          </span>
        }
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
                <small>{inst.product} · {inst.detail}</small>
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
        {/* Report Damaged / Expired Product Form */}
        <WarehouseStaffPanel
          title="Report Damaged or Expired Product"
          description="Log damaged or expired items by supplier or within the warehouse. Reports route directly to Warehouse Manager Stock Adjustments."
        >
          <div style={{ marginBottom: '14px' }}>
            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ws-muted)', display: 'block', marginBottom: '6px' }}>
              ISSUE CATEGORY (DAMAGED / EXPIRED)
            </span>
            <div className="ws-type-selector">
              {(['Damaged', 'Expired'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={exceptionType === t ? 'selected' : ''}
                  onClick={() => {
                    setExceptionType(t)
                    setErrorMessage('')
                  }}
                >
                  {exceptionType === t ? '◉' : '○'} &nbsp; {t}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ws-muted)', display: 'block', marginBottom: '6px' }}>
              SOURCE ({exceptionType.toUpperCase()} ORIGIN)
            </span>
            <div className="ws-source-selector">
              {(['By Supplier', 'Within the Warehouse'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  className={issueSource === src ? 'selected' : ''}
                  onClick={() => setIssueSource(src)}
                >
                  {issueSource === src ? '●' : '○'} &nbsp; {src}
                </button>
              ))}
            </div>
          </div>

          <div
            style={{
              marginBottom: '14px',
              padding: '10px 12px',
              borderRadius: '8px',
              background: 'var(--ws-soft)',
              border: '1px solid var(--ws-border)',
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px',
              fontSize: '12px',
            }}
          >
            <span>
              Reported By (Staff): <strong>{staffFullName}</strong>
            </span>
            <span>
              Date &amp; Time (Sri Lanka Live): <strong>{formatWarehouseLocalDateTime(nowIso)}</strong>
            </span>
          </div>

          <div className="ws-form-grid">
            <label className="ws-col-full">
              PRODUCT / SKU *
              <select
                value={selectedSku}
                onChange={(e) => handleProductSelection(e.target.value)}
              >
                <option value="">{products.length ? 'Select a product' : 'No products recorded'}</option>
                {products.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.name} · {p.sku} ({p.stock} on record)
                  </option>
                ))}
              </select>
            </label>

            <label>
              DEPARTMENT (AUTO · EDITABLE) *
              <select
                value={departmentInput}
                onChange={(e) => setDepartmentInput(e.target.value as WarehouseDepartment)}
              >
                {WAREHOUSE_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </label>

            <label>
              STORAGE ZONE (AUTO · EDITABLE) *
              <select
                value={zoneCodeInput}
                onChange={(e) => handleZoneChange(e.target.value)}
              >
                {EXCEPTION_ZONE_CATALOG.map((zone) => (
                  <option key={zone.zoneCode} value={zone.zoneCode}>
                    {zone.zoneLabel}
                  </option>
                ))}
              </select>
            </label>

            {exceptionType === 'Damaged' && (
              <label className="ws-col-full">
                DAMAGE REASON ({activeZoneSpec.zoneLabel.toUpperCase()}) *
                <select
                  value={damageReason}
                  onChange={(e) => setDamageReason(e.target.value)}
                >
                  {zoneDamageReasons.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label>
              AFFECTED QUANTITY *
              <input
                type="number"
                min="1"
                step="1"
                placeholder="e.g. 5"
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
              />
            </label>

            <label>
              UNIT / SCALE *
              <select
                value={unitScale}
                onChange={(e) => setUnitScale(e.target.value as QuantityScaleOption)}
              >
                {QUANTITY_SCALE_OPTIONS.map((scale) => (
                  <option key={scale} value={scale}>
                    {scale}
                  </option>
                ))}
              </select>
            </label>

            <label className="ws-col-full">
              ADDITIONAL DETAILS / NOTES
              <textarea
                rows={3}
                placeholder="Optional extra observations for Warehouse Manager..."
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
              />
            </label>
          </div>

          {errorMessage && (
            <p style={{ color: 'var(--ws-red)', fontSize: '12px', margin: '10px 0 0' }} role="alert">
              {errorMessage}
            </p>
          )}

          <button
            type="button"
            className="ws-btn-primary ws-btn-wide"
            style={{ marginTop: '16px', minHeight: '44px' }}
            onClick={handleSendReport}
          >
            ➤ &nbsp; Submit {exceptionType} Report to Manager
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
                Submit the digital exception report. The manager evaluates supplier return vs disposal.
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
                Staff reports the issue. Manager decides what to do. Staff accepts and completes the approved task with a recorded movement.
              </p>
            </div>
          </div>
        </WarehouseStaffPanel>
      </div>

      {/* Exceptions History Table */}
      <WarehouseStaffPanel
        id="ws-section-exceptions-reports"
        title="Submitted reports and Warehouse Manager decisions"
        description={isRealMode ? 'Your reports and manager approval status' : 'Case history log for Central Warehouse'}
        extra={<button type="button" className="ws-btn-secondary" onClick={() => void refreshStaffWarehouse()}>↻ Refresh</button>}
      >
        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>CASE / PRODUCT</th>
                <th>TYPE &amp; SOURCE</th>
                <th>ZONE / REASON</th>
                <th>QUANTITY</th>
                <th>REPORTED BY &amp; TIME</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {!exceptions.length && <tr><td colSpan={6}>No exception reports.</td></tr>}
              {exceptions.map((ex) => {
                const parsedMeta = parseStructuredExceptionMeta(ex.note)
                const scaleLabel = ex.unit || parsedMeta.unit || 'units'
                const reasonLabel = ex.reason || parsedMeta.reason || 'Reported issue'
                const cleanDetails = parsedMeta.cleanNotes || ex.note
                const reporterLabel = ex.reportedByName || staffFullName
                const formattedTime = formatWarehouseLocalDateTime(ex.createdAtUtc || ex.date)
                return (
                <tr key={ex.id}>
                  <td>
                    <strong>
                      {ex.id} · {ex.product}
                    </strong>
                    <details style={{ marginTop: '4px' }}>
                      <summary style={{ cursor: 'pointer', fontSize: '12px', color: 'var(--ws-muted)' }}>Case details</summary>
                      <p style={{ margin: '4px 0' }}>{cleanDetails}</p>
                      {ex.actionRequired && <p style={{ margin: '4px 0', fontWeight: 600 }}>{ex.actionRequired}</p>}
                    </details>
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
                    <small style={{ display: 'block', marginTop: '4px', color: 'var(--ws-muted)' }}>{ex.source}</small>
                  </td>
                  <td>
                    <strong>{reasonLabel}</strong>
                    <small style={{ display: 'block', color: 'var(--ws-muted)' }}>{ex.location || parsedMeta.zoneLabel || 'Central Warehouse'}</small>
                  </td>
                  <td><strong>{ex.qty} {scaleLabel}</strong></td>
                  <td>
                    <strong>{reporterLabel}</strong>
                    <small style={{ display: 'block', color: 'var(--ws-muted)' }}>{formattedTime}</small>
                  </td>
                  <td>
                    <span
                      className={`ws-pill ${
                        ex.status === 'Approved' || ex.status === 'Resolved'
                          ? 'ws-pill--green'
                          : ex.status === 'Rejected'
                          ? 'ws-pill--red'
                          : ex.status === 'Task Issued'
                          ? 'ws-pill--blue'
                          : 'ws-pill--amber'
                      }`}
                    >
                      {ex.status}
                    </span>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </WarehouseStaffPanel>

      <div className="ws-info-box">
        <span>◈</span>
        <p>
          Manager approval and a recorded stock movement are required before returning, disposing of or writing off stock.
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
