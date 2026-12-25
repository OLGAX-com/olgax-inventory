import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AdminLocation } from '../types/locationTypes'
import {
  isActive,
  locationBadge,
  locationCounts,
  locationDescription,
  locationPurpose,
  storageNote,
} from '../utils/locations'
import { AdminIcon } from './AdminIcon'

/** The tree of active locations below the organization. */
export function CompanyStructure({
  records,
  theme,
}: {
  records: AdminLocation[]
  theme: DashboardTheme
}) {
  return (
    <section className="av-location-structure" aria-labelledby="admin-company-structure">
      <div className="av-location-structure-heading">
        <AdminIcon name="locationStructure" theme={theme} />
        <div>
          <h2 id="admin-company-structure">AUREVIX Company Structure</h2>
          <p>
            {locationCounts(records).activeLocations} active locations · {storageNote(records)}
          </p>
        </div>
      </div>
      <div className="av-location-hierarchy" aria-label="Active location hierarchy">
        <div className="av-location-organization">
          <strong>AUREVIX Organization</strong>
          <span>HQ • Inventory Network</span>
        </div>
        <StructureNodes records={records} parentId="" />
      </div>
    </section>
  )
}

function StructureNodes({ records, parentId }: { records: AdminLocation[]; parentId: string }) {
  const childrenOf = (id: string) =>
    records.filter((record) => record.parentId === id && isActive(record))
  return (
    <ul>
      {childrenOf(parentId).map((record) => {
        const children = childrenOf(record.id)
        const names = children.map((child) => child.name).join(', ')
        return (
          <li key={record.id}>
            <div className="av-location-node">
              <strong>{record.name}</strong>
              <span>
                {record.status} · {names ? `${names} ↳` : locationPurpose(record)}
              </span>
            </div>
            {children.length > 0 && <StructureNodes records={records} parentId={record.id} />}
          </li>
        )
      })}
    </ul>
  )
}

export function LocationDirectories({
  records,
  theme,
  openMenuId,
  onMenu,
}: {
  records: AdminLocation[]
  theme: DashboardTheme
  openMenuId?: string
  onMenu: (record: AdminLocation, button: HTMLButtonElement) => void
}) {
  const counts = locationCounts(records)
  const active = records.filter(isActive)
  const planned = records.filter((record) => record.status === 'Planned')
  const row = (record: AdminLocation) => (
    <LocationRow
      key={record.id}
      record={record}
      records={records}
      theme={theme}
      menuOpen={openMenuId === record.id}
      onMenu={onMenu}
    />
  )
  return (
    <div className="av-location-directories">
      <section className="av-location-directory" aria-labelledby="admin-branches-title">
        <header>
          <h2 id="admin-branches-title">Branches</h2>
          <span className="av-location-count">
            {counts.branches} Active {counts.branches === 1 ? 'Branch' : 'Branches'}
          </span>
        </header>
        <ul className="av-location-list" aria-label="Active branches">
          {active.filter((record) => record.type === 'Branch').map(row)}
        </ul>
      </section>
      <section
        className="av-location-directory av-location-warehouses"
        aria-labelledby="admin-warehouses-title"
      >
        <header>
          <h2 id="admin-warehouses-title">Warehouse &amp; Storage</h2>
          <span className="av-location-count">
            {counts.warehouses} Active {counts.warehouses === 1 ? 'Warehouse' : 'Warehouses'}
          </span>
        </header>
        <ul className="av-location-list" aria-label="Active warehouses and storage">
          {active.filter((record) => record.type !== 'Branch').map(row)}
        </ul>
        <section className="av-location-planned" aria-labelledby="admin-planned-title">
          <h3 id="admin-planned-title">PLANNED FACILITIES</h3>
          <ul aria-label="Planned facilities">{planned.map(row)}</ul>
          {!planned.length && <p>No planned facilities.</p>}
        </section>
      </section>
    </div>
  )
}

function LocationRow({
  record,
  records,
  theme,
  menuOpen,
  onMenu,
}: {
  record: AdminLocation
  records: AdminLocation[]
  theme: DashboardTheme
  menuOpen: boolean
  onMenu: (record: AdminLocation, button: HTMLButtonElement) => void
}) {
  const badge = locationBadge(record)
  return (
    <li className="av-location-row" data-location-id={record.id}>
      <span className="av-location-icon-tile">
        <AdminIcon
          name={record.type === 'Branch' ? 'locationBranch' : 'locationWarehouse'}
          theme={theme}
        />
      </span>
      <div className="av-location-row-copy">
        <strong>{record.name}</strong>
        <p>{locationDescription(record, records)}</p>
      </div>
      <span className={`av-location-badge av-location-badge--${badge.style}`}>{badge.label}</span>
      <button
        type="button"
        className="av-location-trigger"
        aria-label={`Actions for ${record.name}`}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        onClick={(event) => onMenu(record, event.currentTarget)}
      >
        ⋯
      </button>
    </li>
  )
}
