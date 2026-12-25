import { outstandingQuantity } from './goodsReceiptRules'
import { useGoodsReceiptForm } from './useGoodsReceiptForm'
import { useWarehouse } from '../../data/warehouseStore'

export function GoodsReceiptModal({ form }: { form: ReturnType<typeof useGoodsReceiptForm> }) {
  const { products } = useWarehouse()

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && form.close()}
    >
      <div
        className="wm-modal-card wm-modal-card--sm"
        style={{ textAlign: 'left', alignItems: 'stretch' }}
      >
        <h2>Record Inbound Goods Receipt (GRN)</h2>
        <label className="wm-label">
          LINKED PO / REPLENISHMENT REF
          <input
            type="text"
            className="wm-input"
            value={form.draft.reference}
            list="warehouse-references"
            onChange={(e) => form.changeReference(e.target.value)}
          />
          <datalist id="warehouse-references">
            {form.openReplenishments.map((item) => (
              <option key={item.id} value={item.id} />
            ))}
          </datalist>
        </label>
        <label className="wm-label">
          SUPPLIER NAME
          <input
            type="text"
            className="wm-input"
            value={form.draft.supplierName}
            readOnly={Boolean(form.order)}
            onChange={(e) => form.change({ supplierName: e.target.value })}
          />
        </label>
        <label className="wm-label">
          PRODUCT SKU
          <select
            className="wm-select"
            value={form.draft.sku}
            onChange={(e) => form.changeSku(e.target.value)}
          >
            {form.openLines
              ? form.openLines.map((line) => (
                  <option key={line.productCode} value={line.productCode}>
                    {line.productName} · {outstandingQuantity(line)} outstanding
                  </option>
                ))
              : products.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.name} ({p.sku})
                  </option>
                ))}
          </select>
        </label>
        <label className="wm-label">
          RECEIVED QUANTITY
          <input
            type="number"
            min={1}
            className="wm-input"
            value={form.draft.quantity}
            max={form.quantityLimit}
            onChange={(e) => form.change({ quantity: e.target.value })}
          />
        </label>
        <div className="wm-modal-btn-row">
          <button type="button" className="wm-btn wm-btn--outline" onClick={form.close}>
            Cancel
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            disabled={!form.canSubmit}
            onClick={() => void form.submit()}
          >
            {form.submitting ? 'Recording…' : 'Confirm Goods Receipt'}
          </button>
        </div>
      </div>
    </div>
  )
}
