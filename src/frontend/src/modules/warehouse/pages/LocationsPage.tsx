import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehouseShelfRow } from '../data/warehouseStore'
import { AllZonesModal, WarehouseConfirmModal } from '../components/WarehousePopups'

export function LocationsPage() {
  const { zones, shelfLocations: rows, addShelfLocation, initializeZones, initializeLocationCatalog, isRealMode, realSummary, refreshWarehouse } = useWarehouse()

  const [searchId, setSearchId] = useState('')
  const [zoneFilter, setZoneFilter] = useState('All')
  const [rackFilter, setRackFilter] = useState('All')
  const [occupancyFilter, setOccupancyFilter] = useState('All')
  const [staffFilter, setStaffFilter] = useState('All')

  const [allZonesOpen, setAllZonesOpen] = useState(false)
  const [selectedRow, setSelectedRow] = useState<WarehouseShelfRow | null>(rows[0] ?? null)
  const [detailDrawerRow, setDetailDrawerRow] = useState<WarehouseShelfRow | null>(null)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [newLocId, setNewLocId] = useState(isRealMode ? '' : 'C-R05-S02')
  const [newLocZone, setNewLocZone] = useState(isRealMode ? zones[0]?.code ?? '' : 'ZONE-C')
  const [newLocRack, setNewLocRack] = useState(isRealMode ? '' : '05')
  const [newLocShelf, setNewLocShelf] = useState(isRealMode ? '' : '02')
  const [newLocStaff, setNewLocStaff] = useState(isRealMode ? '' : 'Amali Fernando')
  const [savingLocation, setSavingLocation] = useState(false)
  const [initializingZones, setInitializingZones] = useState(false)
  const [initializingCatalog, setInitializingCatalog] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [notice, setNotice] = useState<{ title: string; desc: string } | null>(null)
  const effectiveNewLocZone = newLocZone || zones[0]?.code || ''

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      const mSearch =
        searchId === '' ||
        r.id.toLowerCase().includes(searchId.toLowerCase()) ||
        r.product.toLowerCase().includes(searchId.toLowerCase()) ||
        r.sku.toLowerCase().includes(searchId.toLowerCase())
      const mZone =
        zoneFilter === 'All' ||
        r.zoneCode === zoneFilter ||
        r.zoneName.toLowerCase().startsWith(zoneFilter.toLowerCase()) ||
        (zoneFilter.startsWith('ZONE-') &&
          r.zoneName.toLowerCase().startsWith(`zone ${zoneFilter.slice(5).toLowerCase()}`))
      const mRack = rackFilter === 'All' || r.rack === rackFilter
      const mOcc = occupancyFilter === 'All' || r.status === occupancyFilter
      const mStaff = staffFilter === 'All' || r.staff === staffFilter
      return mSearch && mZone && mRack && mOcc && mStaff
    })
  }, [rows, searchId, zoneFilter, rackFilter, occupancyFilter, staffFilter])

  const resetFilters = () => {
    setSearchId('')
    setZoneFilter('All')
    setRackFilter('All')
    setOccupancyFilter('All')
    setStaffFilter('All')
  }

  const handleInitializeZones = async () => {
    setLocationError('')
    setInitializingZones(true)
    try {
      await initializeZones()
      setNotice({
        title: 'Storage Zones Initialized',
        desc: 'Added the 10 standard storage zones (Zones A–J) to Central Warehouse.',
      })
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : 'Unable to initialize storage zones.')
    } finally {
      setInitializingZones(false)
    }
  }

  const handleInitializeCatalog = async () => {
    setLocationError('')
    setInitializingCatalog(true)
    try {
      await initializeLocationCatalog()
      setNotice({
        title: 'Zone Products & Shelves Initialized',
        desc: 'Populated Zones A–J with supermarket products and shelf locations.',
      })
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : 'Unable to populate zone products and shelf locations.')
    } finally {
      setInitializingCatalog(false)
    }
  }

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!effectiveNewLocZone) {
      setLocationError('Initialize storage zones first before creating a location.')
      return
    }
    setLocationError('')
    setSavingLocation(true)
    const code = newLocId.trim()
    try {
      await addShelfLocation({
        locationCode: code,
        zoneCode: effectiveNewLocZone,
        rack: newLocRack.trim(),
        shelf: newLocShelf.trim(),
        assignedStaff: newLocStaff.trim(),
      })
      setAddModalOpen(false)
      setNotice({
        title: 'Storage Location Added',
        desc: `Created shelf location ${code} in ${effectiveNewLocZone} assigned to ${newLocStaff}.`,
      })
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : 'Unable to save storage location.')
    } finally {
      setSavingLocation(false)
    }
  }

  const totalShelvesDisplay = isRealMode ? (realSummary?.totalShelves ?? rows.length) : rows.length
  const occupiedShelvesDisplay = isRealMode
    ? (realSummary?.occupiedShelves ?? rows.filter((r) => r.status === 'Occupied').length)
    : rows.filter((r) => r.status === 'Occupied').length
  const availableShelvesDisplay = isRealMode
    ? (realSummary?.availableShelves ?? rows.filter((r) => r.status === 'Available').length)
    : rows.filter((r) => r.status === 'Available').length
  const activeZonesDisplay = isRealMode ? (realSummary?.activeZones ?? zones.length) : zones.length
  const occupancyPct = totalShelvesDisplay > 0
    ? Math.round((occupiedShelvesDisplay / totalShelvesDisplay) * 100)
    : 0
  const zoneOverviewCards = zones.slice(0, 5).map((z) => {
    const zoneShelves = rows.filter((r) => r.zoneCode === z.code || r.zoneName === z.name)
    const total = z.totalShelves ?? zoneShelves.length
    const occupied = z.occupiedShelves ?? zoneShelves.filter((r) => r.status === 'Occupied').length
    const available = z.availableShelves ?? zoneShelves.filter((r) => r.status === 'Available').length
    return {
      code: z.code,
      label: z.name.split('·')[0].trim() || z.code,
      icon: z.emoji || '📦',
      title: z.name.split('·')[1]?.trim() || z.name,
      storage: z.category,
      total,
      occupied,
      available,
    }
  })

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-breadcrumb-bar">
        <span className="wm-breadcrumb-left">
          <WarehouseIcon name="inventory" size={14} />
          AUREVIX Central Warehouse
        </span>
        <span className="wm-breadcrumb-right">{isRealMode ? 'Warehouse operations' : 'Colombo, Sri Lanka'}</span>
      </div>

      <div className="wm-page-header">
        <div>
          <h2>Storage Locations</h2>
          <p>Manage warehouse zones, racks, shelves and product storage assignments.</p>
        </div>
        <div className="wm-page-header-actions">
          {isRealMode && (
            <button
              type="button"
              className="wm-btn wm-btn--outline"
              onClick={() => void refreshWarehouse()}
            >
              ↻ Refresh
            </button>
          )}
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => {
              setLocationError('')
              setAddModalOpen(true)
            }}
          >
            <WarehouseIcon name="arrowUpRight" size={16} />
            <span>Add New Location</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards (Figma 760:17986) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Total Shelves</span>
            <img src="/figma-assets/warehouse/kpi-total-skus.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{totalShelvesDisplay}</span></div>
          <span className="wm-metric-foot">Across all {activeZonesDisplay} storage zones</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Occupied Shelves</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="box" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{occupiedShelvesDisplay}</span></div>
          <span className="wm-metric-foot">Stock physically present · {occupancyPct}% occupancy</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Available Shelves</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="box" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{availableShelvesDisplay}</span></div>
          <span className="wm-metric-foot">Usable shelves with zero stock</span>
        </div>

        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Active Storage Zones</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue"><WarehouseIcon name="locations" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{activeZonesDisplay}</span></div>
          <span className="wm-metric-foot">Zones A–J · {activeZonesDisplay} product categories</span>
        </div>
      </div>

      {/* Storage Zone Overview (5 Cards + See all zones ->) */}
      <div>
        <div className="wm-card-head" style={{ marginBottom: '12px', alignItems: 'center' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Storage Zone Overview</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span className="wm-td-muted">{zoneOverviewCards.length} of {activeZonesDisplay} zones · {isRealMode ? 'Live PostgreSQL shelf counts' : 'Dynamic shelf counts'}</span>
            {isRealMode && zones.length > 0 && zones.length < 10 && (
              <button
                type="button"
                className="wm-btn wm-btn--primary wm-btn--sm"
                disabled={initializingZones}
                onClick={() => { void handleInitializeZones() }}
              >
                {initializingZones ? 'Initializing…' : 'Initialize Zones A–J'}
              </button>
            )}
            {isRealMode && rows.length === 0 && (
              <button
                type="button"
                className="wm-btn wm-btn--primary wm-btn--sm"
                disabled={initializingCatalog}
                onClick={() => { void handleInitializeCatalog() }}
              >
                {initializingCatalog ? 'Populating…' : 'Populate Zone Products & Shelves'}
              </button>
            )}
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              onClick={() => setAllZonesOpen(true)}
            >
              See all zones →
            </button>
          </div>
        </div>

        {isRealMode && zoneOverviewCards.length === 0 ? (
          <div className="wm-card" style={{ padding: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
            <div>
              <strong>No storage zones configured in PostgreSQL yet</strong>
              <p className="wm-td-muted" style={{ margin: '4px 0 0' }}>
                Initialize the 10 standard warehouse storage zones (Zones A–J) to start adding shelf locations.
              </p>
            </div>
            <button
              type="button"
              className="wm-btn wm-btn--primary"
              disabled={initializingZones}
              onClick={() => { void handleInitializeZones() }}
            >
              {initializingZones ? 'Initializing…' : 'Initialize Storage Zones (A–J)'}
            </button>
          </div>
        ) : (
          <div className="wm-zone-overview-grid">
            {zoneOverviewCards.map((z) => (
              <button
                key={z.code}
                type="button"
                className="wm-zone-mini-card"
                onClick={() => setZoneFilter(z.code)}
              >
                <span className="wm-zone-mini-title">{z.icon} {z.label}</span>
                <div>
                  <div className="wm-zone-mini-cat">{z.title}</div>
                  <div className="wm-zone-mini-sub">{z.storage}</div>
                </div>
                <div style={{ fontSize: '9.5px', fontWeight: 700, color: 'var(--wm-text-muted)', letterSpacing: '0.04em' }}>
                  {isRealMode ? 'SHELVES · LIVE' : 'SHELVES · DYNAMIC'}
                </div>
                <div className="wm-zone-mini-stats">
                  <div>
                    <strong className="wm-text-primary">{z.total}</strong>
                    <small>Total</small>
                  </div>
                  <div>
                    <strong>{z.occupied}</strong>
                    <small>Occupied</small>
                  </div>
                  <div>
                    <strong className="wm-text-green">{z.available}</strong>
                    <small>Available</small>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
        <p className="wm-td-muted" style={{ marginTop: '8px' }}>
          {isRealMode
            ? 'Shelf counts above reflect live PostgreSQL storage assignments.'
            : 'Shelf counts above update dynamically as products and storage locations change across Zones A–J.'}
        </p>
      </div>

      {/* Warehouse Location Management Table Card */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Warehouse Location Management</h3>
            <p>Organize storage locations, assigned products and working staff.</p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={resetFilters}
          >
            View All Locations
          </button>
        </div>

        <div className="wm-filter-grid--5 wm-filter-grid">
          <div className="wm-filter-field">
            <label>Search Location ID</label>
            <div className="wm-search-wrap">
              <WarehouseIcon name="search" size={14} className="wm-search-icon" />
              <input
                type="text"
                placeholder="Search e.g. A-R01-S03"
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Storage Zone</label>
            <select className="wm-select" value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)}>
              <option value="All">All zones</option>
              {(zones.length > 0
                ? zones.map((z) => ({ value: z.code, label: z.name }))
                : Array.from(new Set(rows.map((r) => r.zoneCode))).map((zc) => ({ value: zc, label: zc }))
              ).map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Rack</label>
            <select className="wm-select" value={rackFilter} onChange={(e) => setRackFilter(e.target.value)}>
              <option value="All">All racks</option>
              {Array.from(new Set(rows.map((r) => r.rack))).sort().map((rk) => (
                <option key={rk} value={rk}>Rack {rk}</option>
              ))}
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Occupancy Status</label>
            <select className="wm-select" value={occupancyFilter} onChange={(e) => setOccupancyFilter(e.target.value)}>
              <option value="All">All statuses</option>
              <option value="Occupied">Occupied</option>
              <option value="Available">Available</option>
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Assigned Staff</label>
            <select className="wm-select" value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)}>
              <option value="All">All staff</option>
              {Array.from(new Set(rows.map((r) => r.staff))).map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="wm-status-strip">
          <div style={{ display: 'flex', gap: '8px', fontSize: '11.5px', color: 'var(--wm-text-muted)' }}>
            {['All', 'Occupied', 'Available'].map((st) => (
              <button
                key={st}
                type="button"
                className={occupancyFilter === st ? 'wm-text-primary' : ''}
                style={{ fontWeight: occupancyFilter === st ? 700 : 500 }}
                onClick={() => setOccupancyFilter(st)}
              >
                {st}
              </button>
            ))}
          </div>
          <button type="button" className="wm-link-btn" onClick={resetFilters}>
            ↻ Reset filters
          </button>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Location ID</th>
                <th>Storage Zone</th>
                <th>Rack Number</th>
                <th>Shelf Number</th>
                <th>Assigned Products</th>
                <th>Occupancy Status</th>
                <th>Assigned Staff</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isRealMode && rows.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={8}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', padding: '8px 0' }}>
                      <span>No storage locations or products assigned in PostgreSQL yet.</span>
                      <button
                        type="button"
                        className="wm-btn wm-btn--primary wm-btn--sm"
                        disabled={initializingCatalog}
                        onClick={() => { void handleInitializeCatalog() }}
                      >
                        {initializingCatalog ? 'Populating Zone Products & Shelves…' : 'Populate Zone Products & Shelves'}
                      </button>
                    </div>
                  </td>
                </tr>
              )}
              {isRealMode && rows.length > 0 && filteredRows.length === 0 && (
                <tr><td className="wm-empty-cell" colSpan={8}>No storage locations match this view.</td></tr>
              )}
              {filteredRows.map((row) => (
                <tr
                  key={row.id}
                  className={selectedRow?.id === row.id ? 'wm-row--selected' : ''}
                  onClick={() => setSelectedRow(row)}
                  style={{ cursor: 'pointer' }}
                >
                  <td>
                    <strong className={selectedRow?.id === row.id ? 'wm-text-primary' : ''}>{row.id}</strong>
                  </td>
                  <td>
                    <strong>{row.zoneName}</strong>
                    <small className="wm-d-block wm-td-muted">{row.zoneCategory}</small>
                  </td>
                  <td className="wm-td-muted">{row.rack}</td>
                  <td className="wm-td-muted">{row.shelf}</td>
                  <td>
                    <strong>{row.product}</strong>
                    <small className="wm-d-block wm-td-muted">{row.sku}</small>
                  </td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        row.status === 'Occupied' ? 'wm-status-pill--approved' : 'wm-status-pill--blue'
                      }`}
                    >
                      <span className="wm-status-dot" />
                      {row.status}
                    </span>
                  </td>
                  <td>{row.staff}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button
                        type="button"
                        className="wm-eye-btn"
                        onClick={(e) => {
                          e.stopPropagation()
                          setDetailDrawerRow(row)
                        }}
                        title="View shelf details"
                      >
                        <WarehouseIcon name="eye" size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="wm-info-footnote">
          <WarehouseIcon name="alert" size={14} />
          <span>
            {isRealMode
              ? `Live PostgreSQL storage locations · ${filteredRows.length} of ${totalShelvesDisplay} shelf locations shown.`
              : `Representative warehouse data · ${filteredRows.length} of ${totalShelvesDisplay} shelf locations shown; totals update dynamically.`}
          </span>
        </div>
      </section>

      {allZonesOpen && (
        <AllZonesModal
          onClose={() => setAllZonesOpen(false)}
          onSelectZone={(z) => setZoneFilter(z.code)}
        />
      )}

      {detailDrawerRow && (
        <div
          className="wm-drawer-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setDetailDrawerRow(null)}
        >
          <aside className="wm-drawer" role="dialog" aria-label="Storage Location Details">
            <div className="wm-drawer-head">
              <div>
                <h3>Shelf {detailDrawerRow.id}</h3>
                <small className="wm-td-muted">{detailDrawerRow.zoneName} · {detailDrawerRow.zoneCategory}</small>
              </div>
              <button
                type="button"
                className="wm-modal-close"
                style={{ position: 'static' }}
                onClick={() => setDetailDrawerRow(null)}
              >
                ×
              </button>
            </div>
            <div className="wm-drawer-body">
              <div className="wm-callout-box">
                <div className="wm-callout-row"><span>Rack / Shelf</span><strong>Rack {detailDrawerRow.rack} · Shelf {detailDrawerRow.shelf}</strong></div>
                <div className="wm-callout-row"><span>Occupancy</span><strong>{detailDrawerRow.status}</strong></div>
                <div className="wm-callout-row"><span>Assigned Product</span><strong>{detailDrawerRow.product}</strong></div>
                <div className="wm-callout-row"><span>SKU / Reference</span><strong>{detailDrawerRow.sku}</strong></div>
                <div className="wm-callout-row"><span>Assigned Staff</span><strong>{detailDrawerRow.staff}</strong></div>
              </div>
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                onClick={() => setDetailDrawerRow(null)}
              >
                Done
              </button>
            </div>
          </aside>
        </div>
      )}

      {addModalOpen && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setAddModalOpen(false)}
        >
          <div className="wm-modal-card">
            <button type="button" className="wm-modal-close" onClick={() => setAddModalOpen(false)}>×</button>
            <h2>Add New Storage Location</h2>
            <form onSubmit={handleAddLocation} className="wm-form-vertical">
              <div className="wm-form-grid-2">
                <div className="wm-field">
                  <label>Location ID</label>
                  <input className="wm-input" value={newLocId} onChange={(e) => setNewLocId(e.target.value)} required />
                </div>
                <div className="wm-field">
                  <label>Storage Zone</label>
                  <select className="wm-select" value={effectiveNewLocZone} onChange={(e) => setNewLocZone(e.target.value)} disabled={zones.length === 0}>
                    {zones.length === 0 && <option value="">No zones initialized yet</option>}
                    {zones.map((z) => (
                      <option key={z.id} value={z.code}>{z.name} ({z.category})</option>
                    ))}
                  </select>
                </div>
                <div className="wm-field">
                  <label>Rack Number</label>
                  <input className="wm-input" value={newLocRack} onChange={(e) => setNewLocRack(e.target.value)} required />
                </div>
                <div className="wm-field">
                  <label>Shelf Number</label>
                  <input className="wm-input" value={newLocShelf} onChange={(e) => setNewLocShelf(e.target.value)} required />
                </div>
              </div>
              <div className="wm-field">
                <label>Assigned Staff</label>
                <input className="wm-input" value={newLocStaff} onChange={(e) => setNewLocStaff(e.target.value)} required />
              </div>
              {isRealMode && zones.length === 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                  <span className="wm-td-muted">Initialize storage zones before adding a shelf location.</span>
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline wm-btn--sm"
                    disabled={initializingZones}
                    onClick={() => { void handleInitializeZones() }}
                  >
                    {initializingZones ? 'Initializing…' : 'Initialize Zones A–J'}
                  </button>
                </div>
              )}
              {locationError && (
                <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
                  {locationError}
                </p>
              )}
              <div className="wm-modal-btn-row">
                <button type="button" className="wm-btn wm-btn--outline" onClick={() => setAddModalOpen(false)}>Cancel</button>
                <button type="submit" className="wm-btn wm-btn--primary" disabled={savingLocation || zones.length === 0}>
                  {savingLocation ? 'Saving...' : 'Create Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {notice && (
        <WarehouseConfirmModal
          title={notice.title}
          description={notice.desc}
          badgeText="Location Saved"
          backLabel="Done"
          onClose={() => setNotice(null)}
        />
      )}
    </div>
  )
}
