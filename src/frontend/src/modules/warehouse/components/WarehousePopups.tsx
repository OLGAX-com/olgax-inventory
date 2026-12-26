import { useState } from 'react'
import {
  useWarehouse,
  type WarehouseProduct,
  type WarehouseException,
  type StorageZone,
} from '../data/warehouseStore'

// 1. All 10 Storage Zones Popup (Figma 1917:3575 / 1917:3638)
export function AllZonesModal({
  onClose,
  onSelectZone,
}: {
  onClose: () => void
  onSelectZone?: (zone: StorageZone) => void
}) {
  const { zones, shelfLocations } = useWarehouse()
  const [filter, setFilter] = useState('')

  const filtered = zones.filter(
    (z) =>
      z.name.toLowerCase().includes(filter.toLowerCase()) ||
      z.category.toLowerCase().includes(filter.toLowerCase()) ||
      z.code.toLowerCase().includes(filter.toLowerCase())
  )

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="wm-modal-card wm-modal-card--lg" role="dialog" aria-label="All Storage Zones">
        <button type="button" className="wm-modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="wm-modal-title-row">
          <div className="wm-modal-icon-badge">📍</div>
          <div>
            <h2>Central Warehouse — All {zones.length} Storage Zones</h2>
            <p className="wm-modal-sub">
              Shelf capacity, temperature standards and aisle assignments (WH_001)
            </p>
          </div>
        </div>

        <div className="wm-modal-search-row">
          <input
            type="text"
            placeholder="Search zones by name, category or code…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="wm-input"
          />
        </div>

        <div className="wm-zones-popup-grid">
          {filtered.map((zone) => {
            const zoneShelves = shelfLocations.filter((s) => s.zoneCode === zone.code || s.zoneName === zone.name)
            const totalShelves = zone.totalShelves ?? zoneShelves.length
            const occupiedShelves = zone.occupiedShelves ?? zoneShelves.filter((s) => s.status === 'Occupied').length
            const availableShelves = zone.availableShelves ?? zoneShelves.filter((s) => s.status === 'Available').length
            const shelfCapacityPct = totalShelves > 0 ? Math.round((occupiedShelves / totalShelves) * 100) : 0
            const zoneKey = zone.code.toLowerCase().replace(/[^a-z0-9]+/g, '-')
            return (
            <div key={zone.id} className={`wm-zone-card wm-zone-tint--${zoneKey}`}>
              <div className="wm-zone-card-head">
                <div>
                  <strong>{zone.emoji ? `${zone.emoji} ` : ''}{zone.name}</strong>
                  <small>{zone.category}</small>
                </div>
                <span
                  className={`wm-status-pill ${
                    zone.status === 'Critical'
                      ? 'wm-status-pill--error'
                      : zone.status === 'Near Capacity'
                      ? 'wm-status-pill--warning'
                      : 'wm-status-pill--active'
                  }`}
                >
                  {zone.status}
                </span>
              </div>

              <div className="wm-zone-progress-wrap">
                <div className="wm-zone-progress-labels">
                  <span>Capacity Utilization</span>
                  <strong>
                    {occupiedShelves} / {totalShelves} shelves ({shelfCapacityPct}%)
                  </strong>
                </div>
                <div className="wm-progress-bar">
                  <div
                    className={`wm-progress-fill ${
                      shelfCapacityPct >= 90
                        ? 'wm-progress-fill--red'
                        : shelfCapacityPct >= 80
                        ? 'wm-progress-fill--amber'
                        : 'wm-progress-fill--blue'
                    }`}
                    style={{ width: `${shelfCapacityPct}%` }}
                  />
                </div>
              </div>

              <div className="wm-zone-meta-grid">
                <div>
                  <span>Aisles:</span>
                  <strong>{zone.aisles}</strong>
                </div>
                <div>
                  <span>Temperature:</span>
                  <strong>{zone.temperature}</strong>
                </div>
                <div>
                  <span>Shelves (Total / Occ / Avail):</span>
                  <strong>{totalShelves} total · {occupiedShelves} occupied · {availableShelves} available</strong>
                </div>
                <div>
                  <span>Staff Assigned:</span>
                  <strong>{zone.assignedStaff}</strong>
                </div>
              </div>

              <p className="wm-zone-desc">{zone.description}</p>

              {onSelectZone && (
                <button
                  type="button"
                  className="wm-btn wm-btn--outline wm-btn--sm"
                  onClick={() => {
                    onSelectZone(zone)
                    onClose()
                  }}
                >
                  Filter Inventory by {zone.code} →
                </button>
              )}
            </div>
            )
          })}
        </div>

        <div className="wm-modal-btn-row">
          <button type="button" className="wm-btn wm-btn--primary" onClick={onClose}>
            Close Explorer
          </button>
        </div>
      </div>
    </div>
  )
}

