import { useState, type FormEvent } from 'react'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseProduct } from '../../types/warehouseStaffTypes'
import { warehouseLimits } from '../../../warehouse/warehouseLimits'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import {
  newProductError,
  toScannedStockItem,
  type NewProductDraft,
  type ZoneOption,
} from './newProductRules'

type Props = {
  initialDraft: NewProductDraft
  zones: ZoneOption[]
  onClose: () => void
  onAdded: (product: WarehouseProduct) => void
}

export function NewProductForm({ initialDraft, zones, onClose, onAdded }: Props) {
  const { addScannedProduct, shelfLocations } = useWarehouseStaff()
  const [draft, setDraft] = useState(initialDraft)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const freeShelves = shelfLocations.filter(
    (shelf) => shelf.zoneCode === draft.zoneCode && shelf.status !== 'Unavailable / Maintenance',
  )

  const change = (values: Partial<NewProductDraft>) =>
    setDraft((current) => ({ ...current, ...values }))

  function changeZone(zoneCode: string) {
    const zone = zones.find((item) => item.code === zoneCode)
    change({ zoneCode, locationCode: '', category: draft.category || zone?.category || '' })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const problem = newProductError(draft)
    setError(problem)
    if (problem) return

    setSaving(true)
    try {
      const created = await addScannedProduct(toScannedStockItem(draft))
      if (created) onAdded(created)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to save scanned product.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <WarehouseStaffPanel
      title="Add scanned product to inventory"
      description="Register a newly scanned product directly into Warehouse Inventory and assign its storage zone."
      extra={
        <button type="button" className="ws-btn-secondary" onClick={onClose}>
          Close
        </button>
      }
    >
      <form className="ws-form-grid" onSubmit={(event) => void save(event)}>
        <label>
          SCANNED BARCODE *
          <input
            required
            maxLength={warehouseLimits.barcodeLength}
            value={draft.barcode}
            onChange={(e) => change({ barcode: e.target.value })}
            placeholder="Barcode digits"
          />
        </label>
        <label>
          SKU CODE *
          <input
            required
            maxLength={warehouseLimits.skuLength}
            value={draft.sku}
            onChange={(e) => change({ sku: e.target.value })}
            placeholder="e.g. SKU-456999"
          />
        </label>
        <label className="ws-col-full">
          PRODUCT NAME *
          <input
            required
            maxLength={warehouseLimits.productNameLength}
            value={draft.name}
            onChange={(e) => change({ name: e.target.value })}
            placeholder="Enter scanned product name"
          />
        </label>
        <label>
          STORAGE ZONE *
          <select value={draft.zoneCode} onChange={(e) => changeZone(e.target.value)}>
            {zones.map((zone) => (
              <option key={zone.code} value={zone.code}>
                {zone.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          SHELF LOCATION (OPTIONAL)
          <select
            value={draft.locationCode}
            onChange={(e) => change({ locationCode: e.target.value })}
          >
            <option value="">Receiving / Staging (Awaiting Putaway)</option>
            {freeShelves.map((shelf) => (
              <option key={shelf.id} value={shelf.locationCode}>
                {shelf.locationCode} · {shelf.bin} ({shelf.status})
              </option>
            ))}
          </select>
        </label>
        <label>
          CATEGORY
          <input
            maxLength={warehouseLimits.categoryLength}
            value={draft.category}
            onChange={(e) => change({ category: e.target.value })}
            placeholder="Product category"
          />
        </label>
        <label>
          SUPPLIER
          <input
            maxLength={warehouseLimits.supplierLength}
            value={draft.supplier}
            onChange={(e) => change({ supplier: e.target.value })}
            placeholder="Supplier name"
          />
        </label>
        <label>
          INITIAL STOCK QUANTITY *
          <input
            type="number"
            min="0"
            required
            value={draft.stockQty}
            onChange={(e) => change({ stockQty: e.target.value })}
          />
        </label>
        <label>
          UNIT PRICE (LKR)
          <input
            type="number"
            min="0"
            step="0.01"
            value={draft.unitPrice}
            onChange={(e) => change({ unitPrice: e.target.value })}
          />
        </label>
        <label>
          BATCH NUMBER
          <input
            maxLength={warehouseLimits.batchLength}
            value={draft.batchNumber}
            onChange={(e) => change({ batchNumber: e.target.value })}
            placeholder="Optional batch ref"
          />
        </label>
        <label>
          EXPIRY DATE
          <input
            type="date"
            value={draft.expiryDate}
            onChange={(e) => change({ expiryDate: e.target.value })}
          />
        </label>
        <label>
          REORDER LEVEL
          <input
            type="number"
            min="0"
            value={draft.reorderLevel}
            onChange={(e) => change({ reorderLevel: e.target.value })}
          />
        </label>
        {error && (
          <p role="alert" className="ws-col-full" style={{ color: 'var(--ws-red)', margin: 0 }}>
            {error}
          </p>
        )}
        <div
          className="ws-col-full"
          style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}
        >
          <button type="button" className="ws-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ws-btn-primary" disabled={saving}>
            {saving ? 'Adding Product…' : 'Add Product to Inventory'}
          </button>
        </div>
      </form>
    </WarehouseStaffPanel>
  )
}
