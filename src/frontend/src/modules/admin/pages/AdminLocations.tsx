import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AdminLocation, AdminLocationService } from '../types/locationTypes'
import { locationCounts } from '../utils/locations'
import { AdminIcon } from '../components/AdminIcon'
import { LocationForm } from '../components/LocationForm'
import {
  LocationActions,
  LocationDeactivation,
  LocationDetails,
  type LocationAction,
} from '../components/LocationDialogs'
import '../styles/locations.css'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; records: AdminLocation[] }
type Dialog = { action: LocationAction | 'add' | 'menu'; id?: string; position?: CSSProperties }

function StructureNodes({
  records,
  parentId = '',
}: {
  records: AdminLocation[]
  parentId?: string
}) {
  const children = records.filter(
    (record) => record.parentId === parentId && record.status === 'Active',
  )
  return (
    <ul>
      {children.map((record) => {
        const subLocations = records.filter(
          (child) => child.parentId === record.id && child.status === 'Active',
        )
        const purpose =
          record.description === 'Company operations'
            ? 'HQ'
            : record.type === 'Warehouse'
              ? 'Distribution'
              : record.type === 'Storage'
                ? 'Sub-location'
                : 'Retail'
        const summary = subLocations.length
          ? `${subLocations.map((child) => child.name).join(', ')} ↳`
          : purpose
        return (
          <li key={record.id}>
            <div className="av-location-node">
              <strong>{record.name}</strong>
              <span>
                {record.status} · {summary}
              </span>
            </div>
            {subLocations.length > 0 && <StructureNodes records={records} parentId={record.id} />}
          </li>
        )
      })}
    </ul>
  )
}
function LocationRow({
  record,
  records,
  theme,
  dialog,
  onOpen,
}: {
  record: AdminLocation
  records: AdminLocation[]
  theme: DashboardTheme
  dialog: Dialog | null
  onOpen: (dialog: Dialog, trigger: HTMLButtonElement) => void
}) {
  const parent = records.find((item) => item.id === record.parentId)
  const description =
    record.status === 'Planned'
      ? 'Planned facility · Not active'
      : record.type === 'Storage'
        ? `Sub-location of ${parent?.name ?? 'unassigned branch'}`
        : record.type === 'Warehouse'
          ? record.description || `${record.code} · Warehouse`
          : `${record.code} · ${record.description || 'Branch'}${records.some((child) => child.type === 'Storage' && child.parentId === record.id) ? ' · Storage' : ''}`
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
        <p>{description}</p>
      </div>
      <span
        className={`av-location-badge av-location-badge--${record.status === 'Planned' ? 'planned' : record.type === 'Storage' ? 'storage' : 'active'}`}
      >
        {record.status === 'Planned'
          ? 'Planned'
          : record.type === 'Storage'
            ? 'Sub-location'
            : 'Active'}
      </span>
      <button
        type="button"
        className="av-location-trigger"
        aria-label={`Actions for ${record.name}`}
        aria-haspopup="dialog"
        aria-expanded={dialog?.action === 'menu' && dialog.id === record.id}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          onOpen(
            {
              action: 'menu',
              id: record.id,
              position: {
                left: Math.max(16, Math.min(rect.right - 285, innerWidth - 301)),
                top: Math.max(16, Math.min(rect.bottom + 6, innerHeight - 364)),
              },
            },
            event.currentTarget,
          )
        }}
      >
        ⋯
      </button>
    </li>
  )
}
export function AdminLocations({
  service,
  theme,
}: {
  service: AdminLocationService
  theme: DashboardTheme
}) {
  const [state, setState] = useState<State>({ status: 'loading' }),
    [attempt, setAttempt] = useState(0)
  const [dialog, setDialog] = useState<Dialog | null>(null),
    [message, setMessage] = useState('')
  const origin = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    let active = true
    service
      .getLocations()
      .then((records) => {
        if (active) setState({ status: 'ready', records })
      })
      .catch((error) => {
        if (active)
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Locations are unavailable. No changes were saved.',
          })
      })
    return () => {
      active = false
    }
  }, [service, attempt])
  const open = (next: Dialog, trigger: HTMLButtonElement) => {
    trigger.focus()
    origin.current = trigger
    setDialog(next)
  }
  const close = () => {
    setDialog(null)
    requestAnimationFrame(
      () => origin.current?.isConnected && origin.current.focus({ preventScroll: true }),
    )
  }
  const saved = async () => {
    setState({ status: 'ready', records: await service.getLocations() })
    setMessage(
      service.mode === 'demo'
        ? 'Fictional demo location saved in memory. No backend, stock, requests or staff assignments were changed.'
        : 'Location changes were saved to the live catalog.',
    )
  }
  const records = state.status === 'ready' ? state.records : null,
    record = records?.find((item) => item.id === dialog?.id)
  const counts = records ? locationCounts(records) : null
  const choose = (action: LocationAction) => {
    if (action === 'parent' && record) setDialog({ action: 'view', id: record.parentId })
    else setDialog((previous) => previous && { ...previous, action })
  }
  const row = (item: AdminLocation) => (
    <LocationRow
      key={item.id}
      record={item}
      records={records!}
      theme={theme}
      dialog={dialog}
      onOpen={open}
    />
  )
  return (
    <main
      className="av-admin-content av-location-content"
      id="admin-dashboard-content"
      tabIndex={-1}
    >
      <div className="av-access-eyebrow-row">
        <p className="av-admin-eyebrow">ADMINISTRATION / A06</p>
        <span className="av-access-demo-label">
          {service.mode === 'demo'
            ? 'DEMO · Fictional locations · Changes stay in memory'
            : 'REAL MODE · Live location records'}
        </span>
      </div>
      <div className="av-access-title-row">
        <div>
          <h1>Branches &amp; Warehouses</h1>
          <p>Manage company locations and inventory facilities</p>
        </div>
        <div className="av-access-heading-actions">
          <button
            type="button"
            className="av-access-primary"
            disabled={!records}
            onClick={(event) => open({ action: 'add' }, event.currentTarget)}
          >
            Add Location
            <AdminIcon name="forwardArrow" theme={theme} />
          </button>
        </div>
      </div>
      {state.status === 'loading' && (
        <p className="av-admin-load-state" role="status">
          Loading locations…
        </p>
      )}
      {state.status === 'error' && (
        <div className="av-admin-load-state" role="alert">
          <h2>Branches &amp; Warehouses unavailable</h2>
          <p>{state.message}</p>
          <button
            type="button"
            onClick={() => {
              setState({ status: 'loading' })
              setAttempt((value) => value + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
      {records && counts && (
        <>
          <section className="av-location-structure" aria-labelledby="admin-company-structure">
            <div className="av-location-structure-heading">
              <AdminIcon name="locationStructure" theme={theme} />
              <div>
                <h2 id="admin-company-structure">AUREVIX Company Structure</h2>
                <p>
                  {counts.activeLocations} active locations ·{' '}
                  {records.find((item) => item.id === 'demo-storage')?.name === 'Branch Storage' &&
                  records.find((item) => item.id === 'demo-storage')?.parentId === 'demo-branch-01'
                    ? 'Branch Storage is a sub-location of Branch 01.'
                    : 'Storage sub-locations are excluded from independent facility counts.'}
                </p>
              </div>
            </div>
            <div className="av-location-hierarchy" aria-label="Active location hierarchy">
              <div className="av-location-organization">
                <strong>AUREVIX Organization</strong>
                <span>HQ • Inventory Network</span>
              </div>
              <StructureNodes records={records} />
            </div>
          </section>
          <div className="av-location-directories">
            <section className="av-location-directory" aria-labelledby="admin-branches-title">
              <header>
                <h2 id="admin-branches-title">Branches</h2>
                <span className="av-location-count">
                  {counts.branches} Active {counts.branches === 1 ? 'Branch' : 'Branches'}
                </span>
              </header>
              <ul className="av-location-list" aria-label="Active branches">
                {records
                  .filter((item) => item.type === 'Branch' && item.status === 'Active')
                  .map(row)}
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
                {records
                  .filter((item) => item.type !== 'Branch' && item.status === 'Active')
                  .map(row)}
              </ul>
              <section className="av-location-planned" aria-labelledby="admin-planned-title">
                <h3 id="admin-planned-title">PLANNED FACILITIES</h3>
                <ul aria-label="Planned facilities">
                  {records.filter((item) => item.status === 'Planned').map(row)}
                </ul>
                {!records.some((item) => item.status === 'Planned') && (
                  <p>No planned facilities.</p>
                )}
              </section>
            </section>
          </div>
        </>
      )}
      {records && dialog && (
        <>
          {(dialog.action === 'add' ||
            (record && (dialog.action === 'edit' || dialog.action === 'assign'))) && (
            <LocationForm
              key={`${dialog.action}-${dialog.id}`}
              record={record}
              records={records}
              service={service}
              theme={theme}
              parentOnly={dialog.action === 'assign'}
              onClose={close}
              onSaved={saved}
            />
          )}
          {record && dialog.action === 'menu' && (
            <LocationActions
              record={record}
              position={dialog.position ?? {}}
              onClose={close}
              onChoose={choose}
            />
          )}
          {record && ['view', 'staff', 'inventory', 'activation'].includes(dialog.action) && (
            <LocationDetails
              key={`${dialog.action}-${record.id}`}
              record={record}
              records={records}
              action={dialog.action as 'view' | 'staff' | 'inventory' | 'activation'}
              onClose={close}
            />
          )}
          {record && dialog.action === 'deactivate' && (
            <LocationDeactivation record={record} service={service} onClose={close} />
          )}
        </>
      )}
      <div className="av-access-feedback" role="status" aria-live="polite">
        {message && (
          <>
            <span>{message}</span>
            <button
              type="button"
              aria-label="Dismiss location feedback"
              onClick={() => setMessage('')}
            >
              ×
            </button>
          </>
        )}
      </div>
    </main>
  )
}
