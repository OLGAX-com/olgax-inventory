import { useState } from 'react'
import { useWarehouse } from '../data/warehouseStore'
import {
  computeDiscountedUnitPrice,
  convertMeasureAmount,
  EXCEPTION_MEASURE_UNITS,
  loadExceptionDispositions,
  QUICK_DEAL_DISCOUNTS,
  resolveExceptionQuantityMeasure,
  resolveInventoryProductSpecs,
  resolveMeasureToStockAndLabel,
  saveExceptionDispositions,
  type ExceptionDispositionsStore,
  type ExceptionMeasureUnit,
  type QuickDealDiscount,
} from '../data/expiryRulesAndSpecs'

export type ExceptionDispositionMode = 'quick_deal' | 'disposal' | 'return' | 'charity'

export type ExceptionDispositionTarget = {
  exceptionId: string
  sku: string
  productName: string
  qty: number
  issueLabel: string
  dueOrDetailText: string
  expiryDate: string
  allowedModes: ExceptionDispositionMode[]
  defaultMode: ExceptionDispositionMode
  deductWarehouseStock?: boolean
  stockAlreadyDeducted?: boolean
  allowSkip?: boolean
}

type Props = {
  target: ExceptionDispositionTarget
  onClose: () => void
  onCompleted: (notice: { title: string; desc: string }, demoNextStore?: ExceptionDispositionsStore) => void
}

const BRANCH_OPTIONS = [
  'All Branches',
  'Moratuwa Branch (BR-001)',
  'Kandy City Branch (BR-002)',
  'Galle Fort Branch (BR-003)',
  'Kurunegala Branch (BR-004)',
  'Negombo Coastal Branch (BR-005)',
] as const

const QUICK_DEAL_REASONS = [
  'Lots of nearly expiry',
  'Fast clearance before expiry',
  'High batch stock volume',
  'Minor packaging / cosmetic damage',
  'Other',
] as const

const RETURN_REASONS = [
  'Already expired stock return',
  'Near-expiry return before cutoff',
  'Damaged / packaging defect',
  'Supplier credit replacement claim',
  'Other',
] as const

const CHARITY_ORGANIZATIONS = [
  'Colombo Food Bank',
  'Lanka Community Kitchen',
  'Sarvodaya Elder Care',
  'Other',
] as const

const DISPOSAL_METHODS = [
  'Certified Waste Contractor',
  'Municipal Organic / Composting',
  'Incineration / On-Site Destruction',
  'Hazardous / Cold-Chain Quarantine Disposal',
  'Other',
] as const

const DISPOSAL_REASONS = [
  'Passed expiry date — unsafe for sale',
  'Spoiled / fungal / contaminated batch',
  'Damaged / unsealed packaging beyond recovery',
  'Regulatory compliance write-off',
  'Other',
] as const

