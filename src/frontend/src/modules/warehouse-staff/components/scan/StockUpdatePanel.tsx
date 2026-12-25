import { useState } from 'react'
import { demoDestinationBins } from '../../data/demo/bins'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseProduct } from '../../types/warehouseStaffTypes'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { isWholeNumber } from '../../data/stockLookup'

type Props = {
  product: WarehouseProduct
  onSaved: (quantity: number, destination: string) => void
}

export function StockUpdatePanel({ product, onSaved }: Props) {
  const { shelfLocations, updateStock, isRealMode } = useWarehouseStaff()
  const [quantity, setQuantity] = useState(String(product.stock))
  const [expiry, setExpiry] = useState(product.expiry)
  const [destination, setDestination] = useState(isRealMode ? '' : product.bin)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const demoBins = demoDestinationBins.some(({ bin }) => bin === product.bin)
    ? demoDestinationBins
    : [
        { bin: product.bin, label: `${product.zone} / ${product.rack} / ${product.bin}` },
        ...demoDestinationBins,
      ]
  const nothingToSave =
    isRealMode &&
    (product.status === 'Quarantined' ||
      !quantity.trim() ||
      (!destination && Number(quantity) === product.stock))

  async function save() {
    if (!isWholeNumber(quantity)) {
      setError('Enter a stock balance of zero or more whole units.')
      return
    }
    setError('')
    setSaving(true)
    // The version lets the API refuse the update when another person changed the stock first.
    const saved = await updateStock(
      product.sku,
      Number(quantity),
      destination || undefined,
      product.version,
    )
    setSaving(false)
    if (saved !== false) onSaved(Number(quantity), destination)
  }

  return (
    <WarehouseStaffPanel
      title={isRealMode ? 'Stock balance & putaway' : 'Receive & update warehouse stock'}
      description={
        isRealMode
          ? 'Enter the resulting balance. Record deliveries under Receive inbound goods.'
          : 'Confirm physical stock count after scanning the shipment.'
      }
    >
      <div className="ws-form-grid">
        <label>
          CURRENT COUNT
          <input value={`${product.stock} units`} readOnly />
        </label>
        <label>
          {isRealMode ? 'NEW STOCK BALANCE' : 'RECEIVED QUANTITY'}
          <input
            type="number"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </label>
        <label className="ws-col-full">
          EXPIRY DATE *
          <input
            type="date"
            value={expiry}
            readOnly={isRealMode}
            onChange={(e) => setExpiry(e.target.value)}
          />
        </label>
        <label className="ws-col-full">
          DESTINATION BIN
          <select value={destination} onChange={(e) => setDestination(e.target.value)}>
            {isRealMode && <option value="">Keep current location</option>}
            {isRealMode
              ? shelfLocations
                  .filter((s) => s.status !== 'Unavailable / Maintenance')
                  .map((s) => (
                    <option key={s.id} value={s.locationCode}>
                      {s.zoneName} / Rack {s.rack} / {s.bin} ({s.locationCode} · {s.status})
                    </option>
                  ))
              : demoBins.map(({ bin, label }) => (
                  <option key={bin} value={bin}>
                    {label}
                  </option>
                ))}
          </select>
        </label>
      </div>

      <div className="ws-info-box" style={{ marginTop: '16px' }}>
        <span>ℹ</span>
        <div>
          <strong>Expiry monitoring</strong>
          <p>Alert the warehouse manager when batch shelf life drops below 30 days.</p>
        </div>
      </div>

      {error && (
        <p role="alert" style={{ color: 'var(--ws-red)', margin: '12px 0 0' }}>
          {error}
        </p>
      )}

      <button
        type="button"
        className="ws-btn-primary ws-btn-wide"
        style={{ marginTop: '16px', minHeight: '44px' }}
        disabled={saving || nothingToSave}
        onClick={() => void save()}
      >
        {isRealMode ? 'Confirm stock update' : '✓ Confirm Stock Receipt'}
      </button>
    </WarehouseStaffPanel>
  )
}
