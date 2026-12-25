import { useState } from 'react'
import { noteLimit } from '../../../branch/services/branchRules'
import { priorities, stockRequestError } from '../../services/staffRules'
import type { StaffProduct } from '../../types/staffTypes'
import { StaffPanel, StaffPill } from '../StaffUI'

export type StockRequestDraft = { sku: string; quantity: string; priority: string; note: string }
type Product = Pick<StaffProduct, 'sku' | 'name' | 'stock' | 'category'>

/** The request form and the list of low stock. A click on a low product fills the form. */
export function StockRequestEditor({
  products,
  initial,
  alerts,
  branch,
  sender,
  categories,
  hint,
  onSend,
}: {
  products: Product[]
  initial: Omit<StockRequestDraft, 'priority'>
  alerts: { sku: string; priority: string }[]
  branch: string
  sender: string
  /** Demo mode can change the category. Without this list it only shows the product category. */
  categories?: string[]
  hint: string
  onSend: (draft: StockRequestDraft, product: Product) => void
}) {
  const [draft, setDraft] = useState<StockRequestDraft>({ ...initial, priority: 'High' })
  const [error, setError] = useState('')
  const product = products.find((item) => item.sku === draft.sku)
  const change = (values: Partial<StockRequestDraft>) =>
    setDraft((current) => ({ ...current, ...values }))

  function submit() {
    const problem = stockRequestError({ ...draft, sku: product?.sku ?? '' })
    setError(problem)
    if (!problem && product) onSend(draft, product)
  }

  return (
    <div className="bs-grid bs-requests-cols">
      <StaffPanel
        title="Send a low-stock alert"
        description="Share product and shortage details with your Branch Manager."
      >
        <div className="bs-info">
          <strong>TO &nbsp; Branch Manager — {branch}</strong>
          <p>FROM &nbsp; {sender} · Branch Staff</p>
        </div>
        <div className="bs-form-grid">
          <label className="bs-full">
            PRODUCT / SEARCH
            <select value={draft.sku} onChange={(event) => change({ sku: event.target.value })}>
              {!initial.sku && <option value="">Choose a product</option>}
              {products.map((item) => (
                <option value={item.sku} key={item.sku}>
                  {item.name} · {item.sku}
                </option>
              ))}
            </select>
          </label>
          <label>
            AVAILABLE QUANTITY
            <input value={product ? `${product.stock} units` : '—'} readOnly />
          </label>
          <label>
            REQUESTED QUANTITY
            <input
              type="number"
              min="1"
              value={draft.quantity}
              onChange={(event) => change({ quantity: event.target.value })}
            />
          </label>
          <label>
            PRIORITY LEVEL
            <select
              value={draft.priority}
              onChange={(event) => change({ priority: event.target.value })}
            >
              {priorities.map((priority) => (
                <option key={priority}>{priority}</option>
              ))}
            </select>
          </label>
          <label>
            STOCK CATEGORY
            {categories ? (
              // A new product starts the list again with its own category.
              <select key={draft.sku} defaultValue={product?.category}>
                {categories.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            ) : (
              <input readOnly value={product?.category ?? ''} />
            )}
          </label>
          <label className="bs-full">
            MESSAGE TO BRANCH MANAGER
            <textarea
              rows={5}
              maxLength={noteLimit}
              value={draft.note}
              onChange={(event) => change({ note: event.target.value })}
            />
          </label>
        </div>
        <p className="bs-muted">You can include shelf location, urgency and expected demand.</p>
        {error && <p className="bs-error">{error}</p>}
        <button type="button" className="bs-primary bs-wide" onClick={submit}>
          ➤ &nbsp; Send Request to Branch Manager
        </button>
        <small className="bs-muted">{hint}</small>
      </StaffPanel>
      <StaffPanel title="Stock alerts" description="Products that may need replenishment">
        <div className="bs-list">
          {alerts.map((alert) => {
            const lowProduct = products.find((item) => item.sku === alert.sku)
            return (
              lowProduct && (
                <button
                  type="button"
                  className="bs-stock-alert"
                  key={alert.sku}
                  onClick={() => change(alert)}
                >
                  <div>
                    <strong>{lowProduct.name}</strong>
                    <small>
                      {lowProduct.sku} · {lowProduct.category}
                    </small>
                    <small>In stock: {lowProduct.stock} units</small>
                  </div>
                  <StaffPill status={alert.priority} />
                </button>
              )
            )
          })}
        </div>
        <div className="bs-info">
          <strong>HOW IT WORKS</strong>
          <p>1. Send low-stock details to the manager.</p>
          <p>2. Manager reviews and raises stock request.</p>
          <p>3. Track the decision under Sent Requests.</p>
        </div>
      </StaffPanel>
    </div>
  )
}
