import { useState } from 'react'
import {
  WarehouseStaffTitle,
  WarehouseStaffMetrics,
  WarehouseStaffPanel,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal, ZoneFilterModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff, type RelocationTask } from '../data/warehouseStaffStore'

export function Locations() {
  const {
    products,
    relocationTasks,
    confirmRelocation,
    isRealMode,
    realSummary,
    zones,
    refreshStaffWarehouse,
  } = useWarehouseStaff()

  const [searchTerm, setSearchTerm] = useState('')
  const [filterZone, setFilterZone] = useState('All')
  const [zoneFilterOpen, setZoneFilterOpen] = useState(false)
  const [feedbackModal, setFeedbackModal] = useState<{
    title: string
    badgeText: string
    description: string
    summaryTitle: string
    summaryBadge?: string
    details: React.ReactNode
    backLabel: string
    tone: 'green' | 'amber' | 'blue' | 'red'
    footNote?: string
  } | null>(null)

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      !searchTerm ||
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.barcode.includes(searchTerm) ||
      p.bin.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesZone = filterZone === 'All' || (isRealMode ? p.zoneCode : p.zone) === filterZone
    return matchesSearch && matchesZone
  })

  async function handleConfirmMove(task: RelocationTask) {
    if ((await confirmRelocation(task.id)) === false) return
    const isPutaway = task.status === 'Putaway assigned'

    setFeedbackModal({
      title: isPutaway ? 'Putaway confirmed!' : 'Location move confirmed!',
      badgeText: isPutaway ? 'PUTAWAY CONFIRMED' : 'MOVE CONFIRMED',
      description:
        'The physical stock move has been confirmed. The Warehouse Manager can review the movement record.',
      summaryTitle: isPutaway ? 'PUTAWAY SUMMARY' : 'LOCATION MOVE SUMMARY',
      summaryBadge: 'Confirmed',
      details: (
        <>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Product</span>
            <strong>
              {task.product} · {task.sku}
            </strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Moved Quantity</span>
            <strong>{task.qty} units</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Movement Reference</span>
            <strong>{task.id}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Destination Verified</span>
            <strong>{task.destLocation}</strong>
          </div>
        </>
      ),
      backLabel: 'Back to Locations',
      tone: 'green',
      footNote: 'Confirm only after the physical move and destination-bin check.',
    })
  }

  const activeRelocations = relocationTasks.filter((r) => r.status !== 'Completed')

  return (
    <>
      <WarehouseStaffTitle
        eyebrow="LOCATIONS"
        title="Warehouse Storage Locations"
        description="Search products to locate their assigned zone, aisle and bin, and complete manager relocation tasks."
      />

      {isRealMode && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
          <button
            type="button"
            className="ws-btn-secondary"
            style={{ fontSize: '12px', padding: '6px 12px' }}
            onClick={() => void refreshStaffWarehouse()}
          >
            ↻ Sync Live Locations
          </button>
        </div>
      )}

      <WarehouseStaffMetrics
        cards={[
          {
            title: 'PRODUCTS TRACKED',
            value: isRealMode
              ? String(realSummary?.totalUnits ?? products.reduce((s, p) => s + p.stock, 0))
              : '248',
            caption: 'Units currently in warehouse',
            accentColor: '#2563eb',
          },
          {
            title: 'STORAGE ZONES',
            value: isRealMode
              ? String(realSummary?.activeZones ?? zones.length).padStart(2, '0')
              : '04',
            caption: isRealMode ? 'Active warehouse zones' : 'A, B, C, Q Active',
            accentColor: '#15803d',
          },
          {
            title: 'PENDING MOVES',
            value: String(activeRelocations.length).padStart(2, '0'),
            caption: 'Relocation instructions',
            accentColor: '#a76813',
          },
          {
            title: 'OCCUPIED BINS',
            value: isRealMode
              ? `${realSummary?.occupiedShelves ?? 0} / ${realSummary?.totalShelves ?? 0}`
              : '18 / 24',
            caption:
              isRealMode && (realSummary?.totalShelves ?? 0) > 0
                ? `${Math.round(((realSummary?.occupiedShelves ?? 0) / (realSummary?.totalShelves ?? 1)) * 100)}% warehouse capacity`
                : isRealMode
                  ? 'No shelves recorded'
                  : '75% warehouse capacity',
            accentColor: '#2563eb',
          },
        ]}
      />

      {/* Find Product Storage Location Section */}
      <WarehouseStaffPanel
        title="Find Product Storage Location"
        description="Quick reference for product storage; each location includes a zone, rack and bin."
        extra={
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="ws-btn-secondary"
              style={{ fontSize: '12px', padding: '6px 12px' }}
              onClick={() => setZoneFilterOpen(true)}
            >
              Zone: {filterZone} &nbsp; ▾
            </button>
            {(filterZone !== 'All' || searchTerm) && (
              <button
                type="button"
                className="ws-btn-secondary"
                style={{ fontSize: '12px', padding: '6px 12px' }}
                onClick={() => {
                  setFilterZone('All')
                  setSearchTerm('')
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        }
      >
        <div style={{ marginBottom: '16px' }}>
          <input
            style={{
              width: '100%',
              maxWidth: '420px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: '1px solid var(--ws-border)',
              background: 'var(--ws-soft)',
              color: 'var(--ws-fg)',
              fontSize: '13px',
              outline: 'none',
            }}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search product name, SKU or barcode…"
            aria-label="Search product locations"
          />
        </div>

        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>PRODUCT NAME</th>
                <th>SKU / BARCODE</th>
                <th>ASSIGNED LOCATION</th>
                <th>CURRENT QUANTITY</th>
                <th>EXPIRY DATE</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {!filteredProducts.length && (
                <tr>
                  <td colSpan={6}>No matching warehouse stock.</td>
                </tr>
              )}
              {filteredProducts.map((p) => (
                <tr key={p.sku}>
                  <td>
                    <strong>{p.name}</strong>
                  </td>
                  <td>
                    {p.sku} · {p.barcode}
                  </td>
                  <td>
                    <span style={{ fontSize: '14px', marginRight: '6px' }}>{p.zoneEmoji}</span>
                    {p.zone} / {p.rack} / {p.bin}
                  </td>
                  <td>{p.stock} units</td>
                  <td>{p.expiry}</td>
                  <td>
                    <span
                      className={`ws-pill ${
                        p.status === 'Stored'
                          ? 'ws-pill--green'
                          : p.status === 'Needs Relocation'
                            ? 'ws-pill--amber'
                            : 'ws-pill--blue'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '12px',
            color: 'var(--ws-muted)',
            fontSize: '12px',
          }}
        >
          <span>
            Showing {filteredProducts.length} of {products.length} products
          </span>
          {!isRealMode && <span>Baseline Warehouse Logistics Master Index</span>}
        </div>
      </WarehouseStaffPanel>

      {/* Manager Relocation Instructions (Figma 607:2553) */}
      <WarehouseStaffPanel
        title="Location change instructions"
        description="Active movement directives from the Warehouse Manager"
        extra={
          <span className="ws-pill ws-pill--amber">{activeRelocations.length} active tasks</span>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {!relocationTasks.length && <p>No assigned relocations.</p>}
          {relocationTasks.map((task) => (
            <article
              key={task.id}
              className={`ws-relocation-card ${task.status === 'Completed' ? 'completed' : ''}`}
            >
              <div
                className="ws-priority-bar"
                style={{
                  backgroundColor:
                    task.priorityTone === 'blue' ? 'var(--ws-primary)' : 'var(--ws-amber)',
                }}
              />

              <div className="ws-relocation-info">
                <strong>{task.title}</strong>
                <p>
                  Current: {task.sourceLocation} · Destination: {task.destLocation} · {task.qty}{' '}
                  units (Batch: {task.batch})
                </p>
                <small style={{ color: 'var(--ws-muted)' }}>
                  Reference Directive ID: {task.id}
                </small>
              </div>

              <div className="ws-relocation-actions">
                <span
                  className={`ws-pill ${
                    task.status === 'Completed'
                      ? 'ws-pill--green'
                      : task.status === 'Relocation requested'
                        ? 'ws-pill--blue'
                        : 'ws-pill--amber'
                  }`}
                >
                  {task.status}
                </span>

                <button
                  type="button"
                  className={task.status === 'Completed' ? 'ws-btn-secondary' : 'ws-btn-primary'}
                  style={{ minHeight: '38px', fontSize: '12px' }}
                  onClick={() => handleConfirmMove(task)}
                  disabled={task.status === 'Completed'}
                >
                  {task.status === 'Completed'
                    ? '✓ Move Confirmed'
                    : `✓ Confirm Moved to ${task.destLocation.split('/').pop()?.trim() || 'Bin'}`}
                </button>
              </div>
            </article>
          ))}
        </div>
      </WarehouseStaffPanel>

      {isRealMode ? (
        <WarehouseStaffPanel
          title="Warehouse zone location overview"
          description="Storage zones and shelf availability"
        >
          <div className="ws-zone-grid">
            {!zones.length && <p>No zones recorded.</p>}
            {zones.map((z) => (
              <div key={z.id} className="ws-zone-card ws-zone-card--green">
                <div className="ws-zone-card-head">
                  <span className="ws-zone-emoji">{z.emoji}</span>
                  <strong>{z.name}</strong>
                </div>
                <p>{z.description || z.category}</p>
                <small>
                  {z.aisles} · {z.availableShelves} of {z.totalShelves} shelves available ·{' '}
                  {z.status}
                </small>
              </div>
            ))}
          </div>
        </WarehouseStaffPanel>
      ) : (
        <WarehouseStaffPanel
          title="Warehouse zone location overview"
          description="Quick reference for product storage across all 10 warehouse departments; each location includes a zone, rack and bin."
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: '14px',
            }}
          >
            <div className="ws-zone-card ws-zone-card--green">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">🍎</span>
                <strong>Zone A · Fruits & Vegetables</strong>
              </div>
              <p>Fresh Produce, fruits, greens and roots. Temperature-controlled ambient/cool.</p>
              <small style={{ color: 'var(--ws-green)' }}>Aisle 01–02 · 6 Bins</small>
            </div>

            <div className="ws-zone-card ws-zone-card--red">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">🥩</span>
                <strong>Zone B · Meat & Seafood</strong>
              </div>
              <p>Cold Storage (0°C – 4°C), poultry, meat and seafood holding.</p>
              <small style={{ color: 'var(--ws-red, #dc2626)' }}>Aisle 03–04 · 6 Bins</small>
            </div>

            <div className="ws-zone-card ws-zone-card--blue">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">🌾</span>
                <strong>Zone C · Grocery & Dry Products</strong>
              </div>
              <p>Dry Storage, grains, flours, pulses, spices, sugars and cooking oils.</p>
              <small style={{ color: 'var(--ws-primary)' }}>Aisle 05–07 · 8 Bins</small>
            </div>

            <div className="ws-zone-card ws-zone-card--blue">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">🥛</span>
                <strong>Zone D · Dairy & Chilled Products</strong>
              </div>
              <p>Chilled Storage (2°C – 6°C), fresh milk, cheeses, yoghurts and butter.</p>
              <small style={{ color: 'var(--ws-primary)' }}>Aisle 08–09 · 6 Bins</small>
            </div>

            <div className="ws-zone-card ws-zone-card--blue">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">🧊</span>
                <strong>Zone E · Frozen Products</strong>
              </div>
              <p>Freezer (-18°C), frozen meals, frozen veggies, meats and ice cream.</p>
              <small style={{ color: 'var(--ws-primary)' }}>Aisle 10 · 6 Bins</small>
            </div>

            <div className="ws-zone-card ws-zone-card--amber">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">🥖</span>
                <strong>Zone F · Bakery & Prepared Food</strong>
              </div>
              <p>Bakery Storage, artisan breads, pastries, prepared food and bakery ingredients.</p>
              <small style={{ color: 'var(--ws-amber)' }}>Aisle 11 · 6 Bins</small>
            </div>

            <div className="ws-zone-card ws-zone-card--blue">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">🧃</span>
                <strong>Zone G · Beverages</strong>
              </div>
              <p>Dry / Chilled, soft drinks, teas, coffees, fruit juices and mineral water.</p>
              <small style={{ color: 'var(--ws-primary)' }}>Aisle 12–13 · 6 Bins</small>
            </div>

            <div className="ws-zone-card ws-zone-card--blue">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">🧴</span>
                <strong>Zone H · Personal Care & Health</strong>
              </div>
              <p>General Storage, toiletries, skincare, soaps, hygiene and health care.</p>
              <small style={{ color: 'var(--ws-primary)' }}>Aisle 14 · 6 Bins</small>
            </div>

            <div className="ws-zone-card ws-zone-card--blue">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">🧼</span>
                <strong>Zone I · Household Products</strong>
              </div>
              <p>General Storage, cleaning supplies, detergents, disinfectants and paper goods.</p>
              <small style={{ color: 'var(--ws-primary)' }}>Aisle 15 · 6 Bins</small>
            </div>

            <div className="ws-zone-card ws-zone-card--blue">
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">📦</span>
                <strong>Zone J · Other Products</strong>
              </div>
              <p>General Storage, general merchandise, seasonal goods, crates and packaging.</p>
              <small style={{ color: 'var(--ws-primary)' }}>Aisle 16 · 4 Bins</small>
            </div>
          </div>
        </WarehouseStaffPanel>
      )}
      {/* Recent Product Movements Table */}
      <WarehouseStaffPanel
        title="Recent product movements"
        description={
          isRealMode
            ? 'Your assigned moves and their current status'
            : 'Historical relocation records confirmed by warehouse staff'
        }
      >
        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>PRODUCT / REFERENCE</th>
                <th>MOVEMENT</th>
                <th>QUANTITY</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {isRealMode ? (
                relocationTasks.length > 0 ? (
                  relocationTasks.map((task) => (
                    <tr key={task.id}>
                      <td>
                        <strong>
                          {task.sku} · {task.product}
                        </strong>
                      </td>
                      <td>
                        {task.sourceLocation} → {task.destLocation}
                      </td>
                      <td>{task.qty} units</td>
                      <td>
                        <span
                          className={`ws-pill ${task.status === 'Completed' ? 'ws-pill--green' : 'ws-pill--amber'}`}
                        >
                          {task.status === 'Completed' ? 'Confirmed' : task.status}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      style={{ textAlign: 'center', color: 'var(--ws-muted)', padding: '16px' }}
                    >
                      No recent location movements recorded yet.
                    </td>
                  </tr>
                )
              ) : (
                <>
                  <tr>
                    <td>
                      <strong>SKU-S14 · Sugar 1kg</strong>
                    </td>
                    <td>Zone C / Bin C02 → Zone C / Bin C06</td>
                    <td>40 units</td>
                    <td>
                      <span className="ws-pill ws-pill--green">Confirmed</span>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <strong>SKU-CL04 · Bio Clean Liquid</strong>
                    </td>
                    <td>Zone I / Bin I02 → Zone I / Bin I04</td>
                    <td>2 units</td>
                    <td>
                      <span className="ws-pill ws-pill--green">Confirmed</span>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <strong>SKU-FV01 · Fresh Carrots 1kg</strong>
                    </td>
                    <td>Receiving Bay A → Zone A / Bin A01</td>
                    <td>30 units</td>
                    <td>
                      <span className="ws-pill ws-pill--green">Confirmed</span>
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </WarehouseStaffPanel>

      <div className="ws-info-box">
        <span>◈</span>
        <p>
          MANAGER NOTIFICATION: Completed moves update the bin record and notify the Warehouse
          Manager automatically.
        </p>
      </div>

      {zoneFilterOpen && (
        <ZoneFilterModal
          selectedZone={filterZone}
          onSelectZone={(z) => setFilterZone(z)}
          onClose={() => setZoneFilterOpen(false)}
        />
      )}

      {feedbackModal && (
        <WarehouseConfirmModal
          title={feedbackModal.title}
          badgeText={feedbackModal.badgeText}
          description={feedbackModal.description}
          summaryTitle={feedbackModal.summaryTitle}
          details={feedbackModal.details}
          backLabel={feedbackModal.backLabel}
          onClose={() => setFeedbackModal(null)}
          tone={feedbackModal.tone}
        />
      )}
    </>
  )
}
