import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'
import type { WarehousePage, WarehouseProduct } from '../../types/warehouseTypes'

export function InventoryActions({
  onNavigate,
  setAdjustModalProduct,
}: {
  onNavigate: ((p: WarehousePage) => void) | undefined
  setAdjustModalProduct: Dispatch<SetStateAction<WarehouseProduct | null>>
}) {
  const { products } = useWarehouse()

  return (
    <section className="wm-ops-section">
      <h3>Warehouse Operations</h3>
      <div className="wm-ops-grid">
        <button type="button" className="wm-ops-card" onClick={() => onNavigate?.('requests')}>
          <div className="wm-ops-icon wm-ops-icon--teal">
            <WarehouseIcon name="request" size={18} />
          </div>
          <div className="wm-ops-copy">
            <strong>Request Stock</strong>
            <small>Request products from Purchasing Manager</small>
          </div>
          <span className="wm-td-muted">›</span>
        </button>

        <button
          type="button"
          className="wm-ops-card"
          onClick={() =>
            onNavigate ? onNavigate('adjustments') : setAdjustModalProduct(products[0])
          }
        >
          <div className="wm-ops-icon wm-ops-icon--teal">
            <WarehouseIcon name="adjustments" size={18} />
          </div>
          <div className="wm-ops-copy">
            <strong>Stock Adjustments</strong>
            <small>Review adjustment requests & counts</small>
          </div>
          <span className="wm-td-muted">›</span>
        </button>

        <button type="button" className="wm-ops-card" onClick={() => onNavigate?.('locations')}>
          <div className="wm-ops-icon wm-ops-icon--teal">
            <WarehouseIcon name="locations" size={18} />
          </div>
          <div className="wm-ops-copy">
            <strong>Storage Locations</strong>
            <small>View and manage product locations</small>
          </div>
          <span className="wm-td-muted">›</span>
        </button>

        <button type="button" className="wm-ops-card" onClick={() => onNavigate?.('history')}>
          <div className="wm-ops-icon wm-ops-icon--teal">
            <WarehouseIcon name="history" size={18} />
          </div>
          <div className="wm-ops-copy">
            <strong>Stock Movement History</strong>
            <small>Review inventory transactions</small>
          </div>
          <span className="wm-td-muted">›</span>
        </button>
      </div>
    </section>
  )
}
