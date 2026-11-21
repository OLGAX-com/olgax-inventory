import { useState } from 'react'
import {
  WarehouseStaffTitle,
  WarehouseStaffMetrics,
  WarehouseStaffPanel,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal, ZoneFilterModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff, type RelocationTask } from '../warehouseStaffDemo'

export function Locations() {
  const { products, relocationTasks, confirmRelocation } = useWarehouseStaff()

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

    const matchesZone = filterZone === 'All' || p.zone === filterZone
    return matchesSearch && matchesZone
  })

  function handleConfirmMove(task: RelocationTask) {
    confirmRelocation(task.id)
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

      <WarehouseStaffMetrics
        cards={[
          {
            title: 'PRODUCTS TRACKED',
            value: '248',
            caption: 'Units currently in warehouse',
            accentColor: '#2563eb',
          },
          {
            title: 'STORAGE ZONES',
            value: '04',
            caption: 'A, B, C, Q Active',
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
            value: '18 / 24',
            caption: '75% warehouse capacity',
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
          <span>Baseline Warehouse Logistics Master Index</span>
        </div>
      </WarehouseStaffPanel>

      {/* Manager Relocation Instructions (Figma 607:2553) */}
      <WarehouseStaffPanel
        title="Location change instructions"
        description="Active movement directives from the Warehouse Manager"
        extra={
          <span className="ws-pill ws-pill--amber">
            {activeRelocations.length} active tasks
          </span>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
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
                  Current: {task.sourceLocation} · Destination: {task.destLocation} · {task.qty} units (Batch: {task.batch})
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
                  {task.status === 'Completed' ? '✓ Move Confirmed' : `✓ Confirm Moved to ${task.destLocation.split('/').pop()?.trim() || 'Bin'}`}
                </button>
              </div>
            </article>
          ))}
        </div>
      </WarehouseStaffPanel>

      {/* Warehouse Zone Overview (Figma 607:2553) */}
      <WarehouseStaffPanel
        title="Warehouse zone location overview"
        description="Quick reference for product storage; each location includes a zone, rack and bin."
      >
        <div className="ws-grid-4">
          <div className="ws-zone-card ws-zone-card--blue">
            <div className="ws-zone-card-head">
              <span className="ws-zone-emoji">🌾</span>
              <strong>Dry Goods · Zone A</strong>
            </div>
            <p>Grains, flours, oils, coffee, sugars. Ambient temperature storage.</p>
            <small style={{ color: 'var(--ws-primary)' }}>Aisle 01 – 03 · 8 Bins</small>
          </div>

          <div className="ws-zone-card ws-zone-card--green">
            <div className="ws-zone-card-head">
              <span className="ws-zone-emoji">🥛</span>
              <strong>Cold Storage · Zone C</strong>
            </div>
            <p>Fresh milk, yoghurts, dairy and chilled items (2°C – 6°C).</p>
            <small style={{ color: 'var(--ws-green)' }}>Chilled Aisle · 6 Bins</small>
          </div>

          <div className="ws-zone-card ws-zone-card--blue">
            <div className="ws-zone-card-head">
              <span className="ws-zone-emoji">🧹</span>
              <strong>Cleaning · Zone B</strong>
            </div>
            <p>Detergents, disinfectants, bleaches and chemical cleaning supplies.</p>
            <small style={{ color: 'var(--ws-primary)' }}>Aisle 04 · 6 Bins</small>
          </div>

          <div className="ws-zone-card ws-zone-card--amber">
            <div className="ws-zone-card-head">
              <span className="ws-zone-emoji">⚠️</span>
              <strong>Quarantine Hold · Zone Q</strong>
            </div>
            <p>Damaged, expired or returned stock awaiting destruction or pickup.</p>
            <small style={{ color: 'var(--ws-amber)' }}>Isolated Bay · 4 Bins</small>
          </div>
        </div>
      </WarehouseStaffPanel>

      {/* Recent Product Movements Table */}
      <WarehouseStaffPanel
        title="Recent product movements"
        description="Historical relocation records confirmed by warehouse staff"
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
              <tr>
                <td>
                  <strong>SKU-S14 · Sugar 1kg</strong>
                </td>
                <td>Zone A / Bin A02 → Zone A / Bin A06</td>
                <td>40 units</td>
                <td>
                  <span className="ws-pill ws-pill--green">Confirmed</span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>SKU-CL04 · Cleaning Liquid</strong>
                </td>
                <td>Zone B / Bin B02 → Zone Q / Quarantine Q1</td>
                <td>2 units</td>
                <td>
                  <span className="ws-pill ws-pill--green">Confirmed</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </WarehouseStaffPanel>

      <div className="ws-info-box">
        <span>◈</span>
        <p>
          MANAGER NOTIFICATION: Completed moves update the bin record and notify the Warehouse Manager automatically.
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
