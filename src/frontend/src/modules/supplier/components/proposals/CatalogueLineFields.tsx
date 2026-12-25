import type { Portal, ProposalLineDraft } from '../../types/portal'
import { TextField } from '../ui/SupplierUI'
import { findProduct } from './productLookup'
import type { ProposalForm } from './useProposalForm'

export function CatalogueLineFields({ portal, form }: { portal: Portal; form: ProposalForm }) {
  const { newLine, lines } = form.draft
  const quantityFields: [keyof ProposalLineDraft, string, number, number][] = [
    ['proposedOrderQuantity', 'PROPOSED ORDER QUANTITY *', 1, 1],
    ['unitPrice', 'PROPOSED UNIT PRICE (LKR) *', 0.01, 0.01],
    ['minimumOrderQuantity', 'MINIMUM ORDER QUANTITY *', 1, 1],
    ['availableQuantity', 'AVAILABLE STOCK (OPTIONAL)', 0, 0.001],
  ]
  return (
    <>
      <p>
        Each line references an active catalogue SKU. Proposed order quantity, minimum order
        quantity and available stock are separate values.
      </p>
      {portal.offersError && <p role="alert">{portal.offersError}</p>}
      <div className="srm-field-grid">
        <label className="srm-field">
          <span>PRODUCT SKU *</span>
          <select
            value={newLine.productSkuId}
            onChange={(event) => form.changeNewLine({ productSkuId: event.target.value })}
          >
            <option value="">Select an active product SKU</option>
            {portal.offerProducts.map((item) => (
              <option key={item.productSkuId} value={item.productSkuId}>
                {item.sku} · {item.productName} ({item.unitName})
              </option>
            ))}
          </select>
        </label>
        {quantityFields.map(([key, label, min, step]) => (
          // These boxes are only required for "Add catalogue line", not for submitting the form.
          <TextField
            key={key}
            label={label}
            required={false}
            type="number"
            min={min}
            step={step}
            value={newLine[key]}
            onChange={(value) => form.changeNewLine({ [key]: value })}
          />
        ))}
      </div>
      <button type="button" className="srm-btn-soft" onClick={form.addLine}>
        Add catalogue line
      </button>
      {!!lines.length && (
        <div className="srm-proposal-lines">
          <h3>PROPOSED LINES</h3>
          {lines.map((line) => {
            const product = findProduct(portal, line.productSkuId)
            const sku = product?.sku ?? 'SKU'
            return (
              <div className="srm-proposal-line" key={line.productSkuId}>
                <span>
                  <strong>
                    {sku} · {product?.name ?? 'Catalogue product'}
                  </strong>
                  <small>
                    Proposed order quantity: {line.proposedOrderQuantity} · Minimum order quantity:{' '}
                    {line.minimumOrderQuantity} · Available stock:{' '}
                    {line.availableQuantity || 'Not supplied'} · LKR {line.unitPrice}
                  </small>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${sku} line`}
                  onClick={() => form.removeLine(line.productSkuId)}
                >
                  Remove
                </button>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
