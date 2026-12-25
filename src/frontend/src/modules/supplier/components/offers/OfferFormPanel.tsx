import type { Portal } from '../../types/portal'
import { Panel, TextField } from '../ui/SupplierUI'
import type { useOfferForm } from './useOfferForm'

export function OfferFormPanel({
  portal,
  offerForm,
}: {
  portal: Portal
  offerForm: ReturnType<typeof useOfferForm>
}) {
  const { form, editing, error, saving, change, open, save } = offerForm
  return (
    <Panel
      title={editing ? 'Edit product offer' : 'Publish a product offer'}
      subtitle="Only active Admin product SKUs are selectable. Supplier offers use LKR."
    >
      <form onSubmit={save}>
        <div className="srm-field-grid">
          <label className="srm-field">
            <span>PRODUCT SKU *</span>
            <select
              required
              value={form.productSkuId}
              disabled={Boolean(editing)}
              onChange={(event) => change({ productSkuId: event.target.value })}
            >
              <option value="">Select an active product SKU</option>
              {portal.offerProducts.map((product) => (
                <option key={product.productSkuId} value={product.productSkuId}>
                  {product.sku} · {product.productName} ({product.unitName})
                </option>
              ))}
            </select>
          </label>
          <TextField
            label="UNIT PRICE (LKR) *"
            type="number"
            min="0.01"
            step="0.01"
            value={form.unitPrice}
            onChange={(unitPrice) => change({ unitPrice })}
          />
          <TextField
            label="AVAILABLE QUANTITY"
            type="number"
            min="0"
            step="0.001"
            placeholder="Leave blank if unknown"
            value={form.availableQuantity}
            onChange={(availableQuantity) => change({ availableQuantity })}
          />
          <TextField
            label="OFFER EXPIRY (YOUR LOCAL TIME)"
            type="datetime-local"
            value={form.validUntil}
            onChange={(validUntil) => change({ validUntil })}
          />
        </div>
        <p className="srm-field-hint">
          Availability is not warehouse stock. Existing purchase-order prices remain unchanged when
          this offer is updated.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="srm-form-actions">
          <button
            className="srm-btn-primary"
            type="submit"
            disabled={saving || portal.offersLoading}
          >
            {saving ? 'Saving…' : editing ? 'Save offer' : 'Publish offer'}
          </button>
          {editing && (
            <button className="srm-btn-soft" type="button" disabled={saving} onClick={() => open()}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </Panel>
  )
}
