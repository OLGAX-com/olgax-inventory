import { demoZoneCards } from '../../data/demo/zones'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

const zoneTextColours = {
  green: 'var(--ws-green)',
  red: 'var(--ws-red, #dc2626)',
  blue: 'var(--ws-primary)',
  amber: 'var(--ws-amber)',
}

export function ZoneOverview() {
  const { zones, isRealMode } = useWarehouseStaff()
  if (!isRealMode) {
    return (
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
          {demoZoneCards.map((zone) => (
            <div key={zone.name} className={`ws-zone-card ws-zone-card--${zone.colour}`}>
              <div className="ws-zone-card-head">
                <span className="ws-zone-emoji">{zone.emoji}</span>
                <strong>{zone.name}</strong>
              </div>
              <p>{zone.detail}</p>
              <small style={{ color: zoneTextColours[zone.colour] }}>{zone.bins}</small>
            </div>
          ))}
        </div>
      </WarehouseStaffPanel>
    )
  }
  return (
    <WarehouseStaffPanel
      title="Warehouse zone location overview"
      description="Storage zones and shelf availability"
    >
      <div className="ws-zone-grid">
        {!zones.length && <p>No zones recorded.</p>}
        {zones.map((zone) => (
          <div key={zone.id} className="ws-zone-card ws-zone-card--green">
            <div className="ws-zone-card-head">
              <span className="ws-zone-emoji">{zone.emoji}</span>
              <strong>{zone.name}</strong>
            </div>
            <p>{zone.description || zone.category}</p>
            <small>
              {zone.aisles} · {zone.availableShelves} of {zone.totalShelves} shelves available ·{' '}
              {zone.status}
            </small>
          </div>
        ))}
      </div>
    </WarehouseStaffPanel>
  )
}