// 2. New Stock Adjustment Modal
export function NewAdjustmentModal({
  onClose,
  initialProduct,
}: {
  onClose: () => void
  initialProduct?: WarehouseProduct
}) {
  const { products, createStockAdjustment, isRealMode, username } = useWarehouse()
  const [selectedSku, setSelectedSku] = useState(initialProduct?.sku || products[0]?.sku || '')
  const product = products.find((p) => p.sku === selectedSku) || products[0]
  const [countedQty, setCountedQty] = useState(product ? String(product.stock) : '0')
  const [reason, setReason] = useState<string>('Cycle count discrepancy')
  const [reporter, setReporter] = useState(isRealMode ? username : 'Sahiru Sheyan')

  const parsedCount = parseInt(countedQty, 10) || 0
  const variance = parsedCount - (product?.stock || 0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!product) return
    if (!countedQty.trim() || !Number.isSafeInteger(Number(countedQty)) || Number(countedQty) < 0) return
    if (await createStockAdjustment({
      sku: product.sku,
      product: product.name,
      location: `${product.zone} · ${product.bin}`,
      recordedQty: product.stock,
      countedQty: parsedCount,
      variance,
      reason,
      reportedBy: reporter,
    }) === false) return
    onClose()
  }

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="wm-modal-card" role="dialog" aria-label="Record Stock Adjustment">
        <button type="button" className="wm-modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="wm-modal-title-row">
          <div className="wm-modal-icon-badge">⚖️</div>
          <div>
            <h2>Record Stock Adjustment</h2>
            <p className="wm-modal-sub">
              Log variance between system count and physical warehouse audit.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="wm-form-vertical">
          <label className="wm-label">
            PRODUCT / SKU *
            <select
              value={selectedSku}
              onChange={(e) => {
                setSelectedSku(e.target.value)
                const p = products.find((x) => x.sku === e.target.value)
                if (p) setCountedQty(String(p.stock))
              }}
              className="wm-select"
            >
              {products.map((p) => (
                <option key={p.sku} value={p.sku}>
                  {p.sku} — {p.name} ({p.stock} units recorded)
                </option>
              ))}
            </select>
          </label>

          {product && (
            <div className="wm-callout-box">
              <div className="wm-callout-row">
                <span>Location:</span>
                <strong>
                  {product.zone} ({product.bin})
                </strong>
              </div>
              <div className="wm-callout-row">
                <span>Current Recorded Stock:</span>
                <strong>{product.stock} units</strong>
              </div>
              <div className="wm-callout-row">
                <span>Batch / Expiry:</span>
                <strong>
                  {product.batch} · {product.expiry}
                </strong>
              </div>
            </div>
          )}

          <div className="wm-form-row-2">
            <label className="wm-label">
              PHYSICAL COUNTED QTY *
              <input
                type="number"
                min="0"
                value={countedQty}
                onChange={(e) => setCountedQty(e.target.value)}
                className="wm-input"
                required
              />
            </label>

            <label className="wm-label">
              VARIANCE
              <div
                className={`wm-input-static ${
                  variance < 0 ? 'wm-text-red' : variance > 0 ? 'wm-text-green' : ''
                }`}
              >
                {variance > 0 ? `+${variance}` : variance} units
              </div>
            </label>
          </div>

          <label className="wm-label">
            ADJUSTMENT REASON *
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="wm-select"
            >
              <option value="Cycle count discrepancy">Cycle count discrepancy</option>
              <option value="Damaged by Supplier">Damaged by Supplier (Inbound)</option>
              <option value="Damaged Inside Warehouse">Damaged Inside Warehouse</option>
              <option value="Expired by Supplier">Expired by Supplier (Inbound)</option>
              <option value="Expired Inside Warehouse">Expired Inside Warehouse</option>
              <option value="Damaged goods">Damaged goods</option>
              <option value="Packaging tear">Packaging tear</option>
              <option value="Spillage">Spillage</option>
              <option value="Missing items">Missing items</option>
            </select>
          </label>

          <label className="wm-label">
            REPORTED BY
            <input
              type="text"
              value={reporter} readOnly={isRealMode}
              onChange={(e) => setReporter(e.target.value)}
              className="wm-input"
            />
          </label>

          <div className="wm-modal-btn-row">
            <button type="button" className="wm-btn wm-btn--outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="wm-btn wm-btn--primary">
              Submit for Manager Sign-off
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// 3. Resolve Exception Modal (Figma 1097:3560 / 1097:3635)
export function ResolveExceptionModal({
  exception,
  onClose,
}: {
  exception: WarehouseException
  onClose: () => void
}) {
  const { resolveException, isRealMode } = useWarehouse()
  const [resolutionType, setResolutionType] = useState('Credit memo from supplier')
  const [notes, setNotes] = useState(
    isRealMode ? '' : 'Inspected by Warehouse Manager. Items moved to quarantine disposal bin.'
  )

  const handleResolve = async () => {
    if (await resolveException(exception.id, `${resolutionType} — ${notes}`) === false) return
    onClose()
  }

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="wm-modal-card" role="dialog" aria-label="Resolve Warehouse Exception">
        <button type="button" className="wm-modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="wm-modal-title-row">
          <div className="wm-modal-icon-badge">✅</div>
          <div>
            <h2>Resolve Warehouse Exception</h2>
            <p className="wm-modal-sub">
              Sign off disposition and close exception case {exception.id}
            </p>
          </div>
        </div>

        <div className="wm-callout-box">
          <div className="wm-callout-row">
            <span>Product:</span>
            <strong>
              {exception.product} ({exception.sku})
            </strong>
          </div>
          <div className="wm-callout-row">
            <span>Incident Type:</span>
            <strong>{exception.type}</strong>
          </div>
          <div className="wm-callout-row">
            <span>Quantity Affected:</span>
            <strong>{exception.qty} units</strong>
          </div>
          <div className="wm-callout-row">
            <span>Location:</span>
            <strong>{exception.zone}</strong>
          </div>
        </div>

        <div className="wm-form-vertical" style={{ marginTop: '16px' }}>
          <label className="wm-label">
            DISPOSITION ACTION *
            <select
              value={resolutionType}
              onChange={(e) => setResolutionType(e.target.value)}
              className="wm-select"
            >
              <option value="Credit memo from supplier">Credit memo from supplier</option>
              <option value="Transferred to markdown clearance">Transferred to markdown clearance</option>
              <option value="Discarded / Bio-waste quarantine">Discarded / Bio-waste quarantine</option>
              <option value="Re-packed and verified OK">Re-packed and verified OK</option>
            </select>
          </label>

          <label className="wm-label">
            RESOLUTION NOTES *
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="wm-textarea"
            />
          </label>

          <div className="wm-modal-btn-row">
            <button type="button" className="wm-btn wm-btn--outline" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="wm-btn wm-btn--primary" onClick={handleResolve}>
              Mark Exception as Resolved
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// 4. Start New Chat Modal (Figma 751:3197 / 815:4016)
export function StartChatModal({
  onClose,
  onChatSelected,
}: {
  onClose: () => void
  onChatSelected: (chatId: string) => void
}) {
  const { startNewChat } = useWarehouse()
  const [query, setQuery] = useState('')

  const candidates = [
    { name: 'Sandeepa Dilmina', username: '@sandeepa.dilmina', role: 'Branch Manager · Moratuwa' },
    { name: 'Amaya Nawarathne', username: '@amaya.supplier', role: 'Primary Supplier · Lanka Dairy' },
    { name: 'Kapila Gamage', username: '@kapila.gamage', role: 'Warehouse Staff · Shift Lead' },
    { name: 'Nuwan Kumara', username: '@nuwan.produce', role: 'Produce Quality Checker' },
    { name: 'Dinuki Perera', username: '@demo.dinuki', role: 'Purchasing Manager' },
    { name: 'Nethmi Perera', username: '@nethmi.admin', role: 'Operations Administrator' },
  ]

  const filtered = candidates.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.username.toLowerCase().includes(query.toLowerCase()) ||
      c.role.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="wm-modal-card" role="dialog" aria-label="Start Conversation">
        <button type="button" className="wm-modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="wm-modal-title-row">
          <div className="wm-modal-icon-badge">💬</div>
          <div>
            <h2>Find User & Start Private Chat</h2>
            <p className="wm-modal-sub">
              Message branch managers, suppliers or warehouse shift staff.
            </p>
          </div>
        </div>

        <div className="wm-search-wrap" style={{ margin: '14px 0' }}>
          <input
            type="text"
            placeholder="Search by name, role or username…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="wm-input"
            autoFocus
          />
        </div>

        <div className="wm-chat-candidates-list">
          {filtered.map((user) => (
            <div
              key={user.username}
              className="wm-chat-candidate-row"
              onClick={() => {
                const id = startNewChat(user.name, user.username, user.role)
                onChatSelected(id)
                onClose()
              }}
            >
              <div className="wm-avatar-circle">
                {user.name
                  .split(' ')
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <div className="wm-candidate-info">
                <strong>{user.name}</strong>
                <small>{user.role}</small>
              </div>
              <span className="wm-candidate-action">Message →</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// 5. Generic Feedback / Success Confirmation Modal
export function WarehouseConfirmModal({
  title,
  description,
  badgeText,
  backLabel = 'Continue',
  onClose,
}: {
  title: string
  description: string
  badgeText?: string
  backLabel?: string
  onClose: () => void
}) {
  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="wm-modal-card wm-modal-card--sm" role="dialog" aria-label={title}>
        <div className="wm-modal-icon-badge wm-modal-icon-badge--success">✓</div>
        {badgeText && <span className="wm-modal-badge">{badgeText}</span>}
        <h2>{title}</h2>
        <p className="wm-modal-sub">{description}</p>
        <div className="wm-modal-btn-row">
          <button type="button" className="wm-btn wm-btn--primary" onClick={onClose}>
            {backLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
