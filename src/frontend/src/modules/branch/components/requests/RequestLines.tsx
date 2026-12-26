import type { Dispatch, SetStateAction } from 'react'
import { emptyRequestLine } from '../../services/branchRules'
import type { StockLine } from '../../types/branchTypes'

/** The editable product rows of a warehouse stock request. */
export function RequestLines({
  lines,
  setLines,
  products,
}: {
  lines: StockLine[]
  setLines: Dispatch<SetStateAction<StockLine[]>>
  products: { sku: string; name: string }[]
}) {
  const change = (index: number, values: Partial<StockLine>) =>
    setLines((all) => all.map((line, i) => (i === index ? { ...line, ...values } : line)))
  const units = lines.reduce((sum, line) => sum + (line.quantity || 0), 0)
  return (
    <div className="bp-request-editor">
      <div className="bp-editor-labels">
        <span>Item ID *</span>
        <span>Item name *</span>
        <span>Requested quantity *</span>
        <span />
      </div>
      {lines.map((line, index) => (
        <div className="bp-editor-row" key={index}>
          <select
            aria-label={`Item SKU row ${index + 1}`}
            value={line.sku}
            onChange={(event) => {
              const product = products.find((item) => item.sku === event.target.value)
              change(index, { sku: event.target.value, name: product?.name ?? '' })
            }}
          >
            <option value="">Select SKU</option>
            {products.map((product) => (
              <option key={product.sku} value={product.sku}>
                {product.sku} / {product.name}
              </option>
            ))}
          </select>
          <input
            aria-label={`Item name row ${index + 1}`}
            value={line.name}
            readOnly
            placeholder="Select item"
          />
          <input
            aria-label={`Requested units row ${index + 1}`}
            type="number"
            min="1"
            step="1"
            value={line.quantity}
            onChange={(event) => change(index, { quantity: Number(event.target.value) })}
          />
          <button
            type="button"
            className="bp-trash"
            aria-label={`Remove item row ${index + 1}`}
            onClick={() => setLines((all) => all.filter((_, i) => i !== index))}
          >
            ♜
          </button>
        </div>
      ))}
      <div className="bp-editor-actions">
        <button
          type="button"
          className="bp-secondary"
          onClick={() => setLines((all) => [...all, emptyRequestLine])}
        >
          ＋ Add another item
        </button>
        <span>
          {lines.length} items · {units} units requested
        </span>
      </div>
    </div>
  )
}
