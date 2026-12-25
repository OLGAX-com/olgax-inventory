import { useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type {
  AccessScope,
  AccessSnapshot,
  AdminAccessService,
  DirectoryRole,
} from '../types/accessTypes'
import { permissionNames } from '../types/accessTypes'
import { AccessBadge, AccessPageHeading } from '../components/AccessUI'
import { AdminIcon } from '../components/AdminIcon'
import { RoleAccessForm } from '../components/RoleAccessForm'

/** The ID of this role in the API and in the sample data. */
const branchStaffIds = ['BranchStaff', 'branch-staff']

export function RolesPermissionsPage({
  data,
  theme,
  service,
  selectedId,
  onSelect,
  onUsers,
  reload,
  notify,
}: {
  data: AccessSnapshot
  theme: DashboardTheme
  service: AdminAccessService
  selectedId: string
  onSelect: (id: string) => void
  onUsers: () => void
  reload: () => Promise<unknown>
  notify: (message: string) => void
}) {
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<'create' | 'edit' | null>(null)
  const real = service.mode === 'real'
  const selected = data.roles.find((role) => role.id === selectedId) ?? data.roles[0]
  const roles = data.roles.filter((role) =>
    `${role.name} ${role.description}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const showSaved = async (id: string) => {
    await reload()
    onSelect(id)
    setSearch('')
    if (real) notify('Role settings saved. Identity authorization remains authoritative.')
    else
      notify(
        form === 'create'
          ? 'Demo role created in memory. No real role or access was created.'
          : 'Demo permissions saved in memory. Real authorization is unchanged.',
      )
  }

  return (
    <>
      <AccessPageHeading
        page="roles"
        theme={theme}
        real={real}
        onSwitch={onUsers}
        onCreate={() => setForm('create')}
      />
      <p className="av-access-review-note">
        {real
          ? 'Review the seven current Identity roles and persist their access settings.'
          : 'Review role assignments and access settings. Demo examples only.'}
      </p>
      <div className="av-access-role-columns">
        <section className="av-access-role-catalog" aria-labelledby="admin-role-catalog-title">
          <div className="av-access-role-catalog-heading">
            <h2 id="admin-role-catalog-title">Select a role</h2>
            <span>{data.roles.length} available</span>
          </div>
          <label className="av-access-role-search">
            <span aria-hidden="true">⌕</span>
            <span className="av-dashboard-sr-only">Search roles</span>
            <input
              type="search"
              placeholder="Search roles"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="av-access-role-list">
            {roles.map((role) => (
              <button
                type="button"
                key={role.id}
                aria-pressed={selected?.id === role.id}
                onClick={() => onSelect(role.id)}
              >
                <AdminIcon name={role.icon} theme={theme} />
                <span>
                  <strong>{role.name}</strong>
                  <small>{role.description || 'Local demo role'}</small>
                </span>
              </button>
            ))}
            {!roles.length && (
              <p className="av-access-empty" role="status">
                No roles match your search.
              </p>
            )}
          </div>
        </section>
        <RolePermissionPanel role={selected} real={real} onEdit={() => setForm('edit')} />
      </div>
      <p className="av-access-role-footer">
        {real
          ? 'Stored settings do not override Identity role authorization. Endpoint mappings require an approved role-permission matrix.'
          : 'Demo permissions do not control real workspace access. Changes last until reload or logout.'}
      </p>
      {form && (
        <RoleAccessForm
          key={form}
          data={data}
          service={service}
          role={form === 'edit' ? selected : undefined}
          onClose={() => setForm(null)}
          onSaved={showSaved}
        />
      )}
    </>
  )
}

const scopeLabels: Partial<Record<AccessScope, string>> = {
  'Branch Level': 'Branch Scope',
  'Warehouse Level': 'Warehouse Scope',
}

function RolePermissionPanel({
  role,
  real,
  onEdit,
}: {
  role?: DirectoryRole
  real: boolean
  onEdit: () => void
}) {
  return (
    <section className="av-access-permission-panel" aria-labelledby="admin-permission-title">
      <h2 id="admin-permission-title">Role Permissions</h2>
      <p>Review access and permissions</p>
      {role ? (
        <>
          <div className="av-access-selected-role">
            <div>
              <strong>{role.name}</strong>
              <p>
                {branchStaffIds.includes(role.id)
                  ? 'Branch staff role configuration.'
                  : role.description || 'Identity role configuration.'}
              </p>
            </div>
            <span>
              {role.scope ? (scopeLabels[role.scope] ?? role.scope) : 'Not configured'}
              <span aria-hidden="true">⌄</span>
            </span>
          </div>
          <div className="av-access-assigned-heading">
            <h3>Assigned Permissions</h3>
            <span>{real ? 'Stored settings' : 'Example'}</span>
          </div>
          <dl className="av-access-permission-list">
            {role.permissions.map((setting) => (
              <div key={setting.key}>
                <dt>{permissionNames[setting.key]}</dt>
                <dd>
                  <AccessBadge value={setting.level} />
                </dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            className="av-access-primary av-access-edit-permissions"
            onClick={onEdit}
          >
            Edit Permissions
          </button>
        </>
      ) : (
        <p className="av-access-empty">No role selected.</p>
      )}
    </section>
  )
}
