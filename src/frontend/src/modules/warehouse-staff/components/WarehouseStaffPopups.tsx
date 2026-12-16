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
      <div className="ws-modal-card" style={{ maxWidth: '530px', textAlign: 'left' }} role="dialog" aria-modal="true" aria-label="Enter SKU / Barcode">
        <button type="button" className="ws-modal-close-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '8px' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: '11px', background: 'var(--ws-tint)', color: 'var(--ws-primary)', display: 'grid', placeItems: 'center', fontSize: '24px' }}>
            ⌕
          </div>
          <div>
            <h2 style={{ margin: '0', fontSize: '20px' }}>Enter SKU / Barcode</h2>
            <p style={{ margin: '0', fontSize: '12px', color: 'var(--ws-muted)' }}>Identify received or stored warehouse stock.</p>
          </div>
        </div>

        <div className="ws-notif-divider" style={{ margin: '16px 0' }} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px', fontWeight: 600, color: 'var(--ws-muted)' }}>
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

          {isRealMode && query.trim() && !matched && <p role="status">Enter a unique exact SKU or barcode.</p>}
          {matched && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ws-muted)' }}>MATCHED PRODUCT</span>
                <div style={{ padding: '10px 14px', borderRadius: '8px', background: 'var(--ws-soft)', border: '1px solid var(--ws-border)', fontSize: '13px', fontWeight: 600 }}>
                  {matched.name}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ws-muted)' }}>CURRENT WAREHOUSE STOCK</span>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '8px', background: 'var(--ws-soft)', border: '1px solid var(--ws-border)' }}>
                  <strong style={{ fontSize: '14px' }}>{matched.stock}</strong>
                  <span style={{ color: 'var(--ws-muted)', fontSize: '12px' }}>units</span>
                </div>
              </div>

              <div style={{ background: 'var(--ws-tint)', borderRadius: '8px', padding: '10px 14px', color: 'var(--ws-primary)', fontSize: '12px', fontWeight: 600 }}>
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
    { id: 'Zone D', name: 'Zone D · Dairy & Chilled', desc: 'Chilled Storage (Aisle 08–09)', emoji: '🥛', bins: '6 Bins' },
    { id: 'Zone E', name: 'Zone E · Frozen Products', desc: 'Freezer Storage (-18°C) (Aisle 10)', emoji: '❄️', bins: '6 Bins' },
    { id: 'Zone F', name: 'Zone F · Bakery', desc: 'Bakery Storage & Prepared Food (Aisle 11)', emoji: '🥖', bins: '6 Bins' },
    { id: 'Zone G', name: 'Zone G · Beverages', desc: 'Dry / Chilled Beverages (Aisle 12–13)', emoji: '🧃', bins: '6 Bins' },
    { id: 'Zone H', name: 'Zone H · Personal Care & Health', desc: 'General Storage (Aisle 14)', emoji: '🧴', bins: '6 Bins' },
    { id: 'Zone I', name: 'Zone I · Household', desc: 'General Storage (Aisle 15)', emoji: '🧼', bins: '6 Bins' },
    { id: 'Zone J', name: 'Zone J · Other Products', desc: 'General Storage (Aisle 16)', emoji: '📦', bins: '4 Bins' },
  ]

  return (
    <div className="ws-modal-scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ws-modal-card" style={{ maxWidth: '580px', textAlign: 'left' }} role="dialog" aria-modal="true" aria-label="Select Warehouse Zone">
        <button type="button" className="ws-modal-close-btn" onClick={onClose} aria-label="Close">
          ×
        </button>

        <h2 style={{ fontSize: '20px', margin: '0 0 6px' }}>Select Warehouse Zone</h2>
        <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--ws-muted)' }}>
          Filter products and storage bins by warehouse sector.
        </p>

        <div className="ws-notif-divider" />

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

        <button type="button" className="ws-btn-secondary ws-btn-wide" style={{ marginTop: '16px' }} onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}

