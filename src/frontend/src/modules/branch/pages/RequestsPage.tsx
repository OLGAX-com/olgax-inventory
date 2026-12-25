import { useState, type Dispatch, type SetStateAction } from 'react'
import { inventoryProducts, type StockLine, type StockRequest } from '../data/portalData'
import { useBranchDemo } from '../data/branchDemoStore'
import { PageFrame, Panel, RequestTable } from './Shared'
import { showBranchPopup } from '../components/branchPopupEvents'
const initial: StockLine[] = [
  { sku: 'SKU-001', name: 'Milk', quantity: 24 },
  { sku: 'SKU-003', name: 'Sugar', quantity: 30 },
]
export function RequestsPage() {
  const { requests, setRequests } = useBranchDemo()
  const [lines, setLines] = useState<StockLine[]>(initial),
    [feedback, setFeedback] = useState('')
  const send = () => {
    if (
      lines.length === 0 ||
      lines.some((x) => !x.sku || !x.name || !Number.isInteger(x.quantity) || x.quantity < 1)
    ) {
      setFeedback('Please choose a valid item and a positive whole-number quantity for every row.')
      return
    }
    const request: StockRequest = {
      id: `REQ-${String(Math.max(218, ...requests.map((r) => Number(r.id.split('-')[1]) || 0)) + 1).padStart(4, '0')}`,
      destination: 'Warehouse',
      date: new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }),
      items: lines.map((x) => ({ ...x })),
      status: 'Pending',
      actor: 'Sandeepa Dilmina',
    }
    setRequests((current) => [request, ...current])
    setFeedback('')
    showBranchPopup({ kind: 'request', id: request.id, items: request.items })
    setLines([{ sku: '', name: '', quantity: 1 }])
  }
  return (
    <PageFrame
      title="Requests"
      subtitle="Request stock from the warehouse and track your branch's requests."
      tag={`${String(requests.filter((r) => r.status === 'Pending').length).padStart(2, '0')} Pending requests · Sample data`}
    >
      <Panel
        title="New stock request"
        subtitle="Enter the items your branch needs. All quantities are in units."
        action={<span className="bp-pill">▣ To: Warehouse</span>}
      >
        <RequestLines lines={lines} setLines={setLines} products={inventoryProducts} />
        <div className="bp-request-submit">
          <p>
            <strong>Requested by Sandeepa Dilmina · Moratuwa Branch</strong>
            <br />
            <small>The warehouse will review your request before arranging stock.</small>
          </p>
          <button className="bp-primary" type="button" onClick={send}>
            ↗ Send request
          </button>
        </div>
        {feedback && (
          <p className="bp-feedback" role="status">
            {feedback}
          </p>
        )}
      </Panel>
      <Panel title="Sent requests" subtitle="Illustrative request history for Moratuwa Branch">
        <RequestTable requests={requests} />
      </Panel>
    </PageFrame>
  )
}

export function RequestLines({
  lines,
  setLines,
  products,
}: {
  lines: StockLine[]
  setLines: Dispatch<SetStateAction<StockLine[]>>
  products: { sku: string; name: string }[]
}) {
  const modify = (i: number, field: 'sku' | 'quantity', value: string) =>
    setLines((all) =>
      all.map((x, j) =>
        j !== i
          ? x
          : field === 'sku'
            ? { ...x, sku: value, name: products.find((p) => p.sku === value)?.name ?? '' }
            : { ...x, quantity: Number(value) },
      ),
    )
  return (
    <div className="bp-request-editor">
      <div className="bp-editor-labels">
        <span>Item ID *</span>
        <span>Item name *</span>
        <span>Requested quantity *</span>
        <span />
      </div>
      {lines.map((x, i) => (
        <div className="bp-editor-row" key={i}>
          <select
            aria-label={`Item SKU row ${i + 1}`}
            value={x.sku}
            onChange={(e) => modify(i, 'sku', e.target.value)}
          >
            <option value="">Select SKU</option>
            {products.map((p) => (
              <option key={p.sku} value={p.sku}>
                {p.sku}
              </option>
            ))}
          </select>
          <input
            aria-label={`Item name row ${i + 1}`}
            value={x.name}
            readOnly
            placeholder="Select item"
          />
          <input
            aria-label={`Requested units row ${i + 1}`}
            type="number"
            min="1"
            step="1"
            value={x.quantity}
            onChange={(e) => modify(i, 'quantity', e.target.value)}
          />
          <button
            type="button"
            className="bp-trash"
            aria-label={`Remove item row ${i + 1}`}
            onClick={() => setLines((old) => old.filter((_, j) => j !== i))}
          >
            ♜
          </button>
        </div>
      ))}
      <div className="bp-editor-actions">
        <button
          type="button"
          className="bp-secondary"
          onClick={() => setLines((old) => [...old, { sku: '', name: '', quantity: 1 }])}
        >
          ＋ Add another item
        </button>
        <span>
          {lines.length} items ·{' '}
          {lines.reduce((a, x) => a + (Number.isFinite(x.quantity) ? x.quantity : 0), 0)} units
          requested
        </span>
      </div>
    </div>
  )
}
