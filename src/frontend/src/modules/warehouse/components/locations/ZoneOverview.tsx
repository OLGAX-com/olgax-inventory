import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import type { WarehouseShelfRow } from '../../types/warehouseTypes'
import type { ShelfFilters } from './shelfFilter'
import { useWarehouseSetup } from './useWarehouseSetup'

export function ZoneOverview({
  zoneOverviewCards,
  activeZones,
  setup,
  rows,
  setAllZonesOpen,
  changeFilters,
}: {
  zoneOverviewCards: {
    total: number
    occupied: number
    available: number
    code: string
    label: string
    icon: string
    title: string
    storage: string
  }[]
  activeZones: number
  setup: ReturnType<typeof useWarehouseSetup>
  rows: WarehouseShelfRow[]
  setAllZonesOpen: Dispatch<SetStateAction<boolean>>
  changeFilters: (changes: Partial<ShelfFilters>) => void
}) {
  const { isRealMode, zones } = useWarehouse()

  return (
    <div>
      <div className="wm-card-head" style={{ marginBottom: '12px', alignItems: 'center' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Storage Zone Overview</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span className="wm-td-muted">
            {zoneOverviewCards.length} of {activeZones} zones ·{' '}
            {isRealMode ? 'Live PostgreSQL shelf counts' : 'Dynamic shelf counts'}
          </span>
          {isRealMode && zones.length > 0 && zones.length < 10 && (
            <button
              type="button"
              className="wm-btn wm-btn--primary wm-btn--sm"
              disabled={setup.initializingZones}
              onClick={() => {
                void setup.handleInitializeZones()
              }}
            >
              {setup.initializingZones ? 'Initializing…' : 'Initialize Zones A–J'}
            </button>
          )}
          {isRealMode && rows.length === 0 && (
            <button
              type="button"
              className="wm-btn wm-btn--primary wm-btn--sm"
              disabled={setup.initializingCatalog}
              onClick={() => {
                void setup.handleInitializeCatalog()
              }}
            >
              {setup.initializingCatalog ? 'Populating…' : 'Populate Zone Products & Shelves'}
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
        <div
          className="wm-card"
          style={{
            padding: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <strong>No storage zones configured in PostgreSQL yet</strong>
            <p className="wm-td-muted" style={{ margin: '4px 0 0' }}>
              Initialize the 10 standard warehouse storage zones (Zones A–J) to start adding shelf
              locations.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            disabled={setup.initializingZones}
            onClick={() => {
              void setup.handleInitializeZones()
            }}
          >
            {setup.initializingZones ? 'Initializing…' : 'Initialize Storage Zones (A–J)'}
          </button>
        </div>
      ) : (
        <div className="wm-zone-overview-grid">
          {zoneOverviewCards.map((z) => (
            <button
              key={z.code}
              type="button"
              className="wm-zone-mini-card"
              onClick={() => changeFilters({ zone: z.code })}
            >
              <span className="wm-zone-mini-title">
                {z.icon} {z.label}
              </span>
              <div>
                <div className="wm-zone-mini-cat">{z.title}</div>
                <div className="wm-zone-mini-sub">{z.storage}</div>
              </div>
              <div
                style={{
                  fontSize: '9.5px',
                  fontWeight: 700,
                  color: 'var(--wm-text-muted)',
                  letterSpacing: '0.04em',
                }}
              >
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
  )
}
