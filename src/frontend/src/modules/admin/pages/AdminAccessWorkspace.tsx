import { useEffect, useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AccessSnapshot, AdminAccessService, AdminPage } from '../types/accessTypes'
import { UserAccountsPage } from './UserAccountsPage'
import { RolesPermissionsPage } from './RolesPermissionsPage'
import '../styles/access.css'

type State = { status: 'loading' | 'error' } | { status: 'ready'; data: AccessSnapshot }
export function AdminAccessWorkspace({
  page,
  theme,
  service,
  onNavigate,
}: {
  page: 'users' | 'roles'
  theme: DashboardTheme
  service: AdminAccessService
  onNavigate: (page: AdminPage) => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' }),
    [attempt, setAttempt] = useState(0)
  const [roleSelection, setRoleSelection] = useState({
    mode: service.mode,
    id: service.mode === 'real' ? 'BranchStaff' : 'branch-staff',
  })
  const selectedRoleId =
    roleSelection.mode === service.mode
      ? roleSelection.id
      : service.mode === 'real'
        ? 'BranchStaff'
        : 'branch-staff'
  const setSelectedRoleId = (id: string) => setRoleSelection({ mode: service.mode, id })
  const [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    service
      .getSnapshot()
      .then((data) => {
        if (active) setState({ status: 'ready', data })
      })
      .catch(() => {
        if (active) setState({ status: 'error' })
      })
    return () => {
      active = false
    }
  }, [service, attempt])
  const refresh = async () => setState({ status: 'ready', data: await service.getSnapshot() })
  return (
    <main className="av-admin-content av-access-content" id="admin-dashboard-content" tabIndex={-1}>
      {state.status === 'loading' && (
        <p className="av-admin-load-state" role="status">
          Loading accounts and roles…
        </p>
      )}
      {state.status === 'error' && (
        <div className="av-admin-load-state" role="alert">
          <h1>Account directory unavailable</h1>
          <p>Could not load the account directory.</p>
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
      {state.status === 'ready' &&
        (page === 'users' ? (
          <UserAccountsPage
            data={state.data}
            theme={theme}
            service={service}
            refresh={refresh}
            notify={setMessage}
            onRoles={(id) => {
              if (id) setSelectedRoleId(id)
              onNavigate('roles')
            }}
          />
        ) : (
          <RolesPermissionsPage
            data={state.data}
            theme={theme}
            service={service}
            selectedId={selectedRoleId}
            onSelect={setSelectedRoleId}
            onUsers={() => onNavigate('users')}
            refresh={refresh}
            notify={setMessage}
          />
        ))}
      <div className="av-access-feedback" role="status" aria-live="polite">
        {message && (
          <>
            <span>{message}</span>
            <button type="button" aria-label="Dismiss feedback" onClick={() => setMessage('')}>
              ×
            </button>
          </>
        )}
      </div>
    </main>
  )
}
