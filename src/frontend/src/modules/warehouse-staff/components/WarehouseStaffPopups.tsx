import { StaffModal } from './StaffModal'
import { demoZoneChoices } from '../data/demo/zones'
import { useState, type ReactNode } from 'react'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { WarehouseProduct } from '../types/warehouseStaffTypes'
import { identifyProduct } from '../data/stockLookup'

/** Finds a product by a typed SKU or barcode. */
export function ManualSkuModal({
  onClose,
  onIdentified,
}: {
  onClose: () => void
  onIdentified: (product: WarehouseProduct) => void
}) {
  const { products, isRealMode } = useWarehouseStaff()
  const [query, setQuery] = useState(isRealMode ? '' : 'SKU-R25')
  const matched = isRealMode
    ? identifyProduct(products, query)
    : products.find(
        (p) =>
          p.sku.toLowerCase() === query.trim().toLowerCase() ||
          p.barcode === query.trim() ||
          p.name.toLowerCase().includes(query.trim().toLowerCase()),
      ) || products[0]

  return (
    <StaffModal
      label="Enter SKU / Barcode"
      onClose={onClose}
      style={{ maxWidth: '530px', textAlign: 'left' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '8px' }}>
        <div
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '11px',
            background: 'var(--ws-tint)',
            color: 'var(--ws-primary)',
            display: 'grid',
            placeItems: 'center',
            fontSize: '24px',
          }}
        >
          ⌕
        </div>
        <div>
          <h2 style={{ margin: '0', fontSize: '20px' }}>Enter SKU / Barcode</h2>
          <p style={{ margin: '0', fontSize: '12px', color: 'var(--ws-muted)' }}>
            Identify received or stored warehouse stock.
          </p>
        </div>
      </div>

      <div className="ws-modal-divider" style={{ margin: '16px 0' }} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <label
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            fontSize: '11px',
            fontWeight: 600,
            color: 'var(--ws-muted)',
          }}
        >
          SKU / BARCODE *
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isRealMode ? 'Enter a SKU or barcode' : 'e.g. SKU-R25 or 4790123456796'}
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              border: '1px solid var(--ws-border)',
              background: 'var(--ws-surface)',
              color: 'var(--ws-fg)',
              fontSize: '13px',
            }}
          />
        </label>

        {isRealMode && query.trim() && !matched && (
          <p role="status">Enter a unique exact SKU or barcode.</p>
        )}
        {matched && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ws-muted)' }}>
                MATCHED PRODUCT
              </span>
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--ws-soft)',
                  border: '1px solid var(--ws-border)',
                  fontSize: '13px',
                  fontWeight: 600,
                }}
              >
                {matched.name}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ws-muted)' }}>
                CURRENT WAREHOUSE STOCK
              </span>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--ws-soft)',
                  border: '1px solid var(--ws-border)',
                }}
              >
                <strong style={{ fontSize: '14px' }}>{matched.stock}</strong>
                <span style={{ color: 'var(--ws-muted)', fontSize: '12px' }}>units</span>
              </div>
            </div>

            <div
              style={{
                background: 'var(--ws-tint)',
                borderRadius: '8px',
                padding: '10px 14px',
                color: 'var(--ws-primary)',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              ✓ &nbsp; {matched.sku} · {matched.name} · {matched.stock} units
            </div>
          </>
        )}

        <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
          <button type="button" className="ws-btn-secondary" style={{ flex: 1 }} onClick={onClose}>
            Cancel
          </button>
          <button
            disabled={!matched}
            type="button"
            className="ws-btn-primary"
            style={{ flex: 1.5 }}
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
    </StaffModal>
  )
}

const toneStyles = {
  green: { halo: '#ecfdf5', circle: '#059669', border: '#a7f3d0', symbol: '✓' },
  amber: { halo: '#fef3c7', circle: '#d97706', border: '#fde68a', symbol: '!' },
  blue: { halo: '#dbeafe', circle: '#2563eb', border: '#bfdbfe', symbol: '→' },
  red: { halo: '#fee2e2', circle: '#dc2626', border: '#fca5a5', symbol: '!' },
}

/** Confirms that an action was saved and lists what was recorded. */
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
  const { halo, circle, border, symbol } = toneStyles[tone]

  return (
    <StaffModal label={title} onClose={onClose}>
      <div className="ws-success-halo" style={{ background: halo }}>
        <div className="ws-success-circle" style={{ background: circle, borderColor: border }}>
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

      <button
        className="ws-btn-primary ws-btn-wide"
        type="button"
        onClick={onClose}
        style={{ minHeight: '46px', fontSize: '14px' }}
      >
        ← &nbsp; {backLabel}
      </button>

      {footNote && <div className="ws-modal-foot-note">{footNote}</div>}
    </StaffModal>
  )
}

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
  const zones = isRealMode
    ? [
        {
          id: 'All',
          name: 'All warehouse zones',
          desc: 'Display all storage locations',
          emoji: '',
          bins: '',
        },
        ...recorded.map((z) => ({
          id: z.code,
          name: z.name,
          desc: z.description,
          emoji: z.emoji,
          bins: z.totalShelves + ' shelves',
        })),
      ]
    : demoZoneChoices

  return (
    <StaffModal
      label="Select Warehouse Zone"
      onClose={onClose}
      style={{ maxWidth: '580px', textAlign: 'left' }}
    >
      <h2 style={{ fontSize: '20px', margin: '0 0 6px' }}>Select Warehouse Zone</h2>
      <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--ws-muted)' }}>
        Filter products and storage bins by warehouse sector.
      </p>

      <div className="ws-modal-divider" />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {zones.map((z) => {
          const isSelected = selectedZone === z.id
          return (
            <button
              key={z.id}
              type="button"
              onClick={() => {
                onSelectZone(z.id)
                onClose()
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                padding: '14px 16px',
                borderRadius: '10px',
                border: isSelected ? '2px solid var(--ws-primary)' : '1px solid var(--ws-border)',
                background: isSelected ? 'var(--ws-tint)' : 'var(--ws-soft)',
                color: 'var(--ws-fg)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: '24px' }}>{z.emoji}</span>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <strong style={{ fontSize: '13px' }}>{z.name}</strong>
                <span style={{ fontSize: '11px', color: 'var(--ws-muted)' }}>{z.desc}</span>
              </div>
              <span className="ws-pill ws-pill--blue" style={{ fontSize: '11px' }}>
                {z.bins}
              </span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        className="ws-btn-secondary ws-btn-wide"
        style={{ marginTop: '16px' }}
        onClick={onClose}
      >
        Close
      </button>
    </StaffModal>
  )
}
