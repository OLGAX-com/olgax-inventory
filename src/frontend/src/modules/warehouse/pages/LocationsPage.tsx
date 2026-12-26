import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { WarehousePaginationBar } from '../components/WarehousePaginationBar'
import {
  DEFAULT_LOCATION_ROWS,
  LOCATION_PAGINATION_ROW_OPTIONS,
} from '../data/warehouseConstants'
import {
  formatWarehouseLocalDateTime,
  loadDemoProductHistoryEntries,
} from '../data/expiryRulesAndSpecs'
import { useWarehouse, type WarehouseShelfRow } from '../data/warehouseStore'
import { AllZonesModal, WarehouseConfirmModal } from '../components/WarehousePopups'

function resolveShelfProductName(row: WarehouseShelfRow): string {
  if (row.productName && row.productName.trim()) return row.productName.trim()
  if (!row.product || row.product === 'No stock assigned') return 'No stock assigned'
  const sepIndex = row.product.indexOf('·')
  return (sepIndex >= 0 ? row.product.slice(0, sepIndex) : row.product).trim()
}

function resolveShelfQuantity(
  row: WarehouseShelfRow,
  products: readonly { sku: string; stock: number }[] = []
): number {
  if (typeof row.productQty === 'number' && !Number.isNaN(row.productQty)) return row.productQty
  const match = row.product?.match(/·\s*(\d+)\s*(?:units?|boxes?|packs?|bags?|bottles?|cartons?|tubs?|loaves?|tubes?|bundles?)/i)
  if (match) return Number(match[1])
  const skuKey = (row.productSku || (row.sku && !row.sku.startsWith('0 stock') ? row.sku.split(',')[0].trim() : '')).toUpperCase()
  if (skuKey) {
    const matched = products.find((p) => p.sku.toUpperCase() === skuKey)
    if (matched) return matched.stock
  }
  return 0
}

function resolveShelfZoneOrder(row: WarehouseShelfRow): string {
  const code = row.zoneCode?.trim() || row.locationCode.split('-')[0] || ''
  return code.replace(/^ZONE-/i, '').toUpperCase()
}

/**
 * Warehouse Manager Storage Locations view for inspecting zone utilization, managing bins, and issuing relocations.
 */
