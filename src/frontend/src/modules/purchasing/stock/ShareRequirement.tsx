import { isWarehouseLowStock } from '../services/realStockPositionService'
import type { PurchasingStockPosition } from '../types/domain'
import type { LowStockSharing } from './useLowStockSharing'

/** Shows the requirement that is already shared for this product, or the form to share one. */
export function ShareRequirement({
  position,
  sharing,
}: {
  position: PurchasingStockPosition
  sharing: LowStockSharing
}) {
  const shared = sharing.activeFor(position.productId)
  if (shared)
    return (
      <div className="p-low-stock-share">
        <strong>Shared requirement · {shared.reference}</strong>
        <p>
          Visible to {shared.supplierName}: {shared.requiredQuantity} {position.unit}.
        </p>
        <button type="button" disabled={sharing.busy} onClick={() => void sharing.withdraw(shared)}>
          Withdraw requirement
        </button>
      </div>
    )
  if (!isWarehouseLowStock(position) || !position.productId) return null
  return (
    <div className="p-low-stock-share">
      <strong>Share with one Supplier</strong>
      <p>
        Only this SKU and the quantity you enter will be shared. Warehouse stock levels and other
        Suppliers remain private.
      </p>
      {sharing.eligibleSuppliers.length ? (
        <>
          <label>
            Supplier
            <select
              value={sharing.supplierId}
              onChange={(event) => sharing.setSupplierId(event.target.value)}
            >
              {sharing.eligibleSuppliers.map((supplier) => (
                <option key={supplier.supplierId} value={supplier.supplierId}>
                  {supplier.supplierName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Required quantity ({position.unit})
            <input
              aria-label="Buyer-confirmed required quantity"
              inputMode="numeric"
              type="number"
              min="1"
              step="1"
              value={sharing.requiredQuantity}
              onChange={(event) => sharing.setRequiredQuantity(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="p01-primary"
            disabled={sharing.busy}
            onClick={() => void sharing.share()}
          >
            Share requirement
          </button>
        </>
      ) : (
        <p>No eligible Supplier currently has an active offer for this exact SKU.</p>
      )}
    </div>
  )
}
