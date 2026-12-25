import { useWarehouse } from '../../data/warehouseStore'
import { warehouseLimits } from '../../warehouseLimits'
import { useSupplyRequestForm } from './useSupplyRequestForm'

export function SupplyRequestForm({ supply }: { supply: ReturnType<typeof useSupplyRequestForm> }) {
  const { products, isRealMode } = useWarehouse()

  return (
    <form onSubmit={supply.submit} className="wm-inline-review-card">
      <div className="wm-form-grid-3">
        <div className="wm-field">
          <label>Product / SKU</label>
          <select
            className="wm-select"
            value={supply.sku}
            onChange={(e) => supply.setSku(e.target.value)}
          >
            {products.map((p) => (
              <option key={p.sku} value={p.sku}>
                {p.name} · {p.sku}
              </option>
            ))}
          </select>
        </div>
        <div className="wm-field">
          <label>{isRealMode ? 'Current stock' : 'Existing Regular Quantity'}</label>
          <input
            className="wm-input wm-input--disabled"
            value={
              isRealMode
                ? String(products.find((p) => p.sku === supply.sku)?.stock ?? '—')
                : '200 units'
            }
            readOnly
          />
        </div>
        <div className="wm-field">
          <label>Proposed Regular Quantity</label>
          <input
            type="number"
            className="wm-input"
            required={isRealMode}
            min={isRealMode ? 1 : undefined}
            value={supply.quantity}
            onChange={(e) => supply.setQuantity(e.target.value)}
          />
        </div>
        <div className="wm-field">
          <label>Delivery Frequency</label>
          <select
            className="wm-select"
            value={supply.frequency}
            onChange={(e) => supply.setFrequency(e.target.value)}
          >
            <option value="Weekly">Weekly</option>
            <option value="Bi-weekly">Bi-weekly</option>
            <option value="Monthly">Monthly</option>
          </select>
        </div>
        <div className="wm-field">
          <label>Effective Delivery Date</label>
          <input
            className="wm-input"
            type={isRealMode ? 'date' : 'text'}
            value={supply.effectiveDate}
            onChange={(e) => supply.setEffectiveDate(e.target.value)}
          />
        </div>
        <div className="wm-field">
          <label>Reason</label>
          <input
            className="wm-input"
            required={isRealMode}
            maxLength={warehouseLimits.reasonLength}
            value={supply.reason}
            onChange={(e) => supply.setReason(e.target.value)}
          />
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <span className="wm-td-muted">
          Changes affect future replenishment schedules only; current warehouse stock is unchanged.
        </span>
        <button
          type="submit"
          className="wm-btn wm-btn--primary wm-btn--sm"
          disabled={
            supply.saving ||
            (isRealMode && (!products.some((p) => p.sku === supply.sku) || !supply.reason.trim()))
          }
        >
          Send Supply Request
        </button>
      </div>
    </form>
  )
}
