import { useState, type FormEvent } from 'react'
import type { SaveBranchRecord, Workspace } from '../../real/branchApi'
import { countError, countReasonLimit } from '../../services/branchRules'
import { activeProducts, productById, stockOf } from '../../services/branchViews'
import { Panel } from '../ui/BranchUI'

const emptyCount = {
  skuId: '',
  quantity: '',
  threshold: '',
  reason: '',
  version: null as string | null,
}

/** The manager records a physical count and the low-stock level of one product. */
export function StockCountForm({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const [draft, setDraft] = useState(emptyCount)
  const [error, setError] = useState('')
  const product = productById(data, draft.skuId)
  const recorded = stockOf(data, draft.skuId)
  const change = (values: Partial<typeof emptyCount>) =>
    setDraft((current) => ({ ...current, ...values }))

  function selectProduct(skuId: string) {
    const stock = stockOf(data, skuId)
    change({
      skuId,
      quantity: String(stock?.quantity ?? 0),
      threshold: String(stock?.threshold ?? 0),
      // The API rejects the count when another person changed this stock in the meantime.
      version: stock?.version ?? null,
    })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = countError(draft.quantity) || countError(draft.threshold)
    setError(problem)
    if (problem) return
    const saved = await save('stock', 'PUT', {
      skuId: draft.skuId,
      quantity: Number(draft.quantity),
      threshold: Number(draft.threshold),
      expectedVersion: draft.version,
      reason: draft.reason,
    })
    if (saved) setDraft(emptyCount)
  }

  return (
    <div className="bm-pages">
      <Panel
        title="Physical stock count"
        subtitle="Record a verified count and the reason for the adjustment."
      >
        <form className="bm-operation-form" onSubmit={(event) => void submit(event)}>
          <label>
            Product or SKU
            <select
              required
              value={draft.skuId}
              onChange={(event) => selectProduct(event.target.value)}
            >
              <option value="">Choose a product</option>
              {activeProducts(data).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.sku}
                </option>
              ))}
            </select>
          </label>
          {product && (
            <p>
              {product.category} · {product.barcode || product.sku} ·{' '}
              {recorded ? recorded.quantity + ' units on hand' : 'No count recorded'}
            </p>
          )}
          <label>
            Counted quantity
            <input
              type="number"
              min="0"
              step="1"
              required
              value={draft.quantity}
              onChange={(event) => change({ quantity: event.target.value })}
            />
          </label>
          <label>
            Low-stock threshold
            <input
              type="number"
              min="0"
              step="1"
              required
              value={draft.threshold}
              onChange={(event) => change({ threshold: event.target.value })}
            />
          </label>
          <label>
            Reason
            <input
              required
              maxLength={countReasonLimit}
              value={draft.reason}
              onChange={(event) => change({ reason: event.target.value })}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="bp-primary">Save count</button>
        </form>
      </Panel>
    </div>
  )
}
