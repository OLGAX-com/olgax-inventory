import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'
import type { WarehouseProduct } from '../../types/warehouseTypes'

export function InventoryTable({
  pagedProducts,
  setSelectedProduct,
}: {
  pagedProducts: WarehouseProduct[]
  setSelectedProduct: Dispatch<SetStateAction<WarehouseProduct | null>>
}) {
  const { isRealMode } = useWarehouse()

  return (
    <div className="wm-table-wrap">
      <table className="wm-table">
        <thead>
          <tr>
            <th>Product / Category</th>
            <th>SKU</th>
            <th>Storage Location</th>
            <th>Available Stock</th>
            <th>Reorder Level</th>
            <th>Stock Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isRealMode && pagedProducts.length === 0 && (
            <tr>
              <td className="wm-empty-cell" colSpan={7}>
                No inventory items match this view.
              </td>
            </tr>
          )}
          {pagedProducts.map((p) => (
            <tr key={p.sku}>
              <td>
                <strong>{p.name}</strong>
                <small className="wm-d-block wm-td-muted">{p.category}</small>
              </td>
              <td className="wm-td-muted">{p.sku}</td>
              <td>
                <span className="wm-td-muted" style={{ fontSize: '12px' }}>
                  {p.zone.split('·')[0].trim()} / {p.rack}
                </span>
              </td>
              <td>
                <strong
                  className={
                    p.stock === 0 ? 'wm-text-red' : p.stock <= p.reorder ? 'wm-text-amber' : ''
                  }
                >
                  {p.stock} units
                </strong>
              </td>
              <td className="wm-td-muted">{p.reorder} units</td>
              <td>
                <span
                  className={`wm-status-pill ${
                    p.status === 'In Stock'
                      ? 'wm-status-pill--in-stock'
                      : p.status === 'Low Stock'
                        ? 'wm-status-pill--low-stock'
                        : 'wm-status-pill--out-of-stock'
                  }`}
                >
                  <span className="wm-status-dot" />
                  {p.status}
                </span>
              </td>
              <td>
                <button
                  type="button"
                  className="wm-eye-btn"
                  onClick={() => setSelectedProduct(p)}
                  aria-label={`Inspect ${p.name}`}
                  title="View Product Details"
                >
                  <WarehouseIcon name="eye" size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
