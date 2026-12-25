import { useState, type CSSProperties, type ReactNode } from 'react'
import { useFormSave } from '../hooks/useFormSave'
import type { AdminLocation, AdminLocationService, LocationReview } from '../types/locationTypes'
import { moveFocus } from '../utils/popups'
import { AccessErrors, AdminDialog } from './AccessUI'
import { DetailList } from './AdminPageParts'

export type LocationAction =
  'view' | 'edit' | 'staff' | 'inventory' | 'parent' | 'assign' | 'activation' | 'deactivate'

type LocationMenu = { title: string; actions: [action: LocationAction, label: string][] }

const plannedMenu: LocationMenu = {
  title: 'Planned Facility Actions',
  actions: [
    ['view', 'View Planned Facility'],
    ['edit', 'Edit Planned Details'],
    ['assign', 'Assign Parent Location'],
    ['activation', 'Review Activation'],
  ],
}
const storageMenu: LocationMenu = {
  title: 'Storage Actions',
  actions: [
    ['view', 'View Sub-location Details'],
    ['edit', 'Edit Storage Details'],
    ['inventory', 'View Inventory'],
    ['parent', 'View Parent Branch'],
    ['deactivate', 'Deactivate Sub-location'],
  ],
}
const siteMenu: LocationMenu = {
  title: 'Location Actions',
  actions: [
    ['view', 'View Location Details'],
    ['edit', 'Edit Location'],
    ['staff', 'View Assigned Staff'],
    ['inventory', 'View Inventory'],
    ['deactivate', 'Deactivate Location'],
  ],
}
function menuFor(record: AdminLocation) {
  if (record.status === 'Planned') return plannedMenu
  return record.type === 'Storage' ? storageMenu : siteMenu
}

export function LocationActions({
  record,
  demo,
  position,
  onClose,
  onChoose,
}: {
  record: AdminLocation
  demo: boolean
  position: CSSProperties
  onClose: () => void
  onChoose: (action: LocationAction) => void
}) {
  const menu = menuFor(record)
  return (
    <AdminDialog title={menu.title} onClose={onClose} style={position} className="av-location-menu">
      <div className="av-location-menu-list" onKeyDown={(event) => moveFocus(event, 'wrap')}>
        {menu.actions.map(([action, label]) => (
          <button
            key={action}
            type="button"
            className={action === 'deactivate' ? 'av-location-danger' : ''}
            onClick={() => onChoose(action)}
          >
            {label}
          </button>
        ))}
      </div>
      <button
        className="av-location-menu-close"
        type="button"
        aria-label="Close location actions"
        onClick={onClose}
      >
        ×
      </button>
      {demo && <p>Demo actions only</p>}
    </AdminDialog>
  )
}

export function LocationDetails({
  record,
  records,
  demo,
  onClose,
}: {
  record: AdminLocation
  records: AdminLocation[]
  demo: boolean
  onClose: () => void
}) {
  const parent = records.find((item) => item.id === record.parentId)
  const children = records.filter((item) => item.parentId === record.id)
  return (
    <LocationDialog title="Location Details" record={record} demo={demo} onClose={onClose}>
      <DetailList
        rows={[
          ['Name', record.name],
          ['Code', record.code],
          ['Type', record.type],
          ['Status', record.status],
          ['Parent', parent?.name ?? 'AUREVIX Organization'],
          ['Address', record.address || 'Not provided'],
        ]}
      />
      <h3>Sub-locations</h3>
      <ul>
        {children.map((child) => (
          <li key={child.id}>
            {child.name} · {child.type} · {child.status}
          </li>
        ))}
      </ul>
      {!children.length && <p>No sub-locations.</p>}
    </LocationDialog>
  )
}

const noOtherService =
  'No supported backend service is connected. No staff assignments, stock quantities or transactions are invented.'
const missingFeatures = {
  staff: {
    title: 'Assigned Staff',
    heading: 'Staff assignments unavailable',
    text: noOtherService,
  },
  inventory: {
    title: 'Location Inventory',
    heading: 'Inventory data unavailable',
    text: noOtherService,
  },
  activation: {
    title: 'Review Activation',
    heading: 'Activation review unavailable',
    text: 'Operational activation requires an approved policy and supported backend checks. This action does not activate the facility.',
  },
}
export type MissingLocationFeature = keyof typeof missingFeatures

/** Says openly that the Admin area has no data for this action yet. */
export function LocationFeatureUnavailable({
  feature,
  record,
  demo,
  onClose,
}: {
  feature: MissingLocationFeature
  record: AdminLocation
  demo: boolean
  onClose: () => void
}) {
  const { title, heading, text } = missingFeatures[feature]
  return (
    <LocationDialog title={title} record={record} demo={demo} onClose={onClose}>
      <div className="av-location-unavailable" role="note">
        <h3>{heading}</h3>
        <p>{text}</p>
        <p>No location status was changed.</p>
      </div>
    </LocationDialog>
  )
}

function LocationDialog({
  title,
  record,
  demo,
  onClose,
  children,
}: {
  title: string
  record: AdminLocation
  demo: boolean
  onClose: () => void
  children: ReactNode
}) {
  return (
    <AdminDialog
      title={title}
      subtitle={demo ? `${record.name} · Fictional demo location` : record.name}
      onClose={onClose}
      className="av-location-details"
    >
      {children}
      <button type="button" className="av-access-cancel" onClick={onClose}>
        Close
      </button>
    </AdminDialog>
  )
}

/** Shows what must be checked before a location can be closed. It never closes the location. */
export function LocationDeactivation({
  record,
  service,
  onClose,
}: {
  record: AdminLocation
  service: AdminLocationService
  onClose: () => void
}) {
  const [review, setReview] = useState<LocationReview | null>(null)
  const { errors, saving, save } = useFormSave(
    'Requirements could not be reviewed. No status was changed.',
  )
  const inspect = () => save(async () => setReview(await service.reviewDeactivation(record.id)))
  return (
    <AdminDialog
      title={review ? 'Deactivation Requirements' : 'Deactivate this location?'}
      onClose={onClose}
      className="av-location-deactivation"
    >
      <p className="av-location-deactivate-copy">
        This requires reviewing active stock, open requests
        <br className="av-location-wide-break" /> and assigned staff before deactivation.
      </p>
      <p className="av-dashboard-sr-only">{record.name}</p>
      <AccessErrors errors={errors} title="The review could not be loaded" />
      {review && (
        <div className="av-location-review" role="status">
          <ul>
            {review.checks.map((check) => (
              <li key={check.label}>
                <strong>{check.label}</strong>
                <span>{check.state}</span>
              </li>
            ))}
          </ul>
          <p>{review.message}</p>
        </div>
      )}
      <div className="av-access-dialog-actions">
        <button type="button" className="av-access-cancel" onClick={onClose}>
          {review ? 'Close' : 'Cancel'}
        </button>
        {!review && (
          <button
            type="button"
            className="av-location-review-button"
            disabled={saving}
            onClick={() => void inspect()}
          >
            {saving ? 'Reviewing…' : 'Review Requirements'}
          </button>
        )}
      </div>
      <p className="av-location-review-note">
        {service.mode === 'demo'
          ? 'Demonstration only — no location is deactivated.'
          : 'This is a review only — no location is deactivated.'}
      </p>
    </AdminDialog>
  )
}
