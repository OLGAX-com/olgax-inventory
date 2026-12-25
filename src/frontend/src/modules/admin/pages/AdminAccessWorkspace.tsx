import { useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { LoadingMessage, LoadProblem, PageFeedback } from '../components/AdminPageParts'
import { useAdminData } from '../hooks/useAdminData'
import type { AdminAccessService, AdminPage } from '../types/accessTypes'
import { UserAccountsPage } from './UserAccountsPage'
import { RolesPermissionsPage } from './RolesPermissionsPage'
import '../styles/access.css'

/** Loads accounts, roles and locations once for the User Accounts and the Roles page. */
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
  const { state, reload, retry } = useAdminData(
    service.getSnapshot,
    'Could not load the account directory.',
  )
  const [selectedRoleId, setSelectedRoleId] = useState(
    service.mode === 'real' ? 'BranchStaff' : 'branch-staff',
  )
  const [message, setMessage] = useState('')

  return (
    <main className="av-admin-content av-access-content" id="admin-dashboard-content" tabIndex={-1}>
      {state.status === 'loading' && <LoadingMessage>Loading accounts and roles…</LoadingMessage>}
      {state.status === 'error' && (
        <LoadProblem
          title="Account directory unavailable"
          message={state.message}
          onRetry={retry}
        />
      )}
      {state.status === 'ready' &&
        (page === 'users' ? (
          <UserAccountsPage
            data={state.data}
            theme={theme}
            service={service}
            reload={reload}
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
            reload={reload}
            notify={setMessage}
          />
        ))}
      <PageFeedback
        message={message}
        closeLabel="Dismiss feedback"
        onClose={() => setMessage('')}
      />
    </main>
  )
}
