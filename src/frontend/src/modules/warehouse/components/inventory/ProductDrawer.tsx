import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'
import type { WarehouseProduct } from '../../types/warehouseTypes'

export function ProductDrawer({
  setSelectedProduct,
  selectedProduct,
  setAdjustModalProduct,
}: {
  setSelectedProduct: Dispatch<SetStateAction<WarehouseProduct | null>>
  selectedProduct: WarehouseProduct
  setAdjustModalProduct: Dispatch<SetStateAction<WarehouseProduct | null>>
}) {
  return (
    <div
      className="wm-drawer-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && setSelectedProduct(null)}
    >
      <aside className="wm-drawer" role="dialog" aria-label="Product Details">
        <div className="wm-drawer-head">
          <div>
            <h3>{selectedProduct.name}</h3>
            <small className="wm-td-muted">
              {selectedProduct.sku} · {selectedProduct.category}
            </small>
          </div>
          <button
            type="button"
            className="wm-modal-close"
            style={{ position: 'static' }}
            onClick={() => setSelectedProduct(null)}
            aria-label="Close details"
          >
            ×
          </button>
        </div>

        <div className="wm-drawer-body">
          <div className="wm-callout-box">
            <div className="wm-callout-row">
              <span>Stock Status</span>
              <span
                className={`wm-status-pill ${
                  selectedProduct.status === 'In Stock'
                    ? 'wm-status-pill--in-stock'
                    : selectedProduct.status === 'Low Stock'
                      ? 'wm-status-pill--low-stock'
                      : 'wm-status-pill--out-of-stock'
                }`}
              >
                {selectedProduct.status}
              </span>
            </div>
            <div className="wm-callout-row">
              <span>Available Stock</span>
              <strong>{selectedProduct.stock} units</strong>
            </div>
            <div className="wm-callout-row">
              <span>Reorder Threshold</span>
              <strong>{selectedProduct.reorder} units</strong>
            </div>
            <div className="wm-callout-row">
              <span>Storage Location</span>
              <strong>
                {selectedProduct.zone} · {selectedProduct.rack} · {selectedProduct.bin}
              </strong>
            </div>
            <div className="wm-callout-row">
              <span>Batch Number</span>
              <strong>{selectedProduct.batch}</strong>
            </div>
            <div className="wm-callout-row">
              <span>Expiry Date</span>
              <strong>{selectedProduct.expiry}</strong>
            </div>
            <div className="wm-callout-row">
              <span>Unit Valuation</span>
              <strong>{selectedProduct.unitPrice}</strong>
            </div>
          </div>

          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => {
              const prod = selectedProduct
              setSelectedProduct(null)
              setAdjustModalProduct(prod)
            }}
          >
            <WarehouseIcon name="adjustments" size={16} />
            <span>Log Stock Adjustment for SKU</span>
          </button>
        </div>
      </aside>
    </div>
  )
}
