import { useState } from 'react'
import { demoExceptionDraft } from '../../data/demo/work'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseProduct } from '../../types/warehouseStaffTypes'
import { warehouseLimits } from '../../../warehouse/warehouseLimits'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import {
  emptyExceptionDraft,
  exceptionDraftError,
  exceptionTypes,
  toExceptionInput,
  type ExceptionDraft,
} from './exceptionReport'

type Props = {
  onSent: (caseId: string, draft: ExceptionDraft, product: WarehouseProduct) => void
}

export function ExceptionReportForm({ onSent }: Props) {
  const { products, addException, isRealMode } = useWarehouseStaff()
  const [draft, setDraft] = useState(isRealMode ? emptyExceptionDraft : demoExceptionDraft)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const product =
    products.find((item) => item.sku === draft.sku) ?? (isRealMode ? undefined : products[0])

  const change = (values: Partial<ExceptionDraft>) =>
    setDraft((current) => ({ ...current, ...values }))

  function chooseProduct(sku: string) {
    const chosen = products.find((item) => item.sku === sku)
    change({ sku, batch: chosen?.batch ?? '' })
    if (isRealMode) change({ supplier: chosen?.supplier ?? '', expiryDate: chosen?.expiry ?? '' })
  }

  async function send() {
    const problem = exceptionDraftError(draft, product)
    setError(problem)
    if (problem || !product) return

    setSending(true)
    const caseId = await addException(toExceptionInput(draft, product))
    setSending(false)
    if (!caseId) return
    if (isRealMode) change({ quantity: '', note: '' })
    onSent(caseId, draft, product)
  }

  return (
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
            className={draft.source === 'Supplier arrival' ? 'selected' : ''}
            onClick={() => change({ source: 'Supplier arrival' })}
          >
            {draft.source === 'Supplier arrival' ? '●' : '○'} &nbsp; Supplier arrival
          </button>
          <button
            type="button"
            className={draft.source === 'Stored stock' ? 'selected' : ''}
            onClick={() => change({ source: 'Stored stock' })}
          >
            {draft.source === 'Stored stock' ? '●' : '○'} &nbsp; Stored stock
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
          {exceptionTypes.map((type) => (
            <button
              key={type}
              type="button"
              className={draft.type === type ? 'selected' : ''}
              onClick={() => change({ type })}
            >
              {draft.type === type ? '◉' : '○'} &nbsp; {type}
            </button>
          ))}
        </div>
      </div>

      <div className="ws-form-grid">
        <label className="ws-col-full">
          PRODUCT / SKU
          <select value={draft.sku} onChange={(e) => chooseProduct(e.target.value)}>
            {isRealMode && (
              <option value="">
                {products.length ? 'Select a product' : 'No products recorded'}
              </option>
            )}
            {products.map((product) => (
              <option key={product.sku} value={product.sku}>
                {product.name} · {product.sku}
              </option>
            ))}
          </select>
        </label>

        <label>
          BATCH NUMBER
          <input
            maxLength={warehouseLimits.batchLength}
            value={draft.batch}
            onChange={(e) => change({ batch: e.target.value })}
          />
        </label>

        <label>
          AFFECTED QUANTITY
          <input
            type="number"
            min="1"
            value={draft.quantity}
            onChange={(e) => change({ quantity: e.target.value })}
          />
        </label>

        <label>
          EXPIRY DATE (IF RELEVANT)
          <input
            type="date"
            value={draft.expiryDate}
            onChange={(e) => change({ expiryDate: e.target.value })}
          />
        </label>

        <label>
          SUPPLIER / PURCHASE ORDER
          <input
            maxLength={warehouseLimits.supplierLength}
            value={draft.supplier}
            onChange={(e) => change({ supplier: e.target.value })}
          />
        </label>

        <label className="ws-col-full">
          MESSAGE TO WAREHOUSE MANAGER
          <textarea
            rows={4}
            maxLength={warehouseLimits.exceptionNoteLength}
            value={draft.note}
            onChange={(e) => change({ note: e.target.value })}
          />
        </label>
      </div>

      {error && (
        <p role="alert" style={{ color: 'var(--ws-red)', fontSize: '12px', margin: '10px 0 0' }}>
          {error}
        </p>
      )}

      <button
        type="button"
        className="ws-btn-primary ws-btn-wide"
        style={{ marginTop: '16px', minHeight: '44px' }}
        disabled={sending}
        onClick={() => void send()}
      >
        ➤ &nbsp; Send Exception Report
      </button>
    </WarehouseStaffPanel>
  )
}
