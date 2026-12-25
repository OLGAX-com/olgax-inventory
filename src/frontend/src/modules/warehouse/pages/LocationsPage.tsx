import { useMemo, useState } from 'react'
import { AddLocationModal } from '../components/locations/AddLocationModal'
import { EditShelfModal } from '../components/locations/EditShelfModal'
import { RelocationModal } from '../components/locations/RelocationModal'
import { ShelfDetailsDrawer } from '../components/locations/ShelfDetailsDrawer'
import type { ShelfFilters } from '../components/locations/shelfFilter'
import { filterShelves, noShelfFilters, zoneShelfTotals } from '../components/locations/shelfFilter'
import { ShelfFilterFields } from '../components/locations/ShelfFilterFields'
import { ShelfTable } from '../components/locations/ShelfTable'
import { useAddLocationForm } from '../components/locations/useAddLocationForm'
import { useEditShelfForm } from '../components/locations/useEditShelfForm'
import { useRelocationForm } from '../components/locations/useRelocationForm'
import { useWarehouseSetup } from '../components/locations/useWarehouseSetup'
import { ZoneOverview } from '../components/locations/ZoneOverview'
import { MetricCard } from '../components/MetricCard'
import { PageBreadcrumb } from '../components/PageBreadcrumb'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { AllZonesModal, WarehouseConfirmModal } from '../components/WarehousePopups'
import { useWarehouse } from '../data/warehouseStore'
import type { PageNotice, WarehouseShelfRow } from '../types/warehouseTypes'

