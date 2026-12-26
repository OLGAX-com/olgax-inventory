import { useState, useEffect, type ReactNode } from 'react'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { WarehouseProduct } from '../data/warehouseStaffStore'
import { identifyProduct } from '../data/stockLookup'

// 1. Manual SKU / Barcode Identification Modal (Figma 1912:3763)
export function ManualSkuModal({
  onClose,
  onIdentified,
}: {
  onClose: () => void
  onIdentified: (product: WarehouseProduct) => void
}) {
  const { products, isRealMode } = useWarehouseStaff()
  const [query, setQuery] = useState(isRealMode ? '' : 'SKU-R25')
  const matched = isRealMode ? identifyProduct(products, query) :
    products.find(
      (p) =>
        p.sku.toLowerCase() === query.trim().toLowerCase() ||
        p.barcode === query.trim() ||
        p.name.toLowerCase().includes(query.trim().toLowerCase())
    ) || products[0]

  return (
    <div className="ws-modal-scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ws-modal-card ws-modal-card--md" role="dialog" aria-modal="true" aria-label="Enter SKU / Barcode">
        <button type="button" className="ws-modal-close-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="ws-popup-head-row">
          <div className="ws-popup-badge-icon">
            ⌕
          </div>
          <div>
            <h2 className="ws-popup-title-20">Enter SKU / Barcode</h2>
            <p className="ws-popup-subtitle">Identify received or stored warehouse stock.</p>
          </div>
        </div>

        <div className="ws-modal-divider ws-my-16" />

        <div className="ws-col-gap-14">
          <label className="ws-col-gap-4 ws-field-cap">
            SKU / BARCODE *
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isRealMode ? 'Enter a SKU or barcode' : 'e.g. SKU-R25 or 4790123456796'}
              className="ws-popup-input"
            />
          </label>

          {isRealMode && query.trim() && !matched && <p role="status">Enter a unique exact SKU or barcode.</p>}
          {matched && (
            <>
              <div className="ws-col-gap-4">
                <span className="ws-field-cap">MATCHED PRODUCT</span>
                <div className="ws-popup-kv-box ws-fs-13 ws-fw-600">
                  {matched.name}
                </div>
              </div>

              <div className="ws-col-gap-4">
                <span className="ws-field-cap">CURRENT WAREHOUSE STOCK</span>
                <div className="ws-popup-kv-box ws-popup-kv-box--flex">
                  <strong className="ws-fs-14">{matched.stock}</strong>
                  <span className="ws-muted-label ws-fs-12">units</span>
                </div>
              </div>

              <div className="ws-popup-highlight-box">
                ✓ &nbsp; {matched.sku} · {matched.name} · {matched.stock} units
              </div>
            </>
          )}

          <div className="ws-popup-actions-row">
            <button type="button" className="ws-btn-secondary ws-flex-1" onClick={onClose}>
              Cancel
            </button>
            <button
              disabled={!matched}
              type="button"
              className="ws-btn-primary ws-flex-1-5"
              onClick={() => {
                if (matched) {
                  onIdentified(matched)
                }
              }}
            >
              ✓ &nbsp; Identify Product
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// 2. Generic Action / Confirmation Modal (Figma 1912:3855, 1912:4055, etc.)
export function WarehouseConfirmModal({
  title,
  badgeText,
  description,
  summaryTitle,
  summaryBadge = 'Recorded',
  details,
  footNote,
  backLabel,
  onClose,
  tone = 'green',
}: {
  title: string
  badgeText: string
  description: string
  summaryTitle?: string
  summaryBadge?: string
  details?: ReactNode
  footNote?: string
  backLabel: string
  onClose: () => void
  tone?: 'green' | 'amber' | 'blue' | 'red'
}) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const haloBg =
    tone === 'red' ? '#fee2e2' : tone === 'amber' ? '#fef3c7' : tone === 'blue' ? '#dbeafe' : '#ecfdf5'
  const circleBg =
    tone === 'red' ? '#dc2626' : tone === 'amber' ? '#d97706' : tone === 'blue' ? '#2563eb' : '#059669'
  const circleBorder =
    tone === 'red' ? '#fca5a5' : tone === 'amber' ? '#fde68a' : tone === 'blue' ? '#bfdbfe' : '#a7f3d0'
  const symbol = tone === 'red' ? '!' : tone === 'amber' ? '!' : tone === 'blue' ? '→' : '✓'

  return (
    <div className="ws-modal-scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="ws-modal-card" role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="ws-modal-close-btn" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="ws-success-halo" style={{ background: haloBg }}>
          <div className="ws-success-circle" style={{ background: circleBg, borderColor: circleBorder }}>
            {symbol}
          </div>
        </div>

        <div className="ws-success-badge">{badgeText}</div>

        <h2>{title}</h2>
        <p>{description}</p>

        {details && (
          <div className="ws-modal-summary-box">
            <div className="ws-modal-summary-head">
              <small>{summaryTitle || 'ACTION SUMMARY'}</small>
              <span className="ws-pill ws-pill--amber">{summaryBadge}</span>
            </div>
            <div className="ws-modal-divider" />
            {details}
          </div>
        )}

        <button className="ws-btn-primary ws-btn-wide" type="button" onClick={onClose} style={{ minHeight: '46px', fontSize: '14px' }}>
          ← &nbsp; {backLabel}
        </button>

        {footNote && <div className="ws-modal-foot-note">{footNote}</div>}
      </section>
    </div>
  )
}

