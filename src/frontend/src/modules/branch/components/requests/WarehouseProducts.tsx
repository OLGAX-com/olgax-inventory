import { useState } from 'react'
import type { WarehouseProduct } from '../../real/branchApi'
import { warehouseRequestLineLimit } from '../../services/branchRules'
import {
  searchProducts,
  selectable,
  lineError,
  type SelectedLine,
} from '../../services/warehouseProducts'

type Props = {
  products: WarehouseProduct[]
  lines: SelectedLine[]
  update: (lines: SelectedLine[]) => void
  stocks: Map<string, number>
  loading: boolean
  failure: string
  reload: () => void
}

export function WarehouseProducts({
  products,
  lines,
  update,
  stocks,
  loading,
  failure,
  reload,
}: Props) {
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(12)
  const matches = searchProducts(products, query)
  const byId = new Map(products.map((p) => [p.stockItemId, p]))
  const selected = new Set(lines.map((l) => l.stockItemId))
  const masterIds = new Set(lines.map((l) => byId.get(l.stockItemId)?.skuId))

  return (
    <section className="brq-picker" aria-label="Select Warehouse Products" aria-busy={loading}>
      <div className="brq-summary">
        <h3>Select Warehouse Products</h3>
        <button className="bp-secondary" type="button" onClick={reload} disabled={loading}>
          {failure ? 'Retry' : 'Reload products'}
        </button>
      </div>
      {loading ? (
        <p role="status">Loading warehouse inventory…</p>
      ) : failure ? (
        <p role="alert">{failure}</p>
      ) : (
        <>
          {!products.some(selectable) && (
            <p role="status">
              No eligible central warehouse products are available for this branch.
            </p>
          )}
          {products.length > 0 && (
            <>
              <label>
                Search warehouse inventory
                <input
                  type="search"
                  value={query}
                  placeholder="Product name, SKU, product code or barcode"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault()
                  }}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setLimit(12)
                  }}
                />
              </label>
              <div className="brq-options">
                {!matches.length && (
                  <p role="status">No matching products. Try another name or code.</p>
                )}
                {matches.slice(0, limit).map((p) => {
                  const added =
                    selected.has(p.stockItemId) || Boolean(p.skuId && masterIds.has(p.skuId))
                  const active = selectable(p)
                  const branchQty = p.skuId && stocks.get(p.skuId)
                  return (
                    <div className="brq-option" key={p.stockItemId}>
                      <div>
                        <strong>{p.name}</strong>
                        <small>
                          {p.sku}
                          {p.productCode !== p.sku && ' / ' + p.productCode} · {p.category}
                          {branchQty != null && ' · Branch stock ' + branchQty}
                        </small>
                      </div>
                      <div>
                        <strong>
                          {p.stockQty} {p.unit}
                        </strong>
                        <small className={active ? 'brq-available' : ''}>
                          {active ? 'Available' : p.status === 'Active' ? 'Out of stock' : p.status}
                        </small>
                      </div>
                      <button
                        className="bp-secondary"
                        type="button"
                        aria-label={(added ? 'Added ' : 'Add ') + p.sku}
                        disabled={!active || added || lines.length >= warehouseRequestLineLimit}
                        onClick={() =>
                          update([
                            ...lines,
                            { stockItemId: p.stockItemId, sku: p.sku, name: p.name, quantity: 1 },
                          ])
                        }
                      >
                        {added ? 'Added' : '＋ Add'}
                      </button>
                    </div>
                  )
                })}
                {matches.length > limit && (
                  <button
                    type="button"
                    className="bp-secondary"
                    onClick={() => setLimit(limit + 12)}
                  >
                    Show more products
                  </button>
                )}
              </div>
            </>
          )}
          {lines.length >= warehouseRequestLineLimit && (
            <p role="status">Product limit reached for this request.</p>
          )}
          {lines.length > 0 && (
            <table className="brq-selected" aria-label="Selected products">
              <thead>
                <tr>
                  <th>Product / SKU</th>
                  <th>Available</th>
                  <th>Request qty</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  const product = byId.get(line.stockItemId)
                  const issue = lineError(line, product)
                  return (
                    <tr key={line.stockItemId}>
                      <td>
                        <strong>{line.name}</strong>
                        <small>{line.sku}</small>
                      </td>
                      <td>
                        <span className="brq-mobile">Available</span>
                        {product ? product.stockQty + ' ' + product.unit : '—'}
                      </td>
                      <td>
                        <span className="brq-mobile">Request qty</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          aria-label={'Quantity for ' + line.sku}
                          required
                          min={1}
                          step={1}
                          max={product?.stockQty}
                          aria-invalid={!!issue}
                          value={Number.isNaN(line.quantity) ? '' : line.quantity}
                          onChange={(e) =>
                            update(
                              lines.map((item) =>
                                item === line
                                  ? { ...item, quantity: e.target.valueAsNumber }
                                  : item,
                              ),
                            )
                          }
                        />
                        {issue && <small role="alert">{issue}</small>}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="bp-secondary"
                          aria-label={'Remove ' + line.sku}
                          onClick={() => update(lines.filter((item) => item !== line))}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  )
}