export function ExceptionDispositionModal({ target, onClose, onCompleted }: Props) {
  const { products, createExceptionDisposition, isRealMode } = useWarehouse()

  const isDamagedFlow = /damag/i.test(target.issueLabel)
  const stockAlreadyDeducted = target.stockAlreadyDeducted ?? false
  const deductStock = !stockAlreadyDeducted && (target.deductWarehouseStock ?? true)

  const matchedProduct = products.find((p) => p.sku.toUpperCase() === target.sku.toUpperCase())
  const specs = resolveInventoryProductSpecs(
    matchedProduct || {
      sku: target.sku,
      name: target.productName,
      category: '',
      stock: 0,
      unitPrice: 'LKR 0',
    }
  )
  const origPrice = specs.pricePerUnitLkr
  const targetMeasure = resolveExceptionQuantityMeasure(
    target.productName,
    matchedProduct?.netWeight,
    Math.max(1, target.qty)
  )

  const [dispositionMode, setDispositionMode] = useState<ExceptionDispositionMode>(target.defaultMode)
  const [measureQty, setMeasureQty] = useState<string>(String(targetMeasure.defaultQty || Math.max(1, target.qty)))
  const [measureUnit, setMeasureUnit] = useState<ExceptionMeasureUnit>(targetMeasure.defaultUnit)

  const [dealDiscount, setDealDiscount] = useState<QuickDealDiscount>(30)
  const [dealBranch, setDealBranch] = useState<string>(BRANCH_OPTIONS[0])
  const [dealReason, setDealReason] = useState<string>(
    isDamagedFlow ? 'Minor packaging / cosmetic damage' : QUICK_DEAL_REASONS[0]
  )
  const [dealCustomReason, setDealCustomReason] = useState<string>('')

  const [disposalMethod, setDisposalMethod] = useState<string>(DISPOSAL_METHODS[0])
  const [disposalCustomMethod, setDisposalCustomMethod] = useState<string>('')
  const [disposalReason, setDisposalReason] = useState<string>(
    isDamagedFlow ? 'Damaged / unsealed packaging beyond recovery' : DISPOSAL_REASONS[0]
  )
  const [disposalCustomReason, setDisposalCustomReason] = useState<string>('')
  const [disposalNotes, setDisposalNotes] = useState<string>('')

  const [returnReason, setReturnReason] = useState<string>(
    isDamagedFlow ? 'Damaged / packaging defect' : RETURN_REASONS[0]
  )
  const [returnCustomReason, setReturnCustomReason] = useState<string>('')
  const [returnNotes, setReturnNotes] = useState<string>('')

  const [charityOrg, setCharityOrg] = useState<string>(CHARITY_ORGANIZATIONS[0])
  const [charityCustomOrg, setCharityCustomOrg] = useState<string>('')
  const [charityNotes, setCharityNotes] = useState<string>('')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const dealPrice = computeDiscountedUnitPrice(origPrice, dealDiscount)
  const resolvedMeasure = resolveMeasureToStockAndLabel(
    Number(measureQty),
    measureUnit,
    targetMeasure,
    target.qty
  )

  const persistDemoStore = (updater: (prev: ExceptionDispositionsStore) => ExceptionDispositionsStore) => {
    const next = updater(loadExceptionDispositions())
    saveExceptionDispositions(next)
    return next
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (resolvedMeasure.error || resolvedMeasure.stockUnitsToDeduct <= 0) {
      setError(resolvedMeasure.error ?? 'Enter a valid quantity greater than zero.')
      return
    }
    const qtyNum = resolvedMeasure.stockUnitsToDeduct
    const finalMeasureLabel = resolvedMeasure.measureLabel
    const nowLabel = new Date().toLocaleDateString('en-CA')

    if (dispositionMode === 'quick_deal') {
      const finalReason = dealReason === 'Other' ? dealCustomReason.trim() : dealReason
      if (!finalReason) {
        setError('Enter the reason for this Quick Deal.')
        return
      }
      setSaving(true)
      try {
        let demoNext: ExceptionDispositionsStore | undefined
        if (isRealMode && createExceptionDisposition) {
          await createExceptionDisposition({
            dispositionType: 'QuickDeal',
            exceptionId: target.exceptionId,
            sku: target.sku,
            productName: target.productName,
            qty: qtyNum,
            originalUnitPriceLkr: origPrice,
            discountPercent: dealDiscount,
            targetOrOrganization: dealBranch,
            reason: finalReason,
            expiryDate: target.expiryDate,
            measureLabel: finalMeasureLabel,
            deductWarehouseStock: deductStock,
          })
        } else {
          demoNext = persistDemoStore((prev) => ({
            ...prev,
            quickDeals: [
              {
                id: `QD-${Date.now().toString().slice(-4)}`,
                exceptionId: target.exceptionId,
                sku: target.sku,
                productName: target.productName,
                qty: qtyNum,
                measureLabel: finalMeasureLabel,
                originalUnitPriceLkr: origPrice,
                discountPercent: dealDiscount,
                discountedUnitPriceLkr: dealPrice,
                targetBranch: dealBranch,
                reason: finalReason,
                expiryDate: target.expiryDate,
                createdAt: nowLabel,
                createdAtUtc: new Date().toISOString(),
                status: 'Sent to Branches' as const,
              },
              ...prev.quickDeals,
            ],
          }))
        }
        onCompleted(
          {
            title: 'Quick Deal Sent to Branches',
            desc: `${target.productName} (${finalMeasureLabel}) sent to ${dealBranch} at ${dealDiscount}% discount (LKR ${dealPrice.toLocaleString()}/unit) — Reason: ${finalReason}.`,
          },
          demoNext
        )
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to save Quick Deal.')
      } finally {
        setSaving(false)
      }
      return
    }

    if (dispositionMode === 'disposal') {
      const finalMethod = disposalMethod === 'Other' ? disposalCustomMethod.trim() : disposalMethod
      if (!finalMethod) {
        setError('Enter the disposal method.')
        return
      }
      const finalReason = disposalReason === 'Other' ? disposalCustomReason.trim() : disposalReason
      if (!finalReason) {
        setError('Enter the reason for disposal.')
        return
      }
      const finalNotes =
        disposalNotes.trim() ||
        (isDamagedFlow
          ? 'Damaged stock removed and sent to certified disposal.'
          : 'Expired stock removed from warehouse storage and disposed.')
      setSaving(true)
      try {
        let demoNext: ExceptionDispositionsStore | undefined
        if (isRealMode && createExceptionDisposition) {
          await createExceptionDisposition({
            dispositionType: 'Disposal',
            exceptionId: target.exceptionId,
            sku: target.sku,
            productName: target.productName,
            qty: qtyNum,
            originalUnitPriceLkr: 0,
            discountPercent: 0,
            targetOrOrganization: finalMethod,
            reason: finalReason,
            notes: finalNotes,
            expiryDate: target.expiryDate,
            measureLabel: finalMeasureLabel,
            deductWarehouseStock: deductStock,
          })
        } else {
          demoNext = persistDemoStore((prev) => ({
            ...prev,
            disposals: [
              {
                id: `DSP-${Date.now().toString().slice(-4)}`,
                exceptionId: target.exceptionId,
                sku: target.sku,
                productName: target.productName,
                qty: qtyNum,
                measureLabel: finalMeasureLabel,
                disposalMethod: finalMethod,
                reason: finalReason,
                notes: finalNotes,
                expiryDate: target.expiryDate,
                createdAt: nowLabel,
                createdAtUtc: new Date().toISOString(),
                status: 'Disposed' as const,
              },
              ...prev.disposals,
            ],
          }))
        }
        onCompleted(
          {
            title: isDamagedFlow ? 'Damaged Product Disposed' : 'Expired Product Disposed',
            desc: `${target.productName} (${finalMeasureLabel}) disposed via ${finalMethod}${deductStock ? ' and deducted from warehouse inventory' : ' (supplier claim logged without shelf deduction)'}.`,
          },
          demoNext
        )
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to record product disposal.')
      } finally {
        setSaving(false)
      }
      return
    }

    if (dispositionMode === 'return') {
      const finalReason = returnReason === 'Other' ? returnCustomReason.trim() : returnReason
      if (!finalReason) {
        setError('Enter the reason for returning to Purchasing Manager.')
        return
      }
      const finalNotes =
        returnNotes.trim() || 'Awaiting Purchasing Manager pickup / supplier credit confirmation.'
      setSaving(true)
      try {
        let demoNext: ExceptionDispositionsStore | undefined
        if (isRealMode && createExceptionDisposition) {
          await createExceptionDisposition({
            dispositionType: 'Return',
            exceptionId: target.exceptionId,
            sku: target.sku,
            productName: target.productName,
            qty: qtyNum,
            originalUnitPriceLkr: 0,
            discountPercent: 0,
            targetOrOrganization: 'Sakith Wijesinghe',
            reason: finalReason,
            notes: finalNotes,
            expiryDate: target.expiryDate,
            measureLabel: finalMeasureLabel,
            deductWarehouseStock: deductStock,
          })
        } else {
          demoNext = persistDemoStore((prev) => ({
            ...prev,
            returns: [
              {
                id: `RET-${Date.now().toString().slice(-4)}`,
                exceptionId: target.exceptionId,
                sku: target.sku,
                productName: target.productName,
                qty: qtyNum,
                measureLabel: finalMeasureLabel,
                purchasingManager: 'Sakith Wijesinghe',
                reason: finalReason,
                notes: finalNotes,
                expiryDate: target.expiryDate,
                createdAt: nowLabel,
                createdAtUtc: new Date().toISOString(),
                status: 'Sent to Purchasing Manager' as const,
              },
              ...prev.returns,
            ],
          }))
        }
        onCompleted(
          {
            title: 'Return Sent to Purchasing Manager',
            desc: `${target.productName} (${finalMeasureLabel}) logged for return to Purchasing Manager — Reason: ${finalReason}.`,
          },
          demoNext
        )
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to send return.')
      } finally {
        setSaving(false)
      }
      return
    }

    const finalOrg = charityOrg === 'Other' ? charityCustomOrg.trim() : charityOrg
    if (!finalOrg) {
      setError('Enter the charity organization name.')
      return
    }
    const finalCharityNotes =
      charityNotes.trim() || 'Cleared after warehouse quality screening for community donation.'
    setSaving(true)
    try {
      let demoNext: ExceptionDispositionsStore | undefined
      if (isRealMode && createExceptionDisposition) {
        await createExceptionDisposition({
          dispositionType: 'Charity',
          exceptionId: target.exceptionId,
          sku: target.sku,
          productName: target.productName,
          qty: qtyNum,
          originalUnitPriceLkr: 0,
          discountPercent: 0,
          targetOrOrganization: finalOrg,
          notes: finalCharityNotes,
          expiryDate: target.expiryDate,
          measureLabel: finalMeasureLabel,
          deductWarehouseStock: deductStock,
        })
      } else {
        demoNext = persistDemoStore((prev) => ({
          ...prev,
          charities: [
            {
              id: `CHR-${Date.now().toString().slice(-4)}`,
              exceptionId: target.exceptionId,
              sku: target.sku,
              productName: target.productName,
              qty: qtyNum,
              measureLabel: finalMeasureLabel,
              organization: finalOrg,
              notes: finalCharityNotes,
              expiryDate: target.expiryDate,
              createdAt: nowLabel,
              createdAtUtc: new Date().toISOString(),
              status: 'Allocated to Charity' as const,
            },
            ...prev.charities,
          ],
        }))
      }
      onCompleted(
        {
          title: 'Charity Allocation Recorded',
          desc: `${target.productName} (${finalMeasureLabel}) allocated to ${finalOrg}.`,
        },
        demoNext
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record charity allocation.')
    } finally {
      setSaving(false)
    }
  }

  const renderQuantityMeasureField = (labelText: string) => (
    <div className="wm-field">
      <label>{labelText}</label>
      <div style={{ display: 'flex', gap: '8px' }}>
        <input
          type="number"
          step="any"
          min="0.01"
          className="wm-input"
          value={measureQty}
          onChange={(e) => {
            setMeasureQty(e.target.value)
            setError('')
          }}
          required
          style={{ flex: 1 }}
        />
        <select
          aria-label="Quantity unit"
          className="wm-select"
          value={measureUnit}
          onChange={(e) => {
            const nextUnit = e.target.value as ExceptionMeasureUnit
            const numeric = Number(measureQty)
            if (Number.isFinite(numeric) && numeric > 0) {
              const converted = convertMeasureAmount(
                numeric,
                measureUnit,
                nextUnit,
                targetMeasure.perUnitKg,
                targetMeasure.perUnitL
              )
              setMeasureQty(String(converted))
            }
            setMeasureUnit(nextUnit)
            setError('')
          }}
          style={{ width: '92px' }}
        >
          {EXCEPTION_MEASURE_UNITS.map((u) => (
            <option key={u} value={u}>{u}</option>
          ))}
        </select>
      </div>
      {resolvedMeasure.measureLabel && !resolvedMeasure.error && (
        <small className="wm-td-muted" style={{ fontSize: '11px', marginTop: '4px', display: 'block' }}>
          {stockAlreadyDeducted
            ? 'Stock Already Deducted on Approval · Allocation: '
            : deductStock
            ? 'Inventory Deduction: '
            : 'Supplier Batch Claim: '}
          <strong>{resolvedMeasure.measureLabel}</strong>
        </small>
      )}
    </div>
  )

  const modeLabels: Record<ExceptionDispositionMode, string> = {
    quick_deal: 'Quick Deal (Branches)',
    disposal: isDamagedFlow ? 'Disposal (Write-Off)' : 'Disposal (Expired Write-Off)',
    return: 'Return (Purchasing Manager)',
    charity: 'Charity (Donation)',
  }

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="wm-modal-card wm-action-alert-modal" role="dialog" aria-modal="true" aria-label="Exception Action Dispatch">
        <button
          type="button"
          className="wm-modal-close"
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>

        <span className="wm-eyebrow">EXCEPTION DISPOSITION ACTION</span>
        <h2 style={{ marginBottom: '4px' }}>{target.productName}</h2>
        <p style={{ marginTop: 0, fontSize: '12.5px', color: 'var(--wm-text-muted)' }}>
          {target.sku} · {target.issueLabel} · {target.dueOrDetailText}
          {target.expiryDate && target.expiryDate !== '—' ? ` · Expiry: ${target.expiryDate}` : ''}
          {` · Quantity: ${targetMeasure.primaryDisplay || `${target.qty} units`}${targetMeasure.secondaryDisplay ? ` (${targetMeasure.secondaryDisplay})` : ''}`}
        </p>

        <div className="wm-disposition-tabs" role="tablist" aria-label="Select exception action type">
          {target.allowedModes.map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={dispositionMode === mode}
              className={`wm-disposition-tab ${dispositionMode === mode ? 'active' : ''}`}
              onClick={() => {
                setDispositionMode(mode)
                setError('')
              }}
            >
              {modeLabels[mode]}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => { void handleSubmit(e) }} className="wm-form-vertical" style={{ marginTop: '14px' }}>
          {dispositionMode === 'disposal' && (
            <>
              <div className="wm-deal-price-preview">
                <div>
                  <span>Action</span>
                  <strong>{isDamagedFlow ? 'Damaged Stock Disposal & Removal' : 'Expired Stock Disposal & Removal'}</strong>
                </div>
              <div>
                <span>{stockAlreadyDeducted ? 'Stock Status' : deductStock ? 'Product / Expiry' : 'Product / Source'}</span>
                <strong>
                  {stockAlreadyDeducted
                    ? `${target.sku} · Stock deducted on approval`
                    : `${target.sku} · ${target.expiryDate !== '—' ? target.expiryDate : target.issueLabel}`}
                </strong>
              </div>
              </div>

              <div className="wm-form-grid-2">
                {renderQuantityMeasureField('DISPOSAL QUANTITY *')}
                <div className="wm-field">
                  <label>DISPOSAL METHOD *</label>
                  <select
                    className="wm-select"
                    value={disposalMethod}
                    onChange={(e) => setDisposalMethod(e.target.value)}
                  >
                    {DISPOSAL_METHODS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              {disposalMethod === 'Other' && (
                <div className="wm-field">
                  <label>TYPE DISPOSAL METHOD *</label>
                  <input
                    className="wm-input"
                    value={disposalCustomMethod}
                    onChange={(e) => setDisposalCustomMethod(e.target.value)}
                    placeholder="Enter disposal method..."
                    required
                  />
                </div>
              )}

              <div className="wm-field">
                <label>DISPOSAL REASON *</label>
                <select
                  className="wm-select"
                  value={disposalReason}
                  onChange={(e) => setDisposalReason(e.target.value)}
                >
                  {DISPOSAL_REASONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {disposalReason === 'Other' && (
                <div className="wm-field">
                  <label>TYPE CUSTOM DISPOSAL REASON *</label>
                  <input
                    className="wm-input"
                    value={disposalCustomReason}
                    onChange={(e) => setDisposalCustomReason(e.target.value)}
                    placeholder="Enter reason for disposal..."
                    required
                  />
                </div>
              )}

              <div className="wm-field">
                <label>DISPOSAL NOTES / VERIFICATION</label>
                <textarea
                  rows={3}
                  className="wm-textarea"
                  value={disposalNotes}
                  onChange={(e) => setDisposalNotes(e.target.value)}
                  placeholder="Optional witness name, destruction manifest, or audit notes..."
                />
              </div>
            </>
          )}

          {dispositionMode === 'quick_deal' && (
            <>
              <div className="wm-field">
                <label>SELECT PRICE REDUCTION PERCENTAGE FOR BRANCHES *</label>
                <div className="wm-discount-grid">
                  {QUICK_DEAL_DISCOUNTS.map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      className={`wm-discount-btn ${dealDiscount === pct ? 'active' : ''}`}
                      onClick={() => setDealDiscount(pct)}
                    >
                      {pct}% Off
                    </button>
                  ))}
                </div>
              </div>

              <div className="wm-deal-price-preview">
                <div>
                  <span>Original Price / Unit</span>
                  <strong>LKR {origPrice.toLocaleString()}</strong>
                </div>
                <div>
                  <span>Quick Deal Price ({dealDiscount}% Off)</span>
                  <strong className="wm-text-primary">
                    {dealDiscount === 100 ? 'LKR 0 (100% Off)' : `LKR ${dealPrice.toLocaleString()} / unit`}
                  </strong>
                </div>
                <div>
                  <span>Total Deal Value ({resolvedMeasure.measureLabel || `${measureQty} ${measureUnit}`})</span>
                  <strong>LKR {(dealPrice * Math.max(0, resolvedMeasure.stockUnitsToDeduct)).toLocaleString()}</strong>
                </div>
              </div>

              <div className="wm-form-grid-2">
                <div className="wm-field">
                  <label>TARGET BRANCH *</label>
                  <select
                    className="wm-select"
                    value={dealBranch}
                    onChange={(e) => setDealBranch(e.target.value)}
                  >
                    {BRANCH_OPTIONS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
                {renderQuantityMeasureField('QUANTITY TO SEND *')}
              </div>

              <div className="wm-field">
                <label>QUICK DEAL REASON *</label>
                <select
                  className="wm-select"
                  value={dealReason}
                  onChange={(e) => setDealReason(e.target.value)}
                >
                  {QUICK_DEAL_REASONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {dealReason === 'Other' && (
                <div className="wm-field">
                  <label>TYPE CUSTOM REASON *</label>
                  <input
                    className="wm-input"
                    value={dealCustomReason}
                    onChange={(e) => setDealCustomReason(e.target.value)}
                    placeholder="Enter reason for this quick deal..."
                    required
                  />
                </div>
              )}
            </>
          )}

          {dispositionMode === 'return' && (
            <>
              <div className="wm-deal-price-preview">
                <div>
                  <span>Destination</span>
                  <strong>Purchasing Manager (Sakith Wijesinghe)</strong>
                </div>
                <div>
                  <span>Product / Issue</span>
                  <strong>{target.sku} · {target.expiryDate !== '—' ? target.expiryDate : target.issueLabel}</strong>
                </div>
              </div>

              <div className="wm-form-grid-2">
                {renderQuantityMeasureField('RETURN QUANTITY *')}
                <div className="wm-field">
                  <label>RETURN REASON *</label>
                  <select
                    className="wm-select"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                  >
                    {RETURN_REASONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>

              {returnReason === 'Other' && (
                <div className="wm-field">
                  <label>TYPE CUSTOM RETURN REASON *</label>
                  <input
                    className="wm-input"
                    value={returnCustomReason}
                    onChange={(e) => setReturnCustomReason(e.target.value)}
                    placeholder="Enter return reason..."
                    required
                  />
                </div>
              )}

              <div className="wm-field">
                <label>NOTES FOR PURCHASING MANAGER</label>
                <textarea
                  rows={3}
                  className="wm-textarea"
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder="Optional credit note or pickup details..."
                />
              </div>
            </>
          )}

          {dispositionMode === 'charity' && (
            <>
              <div className="wm-form-grid-2">
                <div className="wm-field">
                  <label>CHARITY ORGANIZATION *</label>
                  <select
                    className="wm-select"
                    value={charityOrg}
                    onChange={(e) => setCharityOrg(e.target.value)}
                  >
                    {CHARITY_ORGANIZATIONS.map((org) => (
                      <option key={org} value={org}>{org}</option>
                    ))}
                  </select>
                </div>
                {renderQuantityMeasureField('QUANTITY TO DONATE *')}
              </div>

              {charityOrg === 'Other' && (
                <div className="wm-field">
                  <label>TYPE ORGANIZATION NAME *</label>
                  <input
                    className="wm-input"
                    value={charityCustomOrg}
                    onChange={(e) => setCharityCustomOrg(e.target.value)}
                    placeholder="Enter charity organization name..."
                    required
                  />
                </div>
              )}

              <div className="wm-field">
                <label>HANDLING &amp; VERIFICATION NOTES</label>
                <textarea
                  rows={3}
                  className="wm-textarea"
                  value={charityNotes}
                  onChange={(e) => setCharityNotes(e.target.value)}
                  placeholder="Record quality screening / dispatch details..."
                />
              </div>
            </>
          )}

          {error && (
            <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
              {error}
            </p>
          )}

          <div className="wm-modal-btn-row">
            <button type="button" className="wm-btn wm-btn--outline" onClick={onClose}>
              {target.allowSkip ? 'Skip for Now' : 'Cancel'}
            </button>
            <button type="submit" className="wm-btn wm-btn--primary" disabled={saving}>
              {saving
                ? 'Saving…'
                : dispositionMode === 'quick_deal'
                ? `Send ${dealDiscount}% Quick Deal to Branches`
                : dispositionMode === 'disposal'
                ? 'Confirm Disposal'
                : dispositionMode === 'return'
                ? 'Send Return to Purchasing Manager'
                : 'Confirm Charity Allocation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