// 3. Zone Selection / Filter Popup (Figma 1913:3583 / 1913:3587)
export function ZoneFilterModal({
  selectedZone,
  onSelectZone,
  onClose,
}: {
  selectedZone: string
  onSelectZone: (zone: string) => void
  onClose: () => void
}) {
  const { zones: recorded, isRealMode } = useWarehouseStaff()
  const zones = isRealMode ? [
    { id: 'All', name: 'All warehouse zones', desc: 'Display all storage locations', emoji: '', bins: '' },
    ...recorded.map(z => ({ id: z.code, name: z.name, desc: z.description, emoji: z.emoji, bins: z.totalShelves + ' shelves' })),
  ] : [
    { id: 'All', name: 'All Warehouse Zones', desc: 'Display all storage locations and bins across 10 departments', emoji: '🏢', bins: '60 Bins' },
    { id: 'Zone A', name: 'Zone A · Fruits & Vegetables', desc: 'Fresh Produce (Aisle 01–02)', emoji: '🍎', bins: '6 Bins' },
    { id: 'Zone B', name: 'Zone B · Meat & Seafood', desc: 'Cold Storage (Aisle 03–04)', emoji: '🥩', bins: '6 Bins' },
    { id: 'Zone C', name: 'Zone C · Grocery & Dry Products', desc: 'Dry Storage (Aisle 05–07)', emoji: '🌾', bins: '8 Bins' },
    { id: 'Zone D', name: 'Zone D · Dairy & Chilled Products', desc: 'Chilled Storage (Aisle 08–09)', emoji: '🥛', bins: '6 Bins' },
    { id: 'Zone E', name: 'Zone E · Frozen Products', desc: 'Freezer (-18°C) (Aisle 10)', emoji: '🧊', bins: '6 Bins' },
    { id: 'Zone F', name: 'Zone F · Bakery & Prepared Food', desc: 'Bakery Storage (Aisle 11)', emoji: '🥖', bins: '6 Bins' },
    { id: 'Zone G', name: 'Zone G · Beverages', desc: 'Dry / Chilled Beverages (Aisle 12–13)', emoji: '🧃', bins: '6 Bins' },
    { id: 'Zone H', name: 'Zone H · Personal Care & Health', desc: 'General Storage (Aisle 14)', emoji: '🧴', bins: '6 Bins' },
    { id: 'Zone I', name: 'Zone I · Household Products', desc: 'General Storage (Aisle 15)', emoji: '🧼', bins: '6 Bins' },
    { id: 'Zone J', name: 'Zone J · Other Products', desc: 'General Storage (Aisle 16)', emoji: '📦', bins: '4 Bins' },
  ]

  return (
    <div className="ws-modal-scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ws-modal-card ws-modal-card--wide" role="dialog" aria-modal="true" aria-label="Select Warehouse Zone">
        <button type="button" className="ws-modal-close-btn" onClick={onClose} aria-label="Close">
          ×
        </button>

        <h2 className="ws-popup-title-20 ws-mb-6">Select Warehouse Zone</h2>
        <p className="ws-popup-subtitle--mb">
          Filter products and storage bins by warehouse sector.
        </p>

        <div className="ws-modal-divider" />

        <div className="ws-col-gap-10">
          {zones.map((z) => {
            const isSelected = selectedZone === z.id
            return (
              <button
                key={z.id}
                type="button"
                className={isSelected ? 'ws-zone-option ws-zone-option--selected' : 'ws-zone-option'}
                onClick={() => {
                  onSelectZone(z.id)
                  onClose()
                }}
              >
                <span className="ws-fs-24">{z.emoji}</span>
                <div className="ws-col-gap-3">
                  <strong className="ws-fs-13">{z.name}</strong>
                  <span className="ws-sku-sub">{z.desc}</span>
                </div>
                <span className="ws-pill ws-pill--blue ws-fs-11">
                  {z.bins}
                </span>
              </button>
            )
          })}
        </div>

        <button type="button" className="ws-btn-secondary ws-btn-wide ws-mt-16" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
