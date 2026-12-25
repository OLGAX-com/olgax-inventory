import { useState } from 'react'
import { noteLimit } from '../../../branch/services/branchRules'
import { exceptionError, exceptionTypes, type ExceptionDraft } from '../../services/staffRules'
import type { StaffProduct } from '../../types/staffTypes'
import { StaffPanel } from '../StaffUI'

export function ExceptionForm({
  products,
  initial,
  onSend,
}: {
  products: Pick<StaffProduct, 'sku' | 'name' | 'batch'>[]
  initial: ExceptionDraft
  onSend: (draft: ExceptionDraft) => void
}) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  const change = (values: Partial<ExceptionDraft>) =>
    setDraft((current) => ({ ...current, ...values }))

  function submit() {
    const problem = exceptionError(draft)
    setError(problem)
    if (!problem) onSend(draft)
  }

  return (
    <StaffPanel
      title="Report a Product Exception"
      description="Send damage, expiry or near-expiry details to your Branch Manager."
    >
      <div className="bs-type-selector">
        {Object.keys(exceptionTypes).map((type) => (
          <button
            type="button"
            className={draft.type === type ? 'selected' : ''}
            onClick={() => change({ type })}
            key={type}
          >
            ◉ &nbsp;{type}
          </button>
        ))}
      </div>
      <div className="bs-form-grid">
        <label className="bs-full">
          PRODUCT / SKU
          <select
            value={draft.sku}
            onChange={(event) => {
              const product = products.find((item) => item.sku === event.target.value)
              change({ sku: event.target.value, batch: product?.batch ?? '' })
            }}
          >
            {!initial.sku && <option value="">Choose a product</option>}
            {products.map((product) => (
              <option value={product.sku} key={product.sku}>
                {product.name} · {product.sku}
              </option>
            ))}
          </select>
        </label>
        <label>
          BATCH NUMBER
          <input value={draft.batch} onChange={(event) => change({ batch: event.target.value })} />
        </label>
        <label>
          AFFECTED QUANTITY
          <input
            type="number"
            min="1"
            value={draft.quantity}
            onChange={(event) => change({ quantity: event.target.value })}
          />
        </label>
        <label>
          SHELF / LOCATION
          <input value={draft.shelf} onChange={(event) => change({ shelf: event.target.value })} />
        </label>
        <label>
          EXPIRY DATE (IF RELEVANT)
          <input
            type="date"
            value={draft.expiry}
            onChange={(event) => change({ expiry: event.target.value })}
          />
        </label>
        <label className="bs-full">
          MESSAGE TO BRANCH MANAGER
          <textarea
            rows={4}
            maxLength={noteLimit}
            value={draft.note}
            onChange={(event) => change({ note: event.target.value })}
          />
        </label>
      </div>
      {error && <p className="bs-error">{error}</p>}
      <button type="button" className="bs-primary bs-wide" onClick={submit}>
        ➤ &nbsp; Send Report to Branch Manager
      </button>
    </StaffPanel>
  )
}
