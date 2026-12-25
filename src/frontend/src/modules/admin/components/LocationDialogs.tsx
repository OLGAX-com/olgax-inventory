import { useState, type CSSProperties } from 'react'
import type { AdminLocation, AdminLocationService, LocationReview } from '../types/locationTypes'
import { AccessErrors, AdminDialog } from './AccessUI'

export type LocationAction =
  | 'view'
  | 'edit'
  | 'staff'
  | 'inventory'
  | 'parent'
  | 'assign'
  | 'activation'
  | 'deactivate'
export function LocationActions({
  record,
  position,
  onClose,
  onChoose,
}: {
  record: AdminLocation
  position: CSSProperties
  onClose: () => void
  onChoose: (action: LocationAction) => void
}) {
  const planned = record.status === 'Planned',
    storage = record.type === 'Storage'
  const actions: [LocationAction, string][] = planned
    ? [
        ['view', 'View Planned Facility'],
        ['edit', 'Edit Planned Details'],
        ['assign', 'Assign Parent Location'],
        ['activation', 'Review Activation'],
      ]
    : storage
      ? [
          ['view', 'View Sub-location Details'],
          ['edit', 'Edit Storage Details'],
          ['inventory', 'View Inventory'],
          ['parent', 'View Parent Branch'],
          ['deactivate', 'Deactivate Sub-location'],
        ]
      : [
          ['view', 'View Location Details'],
          ['edit', 'Edit Location'],
          ['staff', 'View Assigned Staff'],
          ['inventory', 'View Inventory'],
          ['deactivate', 'Deactivate Location'],
        ]
  return (
    <AdminDialog
      title={
        planned ? 'Planned Facility Actions' : storage ? 'Storage Actions' : 'Location Actions'
      }
      onClose={onClose}
      style={position}
      className="av-location-menu"
    >
      <div
        className="av-location-menu-list"
        onKeyDown={(event) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
          const buttons = [...event.currentTarget.querySelectorAll('button')],
            current = buttons.indexOf(document.activeElement as HTMLButtonElement)
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
          event.preventDefault()
          buttons[next]?.focus()
        }}
      >
        {actions.map(([action, label]) => (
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
      <p>Demo actions only</p>
    </AdminDialog>
  )
}

export function LocationDetails({
  record,
  records,
  action,
  onClose,
}: {
  record: AdminLocation
  records: AdminLocation[]
  action: 'view' | 'staff' | 'inventory' | 'activation'
  onClose: () => void
}) {
  const related = action !== 'view'
  const title =
    action === 'staff'
      ? 'Assigned Staff'
      : action === 'inventory'
        ? 'Location Inventory'
        : action === 'activation'
          ? 'Review Activation'
          : 'Location Details'
  return (
    <AdminDialog
      title={title}
      subtitle={`${record.name} · Fictional demo location`}
      onClose={onClose}
      className="av-location-details"
    >
      {related ? (
        <div className="av-location-unavailable" role="note">
          <h3>
            {action === 'activation'
              ? 'Activation review unavailable'
              : `${action === 'staff' ? 'Staff assignments' : 'Inventory data'} unavailable`}
          </h3>
          <p>
            {action === 'activation'
              ? 'Operational activation requires an approved policy and supported backend checks. This action does not activate the facility.'
              : 'No supported backend service is connected. No staff assignments, stock quantities or transactions are invented.'}
          </p>
          <p>No location status was changed.</p>
        </div>
      ) : (
        <>
          <dl>
            {[
              ['Name', record.name],
              ['Code', record.code],
              ['Type', record.type],
              ['Status', record.status],
              [
                'Parent',
                records.find((parent) => parent.id === record.parentId)?.name ??
                  'AUREVIX Organization',
              ],
              ['Address', record.address || 'Not provided'],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h3>Sub-locations</h3>
          <ul>
            {records
              .filter((child) => child.parentId === record.id)
              .map((child) => (
                <li key={child.id}>
                  {child.name} · {child.type} · {child.status}
                </li>
              ))}
          </ul>
          {!records.some((child) => child.parentId === record.id) && <p>No demo sub-locations.</p>}
        </>
      )}
      <button type="button" className="av-access-cancel" onClick={onClose}>
        Close
      </button>
    </AdminDialog>
  )
}

export function LocationDeactivation({
  record,
  service,
  onClose,
}: {
  record: AdminLocation
  service: AdminLocationService
  onClose: () => void
}) {
  const [review, setReview] = useState<LocationReview | null>(null),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [loading, setLoading] = useState(false)
  const inspect = async () => {
    setLoading(true)
    try {
      setReview(await service.reviewDeactivation(record.id))
    } catch (error) {
      setErrors({
        review:
          error instanceof Error
            ? error.message
            : 'Requirements could not be reviewed. No status was changed.',
      })
    } finally {
      setLoading(false)
    }
  }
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
      <AccessErrors errors={errors} />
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
            disabled={loading}
            onClick={inspect}
          >
            {loading ? 'Reviewing…' : 'Review Requirements'}
          </button>
        )}
      </div>
      <p className="av-location-review-note">Demonstration only — no location is deactivated.</p>
    </AdminDialog>
  )
}