export function LocationsPage() {
  const {
    zones,
    shelfLocations: rows,
    products,
    assignableStaff = [],
    addShelfLocation,
    updateShelfLocation,
    createRelocationTask,
    initializeZones,
    initializeLocationCatalog,
    isRealMode,
    realSummary,
    refreshWarehouse,
  } = useWarehouse()

  const [filters, setFilters] = useState(noShelfFilters)
  const changeFilters = (changes: Partial<ShelfFilters>) =>
    setFilters((current) => ({ ...current, ...changes }))
  const resetFilters = () => setFilters(noShelfFilters)
  const filteredRows = useMemo(() => filterShelves(rows, filters), [rows, filters])

  const [allZonesOpen, setAllZonesOpen] = useState(false)
  const [selectedRow, setSelectedRow] = useState<WarehouseShelfRow | null>(rows[0] ?? null)
  const [detailDrawerRow, setDetailDrawerRow] = useState<WarehouseShelfRow | null>(null)
  const [savingLocation, setSavingLocation] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [notice, setNotice] = useState<PageNotice | null>(null)

  const setup = useWarehouseSetup({
    setLocationError,
    initializeZones,
    setNotice,
    initializeLocationCatalog,
  })

  const addForm = useAddLocationForm({
    isRealMode,
    zones,
    setLocationError,
    setSavingLocation,
    addShelfLocation,
    setNotice,
  })

  const editForm = useEditShelfForm({
    setLocationError,
    setSavingLocation,
    updateShelfLocation,
    setNotice,
  })

  const relocation = useRelocationForm({
    products,
    rows,
    assignableStaff,
    setLocationError,
    createRelocationTask,
    setNotice,
  })

  const countShelves = (status: WarehouseShelfRow['status']) =>
    rows.filter((row) => row.status === status).length
  const totalShelves = realSummary?.totalShelves ?? rows.length
  const occupiedShelves = realSummary?.occupiedShelves ?? countShelves('Occupied')
  const availableShelves = realSummary?.availableShelves ?? countShelves('Available')
  const activeZones = realSummary?.activeZones ?? zones.length
  const occupancyPct = totalShelves > 0 ? Math.round((occupiedShelves / totalShelves) * 100) : 0
  const zoneOverviewCards = zones.slice(0, 5).map((z) => {
    return {
      code: z.code,
      label: z.name.split('·')[0].trim() || z.code,
      icon: z.emoji || '📦',
      title: z.name.split('·')[1]?.trim() || z.name,
      storage: z.category,
      ...zoneShelfTotals(z, rows),
    }
  })

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <PageBreadcrumb />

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
            className="wm-btn wm-btn--outline"
            disabled={isRealMode && (!products.length || !rows.length || !assignableStaff.length)}
            onClick={relocation.open}
          >
            Assign Relocation
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => {
              setLocationError('')
              addForm.setIsOpen(true)
            }}
          >
            <WarehouseIcon name="arrowUpRight" size={16} />
            <span>Add New Location</span>
          </button>
        </div>
      </div>

      <div className="wm-metrics-grid">
        <MetricCard
          tone="blue"
          title="Total Shelves"
          value={totalShelves}
          foot={<>Across all {activeZones} storage zones</>}
          image="/figma-assets/warehouse/kpi-total-skus.svg"
        />

        <MetricCard
          tone="green"
          title="Occupied Shelves"
          value={occupiedShelves}
          foot={<>Stock physically present · {occupancyPct}% occupancy</>}
          icon="box"
        />

        <MetricCard
          tone="green"
          title="Available Shelves"
          value={availableShelves}
          foot="Usable shelves with zero stock"
          icon="box"
        />

        <MetricCard
          tone="blue"
          title="Active Storage Zones"
          value={activeZones}
          foot={<>Zones A–J · {activeZones} product categories</>}
          icon="locations"
        />
      </div>

      {/* Storage Zone Overview (5 Cards + See all zones ->) */}
      <ZoneOverview
        zoneOverviewCards={zoneOverviewCards}
        activeZones={activeZones}
        setup={setup}
        rows={rows}
        setAllZonesOpen={setAllZonesOpen}
        changeFilters={changeFilters}
      />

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

        <ShelfFilterFields filters={filters} changeFilters={changeFilters} rows={rows} />

        <div className="wm-status-strip">
          <div
            style={{
              display: 'flex',
              gap: '8px',
              fontSize: '11.5px',
              color: 'var(--wm-text-muted)',
            }}
          >
            {['All', 'Occupied', 'Available'].map((st) => (
              <button
                key={st}
                type="button"
                className={filters.status === st ? 'wm-text-primary' : ''}
                style={{ fontWeight: filters.status === st ? 700 : 500 }}
                onClick={() => changeFilters({ status: st })}
              >
                {st}
              </button>
            ))}
          </div>
          <button type="button" className="wm-link-btn" onClick={resetFilters}>
            ↻ Reset filters
          </button>
        </div>

        <ShelfTable
          rows={rows}
          setup={setup}
          filteredRows={filteredRows}
          selectedRow={selectedRow}
          setSelectedRow={setSelectedRow}
          setDetailDrawerRow={setDetailDrawerRow}
          editForm={editForm}
        />

        <div className="wm-info-footnote">
          <WarehouseIcon name="alert" size={14} />
          <span>
            {isRealMode
              ? `Live PostgreSQL storage locations · ${filteredRows.length} of ${totalShelves} shelf locations shown.`
              : `Representative warehouse data · ${filteredRows.length} of ${totalShelves} shelf locations shown; totals update dynamically.`}
          </span>
        </div>
      </section>

      {allZonesOpen && (
        <AllZonesModal
          onClose={() => setAllZonesOpen(false)}
          onSelectZone={(z) => changeFilters({ zone: z.code })}
        />
      )}

      {detailDrawerRow && (
        <ShelfDetailsDrawer
          setDetailDrawerRow={setDetailDrawerRow}
          detailDrawerRow={detailDrawerRow}
          editForm={editForm}
        />
      )}

      {addForm.isOpen && (
        <AddLocationModal
          addForm={addForm}
          setup={setup}
          locationError={locationError}
          savingLocation={savingLocation}
        />
      )}

      {editForm.row && (
        <EditShelfModal
          editForm={editForm}
          locationError={locationError}
          savingLocation={savingLocation}
        />
      )}

      {relocation.isOpen && (
        <RelocationModal
          relocation={relocation}
          rows={rows}
          assignableStaff={assignableStaff}
          locationError={locationError}
        />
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
