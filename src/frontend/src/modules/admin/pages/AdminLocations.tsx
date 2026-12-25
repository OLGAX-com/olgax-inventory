import { useState, type CSSProperties } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AdminIcon } from '../components/AdminIcon'
import {
  LoadingMessage,
  LoadProblem,
  PageEyebrow,
  PageFeedback,
} from '../components/AdminPageParts'
import {
  LocationActions,
  LocationDeactivation,
  LocationDetails,
  LocationFeatureUnavailable,
  type LocationAction,
} from '../components/LocationDialogs'
import { LocationForm } from '../components/LocationForm'
import { CompanyStructure, LocationDirectories } from '../components/LocationLists'
import { useAdminData } from '../hooks/useAdminData'
import { useDialogFocus } from '../hooks/useDialogFocus'
import type { AdminLocationService } from '../types/locationTypes'
import { popupPosition } from '../utils/popups'
import '../styles/locations.css'

type Dialog =
  | { action: 'add' }
  | { action: 'menu'; id: string; position: CSSProperties }
  | { action: LocationAction; id: string }

/** Branches, warehouses and storage of the company. */
export function AdminLocations({
  service,
  theme,
}: {
  service: AdminLocationService
  theme: DashboardTheme
}) {
  const {
    state,
    data: records,
    reload,
    retry,
  } = useAdminData(service.getLocations, 'Locations are unavailable. No changes were saved.')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [message, setMessage] = useState('')
  const focus = useDialogFocus()
  const demo = service.mode === 'demo'

  const open = (next: Dialog, trigger: HTMLButtonElement) => {
    focus.remember(trigger)
    setDialog(next)
  }
  const close = () => {
    setDialog(null)
    focus.restore()
  }
  const showSaved = async () => {
    await reload()
    setMessage(
      demo
        ? 'Fictional demo location saved in memory. No backend, stock, requests or staff assignments were changed.'
        : 'Location changes were saved to the live catalog.',
    )
  }

  function currentDialog() {
    if (!records || !dialog) return null
    const form = { records, service, theme, onClose: close, onSaved: showSaved }
    if (dialog.action === 'add') return <LocationForm {...form} />
    const record = records.find((item) => item.id === dialog.id)
    if (!record) return null
    switch (dialog.action) {
      case 'menu':
        return (
          <LocationActions
            record={record}
            demo={demo}
            position={dialog.position}
            onClose={close}
            onChoose={(action) =>
              setDialog(
                action === 'parent'
                  ? { action: 'view', id: record.parentId }
                  : { action, id: record.id },
              )
            }
          />
        )
      case 'edit':
      case 'assign':
        return (
          <LocationForm
            key={`${dialog.action}-${record.id}`}
            {...form}
            record={record}
            parentOnly={dialog.action === 'assign'}
          />
        )
      case 'staff':
      case 'inventory':
      case 'activation':
        return (
          <LocationFeatureUnavailable
            feature={dialog.action}
            record={record}
            demo={demo}
            onClose={close}
          />
        )
      case 'deactivate':
        return <LocationDeactivation record={record} service={service} onClose={close} />
      default:
        return (
          <LocationDetails
            key={record.id}
            record={record}
            records={records}
            demo={demo}
            onClose={close}
          />
        )
    }
  }

  return (
    <main
      className="av-admin-content av-location-content"
      id="admin-dashboard-content"
      tabIndex={-1}
    >
      <PageEyebrow
        section="ADMINISTRATION / A06"
        note={
          demo
            ? 'DEMO · Fictional locations · Changes stay in memory'
            : 'REAL MODE · Live location records'
        }
      />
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
      {state.status === 'loading' && <LoadingMessage>Loading locations…</LoadingMessage>}
      {state.status === 'error' && (
        <LoadProblem
          title="Branches & Warehouses unavailable"
          message={state.message}
          onRetry={retry}
        />
      )}
      {records && (
        <>
          <CompanyStructure records={records} theme={theme} />
          <LocationDirectories
            records={records}
            theme={theme}
            openMenuId={dialog?.action === 'menu' ? dialog.id : undefined}
            onMenu={(record, button) =>
              open(
                {
                  action: 'menu',
                  id: record.id,
                  position: popupPosition(button, { width: 285, height: 364 }),
                },
                button,
              )
            }
          />
        </>
      )}
      {currentDialog()}
      <PageFeedback
        message={message}
        closeLabel="Dismiss location feedback"
        onClose={() => setMessage('')}
      />
    </main>
  )
}