export function LocationsPage() {
  const { zones, shelfLocations: rows, products, assignableStaff = [], locationStaff = [], createZoneWithLocations, updateShelfLocation, initializeZones, initializeLocationCatalog, isRealMode, realSummary } = useWarehouse()

  const [searchId, setSearchId] = useState('')
  const [zoneFilter, setZoneFilter] = useState('All')
  const [rackFilter, setRackFilter] = useState('All')
  const [occupancyFilter, setOccupancyFilter] = useState('All')
  const [staffFilter, setStaffFilter] = useState('All')
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(DEFAULT_LOCATION_ROWS)

  const staffAccountOptions = useMemo(() => {
    const source = locationStaff.length > 0 ? locationStaff : assignableStaff
    const realNames = source
      .map((s) => s.displayName.trim() || s.username.trim())
      .filter(Boolean)
    return Array.from(
      new Set(realNames.length > 0 ? realNames : ['Kapila Gamage', 'Gayan Sooriyabandara'])
    )
  }, [locationStaff, assignableStaff])

  const allStaffFilterOptions = useMemo(() => {
    return Array.from(
      new Set([...staffAccountOptions, ...rows.map((r) => r.staff.trim()).filter(Boolean)])
    )
  }, [staffAccountOptions, rows])

  const nextAvailableZoneLetter = useMemo(() => {
    const used = new Set(
      zones.map((z) => z.code.trim().toUpperCase().replace(/^ZONE-/, ''))
    )
    for (let code = 75; code <= 90; code++) {
      const letter = String.fromCharCode(code)
      if (!used.has(letter)) return letter
    }
    return 'Z'
  }, [zones])

  const [allZonesOpen, setAllZonesOpen] = useState(false)
  const [selectedRow, setSelectedRow] = useState<WarehouseShelfRow | null>(rows[0] ?? null)
  const [detailDrawerRow, setDetailDrawerRow] = useState<WarehouseShelfRow | null>(null)
  const [drawerEditStaffOpen, setDrawerEditStaffOpen] = useState(false)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [newZoneLetter, setNewZoneLetter] = useState('K')
  const [newZoneName, setNewZoneName] = useState('')
  const [newTotalRacks, setNewTotalRacks] = useState('7')
  const [newShelvesPerRack, setNewShelvesPerRack] = useState('3')
  const [newZoneTemperature, setNewZoneTemperature] = useState('Ambient 22°C')
  const [newLocStaff, setNewLocStaff] = useState('Kapila Gamage')
  const [savingLocation, setSavingLocation] = useState(false)
  const [editStaff, setEditStaff] = useState('')
  const [initializingZones, setInitializingZones] = useState(false)
  const [initializingCatalog, setInitializingCatalog] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [notice, setNotice] = useState<{ title: string; desc: string } | null>(null)

  const autoStartLocationId = `${newZoneLetter}-R01-S01`
  const autoEndLocationId = `${newZoneLetter}-R${String(Number(newTotalRacks) || 1).padStart(2, '0')}-S${String(Number(newShelvesPerRack) || 1).padStart(2, '0')}`
  const autoTotalGeneratedShelves = (Number(newTotalRacks) || 1) * (Number(newShelvesPerRack) || 1)

  const filteredRows = useMemo(() => {
    return rows
      .filter((r) => {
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
      .slice()
      .sort((a, b) => {
        const zCmp = resolveShelfZoneOrder(a).localeCompare(resolveShelfZoneOrder(b))
        if (zCmp !== 0) return zCmp
        const rCmp = a.rack.localeCompare(b.rack, undefined, { numeric: true })
        if (rCmp !== 0) return rCmp
        const sCmp = a.shelf.localeCompare(b.shelf, undefined, { numeric: true })
        if (sCmp !== 0) return sCmp
        return a.locationCode.localeCompare(b.locationCode)
      })
  }, [rows, searchId, zoneFilter, rackFilter, occupancyFilter, staffFilter])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage))
  const safePage = Math.min(page, totalPages)
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage
    return filteredRows.slice(start, start + rowsPerPage)
  }, [filteredRows, safePage, rowsPerPage])

  const resetFilters = () => {
    setSearchId('')
    setZoneFilter('All')
    setRackFilter('All')
    setOccupancyFilter('All')
    setStaffFilter('All')
    setPage(1)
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
    const trimmedName = newZoneName.trim()
    const staffName = (newLocStaff || staffAccountOptions[0] || 'Kapila Gamage').trim()
    const totalRacks = Number(newTotalRacks) || 7
    const shelvesPerRack = Number(newShelvesPerRack) || 3

    if (!trimmedName) {
      setLocationError('Please enter a storage zone name.')
      return
    }
    if (!createZoneWithLocations) {
      setLocationError('Zone location creation is unavailable.')
      return
    }

    setLocationError('')
    setSavingLocation(true)
    try {
      await createZoneWithLocations({
        zoneLetter: newZoneLetter,
        zoneName: trimmedName,
        totalRacks,
        shelvesPerRack,
        temperature: newZoneTemperature.trim() || 'Ambient 22°C',
        assignedStaff: staffName,
      })
      setAddModalOpen(false)
      setNotice({
        title: 'Storage Zone & Locations Created',
        desc: `Created Zone ${newZoneLetter} · ${trimmedName} with ${totalRacks * shelvesPerRack} shelves (${autoStartLocationId} – ${autoEndLocationId}) assigned to ${staffName}.`,
      })
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : 'Unable to create storage zone and locations.')
    } finally {
      setSavingLocation(false)
    }
  }

  const handleSaveDrawerStaff = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetRow = detailDrawerRow
      ? (rows.find((r) => r.id === detailDrawerRow.id) ?? detailDrawerRow)
      : null
    if (!targetRow) return
    const nextStaff = editStaff.trim()
    if (!nextStaff) {
      setLocationError('Select a warehouse staff member.')
      return
    }
    setLocationError('')
    setSavingLocation(true)
    try {
      await updateShelfLocation(targetRow.apiId ?? targetRow.id, {
        status: targetRow.status,
        assignedStaff: nextStaff,
        version: targetRow.version ?? 1,
      })
      setDrawerEditStaffOpen(false)
      setDetailDrawerRow(null)
      setNotice({
        title: 'Assigned Staff Updated',
        desc: `Updated ${targetRow.id} assigned staff to ${nextStaff}.`,
      })
    } catch (err) {
      setLocationError(err instanceof Error ? err.message : 'Unable to update assigned staff.')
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
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => {
              setLocationError('')
              setNewZoneLetter(nextAvailableZoneLetter)
              setNewZoneName('')
              setNewTotalRacks('7')
              setNewShelvesPerRack('3')
              setNewZoneTemperature('Ambient 22°C')
              setNewLocStaff(staffAccountOptions[0] || 'Kapila Gamage')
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
      <div id="wm-section-locations-zones" className="wm-section-anchor" style={{ scrollMarginTop: '16px' }}>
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
                className={`wm-zone-mini-card wm-zone-tint--${z.code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                onClick={() => {
                  setZoneFilter(z.code)
                  setPage(1)
                }}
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
                onChange={(e) => {
                  setSearchId(e.target.value)
                  setPage(1)
                }}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Storage Zone</label>
            <select
              className="wm-select"
              value={zoneFilter}
              onChange={(e) => {
                setZoneFilter(e.target.value)
                setPage(1)
              }}
            >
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
            <select
              className="wm-select"
              value={rackFilter}
              onChange={(e) => {
                setRackFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="All">All racks</option>
              {Array.from(new Set(rows.map((r) => r.rack))).sort().map((rk) => (
                <option key={rk} value={rk}>Rack {rk}</option>
              ))}
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Occupancy Status</label>
            <select
              className="wm-select"
              value={occupancyFilter}
              onChange={(e) => {
                setOccupancyFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="All">All statuses</option>
              <option value="Occupied">Occupied</option>
              <option value="Available">Available</option>
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Assigned Staff</label>
            <select
              className="wm-select"
              value={staffFilter}
              onChange={(e) => {
                setStaffFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="All">All staff</option>
              {allStaffFilterOptions.map((st) => (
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
                onClick={() => {
                  setOccupancyFilter(st)
                  setPage(1)
                }}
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
                <th>Quantity</th>
                <th>Occupancy Status</th>
                <th>Assigned Staff</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isRealMode && rows.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={9}>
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
                <tr><td className="wm-empty-cell" colSpan={9}>No storage locations match this view.</td></tr>
              )}
              {paginatedRows.map((row) => {
                const productName = resolveShelfProductName(row)
                const qty = resolveShelfQuantity(row, products)
                const hasProduct = productName !== 'No stock assigned' && !(row.status === 'Available' && qty <= 0)
                return (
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
                    {hasProduct ? (
                      <strong>{productName}</strong>
                    ) : (
                      <span className="wm-td-muted">No stock assigned</span>
                    )}
                  </td>
                  <td>
                    {hasProduct || qty > 0 ? (
                      <strong>{qty.toLocaleString()} units</strong>
                    ) : (
                      <span className="wm-td-muted">0 units</span>
                    )}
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
                    <button
                      type="button"
                      className="wm-eye-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        setLocationError('')
                        setDrawerEditStaffOpen(false)
                        setDetailDrawerRow(row)
                      }}
                      title="Shelf details & staff assignment"
                      aria-label={`Actions for ${row.id}`}
                    >
                      <WarehouseIcon name="details" size={16} />
                    </button>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <WarehousePaginationBar
          total={filteredRows.length}
          page={safePage}
          rowsPerPage={rowsPerPage}
          label="locations"
          pageSizeOptions={LOCATION_PAGINATION_ROW_OPTIONS}
          onPageChange={setPage}
          onRowsPerPageChange={(next) => {
            setRowsPerPage(next)
            setPage(1)
          }}
        />

        <div className="wm-info-footnote">
          <WarehouseIcon name="alert" size={14} />
          <span>
            {isRealMode
              ? `Live PostgreSQL storage locations · ${paginatedRows.length} on page (${filteredRows.length} matched of ${totalShelvesDisplay} shelves).`
              : `Representative warehouse data · ${paginatedRows.length} on page (${filteredRows.length} matched of ${totalShelvesDisplay} shelves); totals update dynamically.`}
          </span>
        </div>
      </section>

      {allZonesOpen && (
        <AllZonesModal
          onClose={() => setAllZonesOpen(false)}
          onSelectZone={(z) => {
            setZoneFilter(z.code)
            setPage(1)
          }}
        />
      )}

      {detailDrawerRow && (() => {
        const activeDrawerRow = rows.find((r) => r.id === detailDrawerRow.id) ?? detailDrawerRow
        const productName = resolveShelfProductName(activeDrawerRow)
        const primarySku = activeDrawerRow.productSku || (activeDrawerRow.sku && !activeDrawerRow.sku.startsWith('0 stock') ? activeDrawerRow.sku.split(',')[0].trim() : '')
        const matchedProduct = primarySku ? products.find((p) => p.sku.toUpperCase() === primarySku.toUpperCase()) : undefined
        const qty = resolveShelfQuantity(activeDrawerRow, products) || matchedProduct?.stock || 0
        const hasStockedProduct = productName !== 'No stock assigned' && qty > 0 && !(activeDrawerRow.status === 'Available' && qty <= 0)
        const addedAt = activeDrawerRow.assignedAtUtc || matchedProduct?.addedAt
        const expiryDate = activeDrawerRow.expiryDate || matchedProduct?.expiry
        const unitPrice = activeDrawerRow.unitPrice || matchedProduct?.unitPrice
        const barcode = activeDrawerRow.barcode || matchedProduct?.barcode
        const supplier = activeDrawerRow.supplier || matchedProduct?.manufacturer
        const historyEntries = activeDrawerRow.recentEntries && activeDrawerRow.recentEntries.length > 0
          ? activeDrawerRow.recentEntries
          : primarySku && !isRealMode
          ? loadDemoProductHistoryEntries(primarySku, matchedProduct ? {
              barcode: matchedProduct.barcode,
              name: matchedProduct.name,
              stock: matchedProduct.stock,
              unitPriceLkr: matchedProduct.unitPriceLkr ?? 0,
              expiry: matchedProduct.expiry,
              zone: matchedProduct.zone,
              bin: matchedProduct.bin,
              addedAt: matchedProduct.addedAt,
            } : undefined)
          : []

        return (
        <div
          className="wm-drawer-scrim"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setDrawerEditStaffOpen(false)
              setDetailDrawerRow(null)
            }
          }}
        >
          <aside className="wm-drawer" role="dialog" aria-label="Storage Location Details">
            <div className="wm-drawer-head">
              <div>
                <h3>Shelf {activeDrawerRow.id}</h3>
                <small className="wm-td-muted">{activeDrawerRow.zoneName} · {activeDrawerRow.zoneCategory}</small>
              </div>
              <button
                type="button"
                className="wm-modal-close"
                style={{ position: 'static' }}
                onClick={() => {
                  setDrawerEditStaffOpen(false)
                  setDetailDrawerRow(null)
                }}
              >
                ×
              </button>
            </div>
            <div className="wm-drawer-body">
              <div className="wm-callout-box">
                <div className="wm-callout-row"><span>Location ID</span><strong>{activeDrawerRow.locationCode} ({activeDrawerRow.bin || `Bin ${activeDrawerRow.rack}-${activeDrawerRow.shelf}`})</strong></div>
                <div className="wm-callout-row"><span>Rack / Shelf</span><strong>Rack {activeDrawerRow.rack} · Shelf {activeDrawerRow.shelf}</strong></div>
                <div className="wm-callout-row"><span>Occupancy Status</span><strong>{activeDrawerRow.status}</strong></div>
                <div className="wm-callout-row"><span>Assigned Staff</span><strong>{activeDrawerRow.staff}</strong></div>
                <div className="wm-callout-row"><span>Product</span><strong>{hasStockedProduct ? productName : 'No stock assigned'}</strong></div>
                {hasStockedProduct && primarySku && (
                  <div className="wm-callout-row"><span>SKU</span><strong>{primarySku}</strong></div>
                )}
                {hasStockedProduct && barcode && (
                  <div className="wm-callout-row"><span>Barcode</span><strong>{barcode}</strong></div>
                )}
                {hasStockedProduct && (
                  <div className="wm-callout-row"><span>Quantity</span><strong>{qty.toLocaleString()} units</strong></div>
                )}
                {hasStockedProduct && addedAt && (
                  <div className="wm-callout-row"><span>Added Date &amp; Time</span><strong>{formatWarehouseLocalDateTime(addedAt)}</strong></div>
                )}
                {hasStockedProduct && expiryDate && (
                  <div className="wm-callout-row"><span>Expiry Date</span><strong>{expiryDate}</strong></div>
                )}
                {hasStockedProduct && unitPrice && (
                  <div className="wm-callout-row"><span>Unit Price</span><strong>{unitPrice}</strong></div>
                )}
                {hasStockedProduct && supplier && (
                  <div className="wm-callout-row"><span>Supplier</span><strong>{supplier}</strong></div>
                )}
              </div>

              {drawerEditStaffOpen && (
                <form onSubmit={(e) => { void handleSaveDrawerStaff(e) }} className="wm-form-vertical" style={{ marginTop: '14px' }}>
                  <div className="wm-field">
                    <label>Change Assigned Staff</label>
                    <select
                      className="wm-select"
                      value={editStaff}
                      onChange={(e) => setEditStaff(e.target.value)}
                      required
                    >
                      {Array.from(new Set([...staffAccountOptions, ...(editStaff ? [editStaff] : [])])).map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                  {locationError && (
                    <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
                      {locationError}
                    </p>
                  )}
                  <div className="wm-modal-btn-row">
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline"
                      onClick={() => {
                        setLocationError('')
                        setDrawerEditStaffOpen(false)
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="wm-btn wm-btn--primary"
                      disabled={savingLocation}
                    >
                      {savingLocation ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              )}

              {historyEntries.length > 0 && (
                <div style={{ marginTop: '14px' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }}>Shelf Scan &amp; Stock History</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
                    {historyEntries.map((entry) => (
                      <div key={entry.id} className="wm-callout-box" style={{ padding: '8px 10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                          <strong>{entry.entryType} · {entry.productName}</strong>
                          <span className="wm-td-muted">{formatWarehouseLocalDateTime(entry.recordedAtUtc)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '11.5px', marginTop: '4px' }}>
                          <span>{entry.addedQty >= 0 ? `+${entry.addedQty}` : entry.addedQty} units → Balance {entry.stockAfter} units</span>
                          <span className="wm-td-muted">Staff: {entry.actor}</span>
                        </div>
                        {entry.notes && (
                          <div className="wm-td-muted" style={{ fontSize: '11px', marginTop: '2px' }}>{entry.notes}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!drawerEditStaffOpen && (
                <div className="wm-modal-btn-row">
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline"
                    onClick={() => {
                      setLocationError('')
                      setDrawerEditStaffOpen(false)
                      setDetailDrawerRow(null)
                    }}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="wm-btn wm-btn--primary"
                    onClick={() => {
                      setLocationError('')
                      setEditStaff(activeDrawerRow.staff || staffAccountOptions[0] || 'Kapila Gamage')
                      setDrawerEditStaffOpen(true)
                    }}
                  >
                    Edit Assigned Staff
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
        )
      })()}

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
                  <label>Auto Zone Letter</label>
                  <input
                    className="wm-input"
                    value={`Zone ${newZoneLetter} (ZONE-${newZoneLetter})`}
                    readOnly
                  />
                </div>
                <div className="wm-field">
                  <label>Location ID Range (Auto)</label>
                  <input
                    className="wm-input"
                    value={`${autoStartLocationId} – ${autoEndLocationId} (${autoTotalGeneratedShelves} shelves)`}
                    readOnly
                  />
                </div>
              </div>
              <div className="wm-field">
                <label>Storage Zone Name</label>
                <input
                  className="wm-input"
                  placeholder={`e.g. Spices & Condiments (creates Zone ${newZoneLetter} · ...)`}
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  required
                />
              </div>
              <div className="wm-form-grid-2">
                <div className="wm-field">
                  <label>Total Rack Number</label>
                  <select
                    className="wm-select"
                    value={newTotalRacks}
                    onChange={(e) => setNewTotalRacks(e.target.value)}
                  >
                    {Array.from({ length: 12 }, (_, idx) => String(idx + 1)).map((num) => (
                      <option key={num} value={num}>
                        {num} {num === '1' ? 'Rack' : 'Racks'} (R01{num === '1' ? '' : `–R${num.padStart(2, '0')}`})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="wm-field">
                  <label>Shelves per Rack</label>
                  <select
                    className="wm-select"
                    value={newShelvesPerRack}
                    onChange={(e) => setNewShelvesPerRack(e.target.value)}
                  >
                    {Array.from({ length: 6 }, (_, idx) => String(idx + 1)).map((num) => (
                      <option key={num} value={num}>
                        {num} {num === '1' ? 'Shelf' : 'Shelves'} (S01{num === '1' ? '' : `–S${num.padStart(2, '0')}`})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="wm-form-grid-2">
                <div className="wm-field">
                  <label>Temperature</label>
                  <input
                    className="wm-input"
                    placeholder="e.g. Ambient 22°C, 2°C to 6°C, -18°C"
                    value={newZoneTemperature}
                    onChange={(e) => setNewZoneTemperature(e.target.value)}
                    required
                  />
                </div>
                <div className="wm-field">
                  <label>Assigned Staff</label>
                  <select className="wm-select" value={newLocStaff || staffAccountOptions[0]} onChange={(e) => setNewLocStaff(e.target.value)} required>
                    {staffAccountOptions.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>
              {isRealMode && zones.length === 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                  <span className="wm-td-muted">Initialize standard zones before creating custom zones.</span>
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
                <button type="submit" className="wm-btn wm-btn--primary" disabled={savingLocation}>
                  {savingLocation ? 'Creating...' : `Create Zone ${newZoneLetter} & ${autoTotalGeneratedShelves} Shelves`}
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