// 4. Start New Private Chat Modal (Figma 647:2569 / 662:2710)
export function NewChatModal({
  onClose,
  onStartChat,
}: {
  onClose: () => void
  onStartChat: (name: string, username: string, role: string) => void
}) {
  const directory = [
    { name: 'Sahiru Sheyan', username: '@sahiru.sheyan', role: 'Warehouse Manager · Colombo' },
    { name: 'Himath Kaveesha', username: '@himath.kaveesha', role: 'System Admin' },
    { name: 'Amaya Perera', username: '@amaya.perera', role: 'Assistant Manager · Operations' },
    { name: 'Araliya Agro Supplier', username: '@supplier.araliya', role: 'Supplier · Ceylon Beverages' },
    { name: 'Nethmi Fernando', username: '@nethmi.fernando', role: 'Admin' },
    { name: 'Sandeepa Dilmina', username: '@sandeepa.dilmina', role: 'Branch Manager · Moratuwa' },
  ]

  const [search, setSearch] = useState('')
  const filtered = directory.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.username.toLowerCase().includes(search.toLowerCase()) ||
      u.role.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="ws-modal-scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ws-modal-card" style={{ maxWidth: '520px', textAlign: 'left' }} role="dialog" aria-modal="true" aria-label="Start Private Chat">
        <button type="button" className="ws-modal-close-btn" onClick={onClose} aria-label="Close">
          ×
        </button>

        <h2 style={{ fontSize: '22px', margin: '0 0 6px' }}>Start a Private Chat</h2>
        <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--ws-muted)' }}>
          Enter a registered AUREVIX username to start a 1-to-1 conversation.
        </p>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px', fontWeight: 600, color: 'var(--ws-muted)', marginBottom: '14px' }}>
          USERNAME SEARCH
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="@sahiru.sheyan or manager name"
            style={{
              padding: '11px 14px',
              borderRadius: '8px',
              border: '1px solid var(--ws-border)',
              background: 'var(--ws-surface)',
              color: 'var(--ws-fg)',
              fontSize: '13px',
            }}
          />
        </label>

        <div className="ws-info-box" style={{ marginBottom: '14px' }}>
          <span>◈</span>
          <div>
            <strong>1-to-1 Direct Messaging</strong>
            <p>Only users you are authorized to collaborate with will appear in active conversations.</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto' }}>
          {filtered.map((user) => {
            const initials = user.name
              .split(' ')
              .map((w) => w[0])
              .slice(0, 2)
              .join('')
            return (
              <button
                key={user.username}
                type="button"
                onClick={() => {
                  onStartChat(user.name, user.username, user.role)
                  onClose()
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid var(--ws-border)',
                  background: 'var(--ws-soft)',
                  color: 'var(--ws-fg)',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <span className="ws-contact-avatar-pill">{initials}</span>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <strong style={{ fontSize: '13px' }}>{user.name}</strong>
                  <span style={{ fontSize: '11px', color: 'var(--ws-muted)' }}>
                    {user.username} · {user.role}
                  </span>
                </div>
                <span style={{ color: 'var(--ws-primary)', fontWeight: 600, fontSize: '12px' }}>Start →</span>
              </button>
            )
          })}
        </div>

        <button type="button" className="ws-btn-secondary ws-btn-wide" style={{ marginTop: '16px' }} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  )
}

// 5. Support Information Modal (Figma 1912:4631 / 1912:4654)
export function SupportInfoModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="ws-modal-scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ws-modal-card" style={{ maxWidth: '480px', textAlign: 'left' }} role="dialog" aria-modal="true" aria-label="Support Information">
        <button type="button" className="ws-modal-close-btn" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: '50%', background: 'var(--ws-tint)', color: 'var(--ws-primary)', display: 'grid', placeItems: 'center', fontSize: '22px' }}>
            ?
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px' }}>Warehouse Support</h2>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--ws-muted)' }}>AUREVIX Operations & Technical Helpdesk</p>
          </div>
        </div>

        <div className="ws-notif-divider" />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '12px' }}>
          <div className="ws-kv-row">
            <small>WAREHOUSE HELPLINE</small>
            <strong>+94 11 234 5670 (Ext. 402)</strong>
          </div>
          <div className="ws-kv-row">
            <small>EMAIL SUPPORT</small>
            <strong>support@aurevix.com</strong>
          </div>
          <div className="ws-kv-row">
            <small>OPERATING HOURS</small>
            <strong>24/7 Warehouse Shift Coverage</strong>
          </div>
          <div className="ws-kv-row">
            <small>CENTRAL WAREHOUSE ID</small>
            <strong>WH_001 · Baseline Logistics Hub</strong>
          </div>
        </div>

        <div className="ws-info-box" style={{ marginTop: '16px' }}>
          <span>ℹ</span>
          <div>
            <strong>Standard Operating Procedures</strong>
            <p>For urgent chemical spills, dairy spoilage or freezer failures, immediately inform the Warehouse Manager via private chat or telephone.</p>
          </div>
        </div>

        <button type="button" className="ws-btn-primary ws-btn-wide" style={{ marginTop: '18px' }} onClick={onClose}>
          Close Helpdesk
        </button>
      </div>
    </div>
  )
}
