import { useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AccessSnapshot, AdminAccessService } from '../types/accessTypes'
import { permissionNames } from '../types/accessTypes'
import { AccessBadge, AccessPageHeading } from '../components/AccessUI'
import { AdminIcon } from '../components/AdminIcon'
import { RoleAccessForm } from '../components/RoleAccessForm'

export function RolesPermissionsPage({
  data,
  theme,
  service,
  selectedId,
  onSelect,
  onUsers,
  refresh,
  notify,
}: {
  data: AccessSnapshot
  theme: DashboardTheme
  service: AdminAccessService
  selectedId: string
  onSelect: (id: string) => void
  onUsers: () => void
  refresh: () => Promise<void>
  notify: (message: string) => void
}) {
  const [search, setSearch] = useState(''),
    [form, setForm] = useState<'create' | 'edit' | null>(null)
  const selected = data.roles.find((role) => role.id === selectedId) ?? data.roles[0]
  const roles = data.roles.filter((role) =>
    `${role.name} ${role.description}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <>
      <AccessPageHeading
        page="roles"
        theme={theme}
        real={service.mode === 'real'}
        onSwitch={onUsers}
        onCreate={() => setForm('create')}
      />
      <p className="av-access-review-note">
        {service.mode === 'real'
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
        <section className="av-access-permission-panel" aria-labelledby="admin-permission-title">
          <h2 id="admin-permission-title">Role Permissions</h2>
          <p>Review access and permissions</p>
          {selected ? (
            <>
              <div className="av-access-selected-role">
                <div>
                  <strong>{selected.name}</strong>
                  <p>
                    {selected.id === 'BranchStaff' || selected.id === 'branch-staff'
                      ? 'Branch staff role configuration.'
                      : selected.description || 'Identity role configuration.'}
                  </p>
                </div>
                <span>
                  {selected.scope === 'Branch Level'
                    ? 'Branch Scope'
                    : selected.scope === 'Warehouse Level'
                      ? 'Warehouse Scope'
                      : (selected.scope ?? 'Not configured')}
                  <span aria-hidden="true">⌄</span>
                </span>
              </div>
              <div className="av-access-assigned-heading">
                <h3>Assigned Permissions</h3>
                <span>{service.mode === 'real' ? 'Stored settings' : 'Example'}</span>
              </div>
              <dl className="av-access-permission-list">
                {selected.permissions.map((setting) => (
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
                onClick={() => setForm('edit')}
              >
                Edit Permissions
              </button>
            </>
          ) : (
            <p className="av-access-empty">No demo role selected.</p>
          )}
        </section>
      </div>
      <p className="av-access-role-footer">
        {service.mode === 'real'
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
          onSaved={async (id) => {
            await refresh()
            onSelect(id)
            setSearch('')
            notify(
              service.mode === 'real'
                ? 'Role settings saved. Identity authorization remains authoritative.'
                : form === 'create'
                  ? 'Demo role created in memory. No real role or access was created.'
                  : 'Demo permissions saved in memory. Real authorization is unchanged.',
            )
          }}
        />
      )}
    </>
  )
}
