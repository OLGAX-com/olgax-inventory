import { useState, type CSSProperties } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { SummaryCard } from '../../../components/dashboard/DashboardUI'
import type {
  AccessSnapshot,
  AdminAccessService,
  DirectoryAccount,
  DirectoryFilters,
} from '../types/accessTypes'
import { emptyDirectoryFilters, filterDirectory } from '../utils/access'
import { AccessBadge, AccessPageHeading, AdminDialog } from '../components/AccessUI'
import { AdminIcon } from '../components/AdminIcon'
import { AccountForm } from '../components/AccountForm'

type UserDialog =
  | { kind: 'invite' }
  | {
      kind: 'actions' | 'details' | 'edit' | 'role' | 'deactivate'
      accountId: string
      style?: CSSProperties
    }

export function UserAccountsPage({
  data,
  theme,
  service,
  refresh,
  onRoles,
  notify,
}: {
  data: AccessSnapshot
  theme: DashboardTheme
  service: AdminAccessService
  refresh: () => Promise<void>
  onRoles: (roleId?: string) => void
  notify: (message: string) => void
}) {
  const [filters, setFilters] = useState<DirectoryFilters>(emptyDirectoryFilters),
    [page, setPage] = useState(0)
  const [dialog, setDialog] = useState<UserDialog | null>(null),
    [actionError, setActionError] = useState(''),
    [saving, setSaving] = useState(false)
  const real = service.mode === 'real'
  const accounts = filterDirectory(data, filters),
    pageSize = 4
  const pages = Math.max(1, Math.ceil(accounts.length / pageSize)),
    current = Math.min(page, pages - 1)
  const displayed = accounts.slice(current * pageSize, (current + 1) * pageSize)
  const selected =
    dialog && 'accountId' in dialog
      ? data.accounts.find((account) => account.id === dialog.accountId)
      : undefined
  const roleName = (id: string) => data.roles.find((role) => role.id === id)?.name ?? 'Unknown role'
  const locationName = (id: string) =>
    data.locations.find((location) => location.id === id)?.name ?? 'Unknown location'
  const change = (key: keyof DirectoryFilters, value: string) => {
    setFilters((previous) => ({ ...previous, [key]: value }))
    setPage(0)
  }
  const open = (next: UserDialog) => {
    setActionError('')
    setDialog(next)
  }
  async function saved(account: DirectoryAccount) {
    await refresh()
    setFilters({ ...emptyDirectoryFilters, search: account.email })
    setPage(0)
    notify(
      real
        ? dialog?.kind === 'invite'
          ? 'Account created. Setup is required at first login.'
          : 'Account updated.'
        : dialog?.kind === 'invite'
          ? 'Demo invitation added locally as Pending. No email was sent and no access was granted.'
          : 'Fictional account updated in memory. Real accounts and login roles are unchanged.',
    )
  }
  async function deactivate() {
    if (!selected) return
    setSaving(true)
    try {
      await service.deactivateUser(selected.id)
      await refresh()
      setDialog(null)
      notify(
        real
          ? 'Account deactivated.'
          : 'Demo account marked Inactive locally. Real login access is unchanged.',
      )
    } catch {
      setActionError(
        real
          ? 'Unable to deactivate this account.'
          : 'Could not update this demo record. Please retry.',
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <AccessPageHeading
        page="users"
        real={real}
        theme={theme}
        onSwitch={() => onRoles()}
        onCreate={() => open({ kind: 'invite' })}
      />
      <section className="av-access-kpis" aria-label="User account totals">
        <SummaryCard label="TOTAL USER ACCOUNTS" value={data.accounts.length} note="" icon={null} />
        <SummaryCard
          label="ACTIVE LOCATIONS"
          value={data.locations.filter((location) => location.active && location.internal).length}
          note=""
          icon={null}
        />
        <SummaryCard
          label={real ? 'UNVERIFIED EMAILS' : 'PENDING INVITES'}
          value={
            data.accounts.filter((account) =>
              real ? !account.emailVerified : account.status === 'Pending',
            ).length
          }
          note=""
          icon={null}
        />
      </section>
      <section className="av-access-directory" aria-labelledby="admin-directory-title">
        <div className="av-access-directory-heading">
          <h2 id="admin-directory-title">User Directory</h2>
          <span>{real ? 'REAL MODE' : 'DEMO · FICTIONAL ACCOUNTS'}</span>
        </div>
        <div className="av-access-directory-filters">
          <label className="av-access-directory-search">
            <AdminIcon name="directorySearch" theme={theme} />
            <span className="av-dashboard-sr-only">Search name, email or branch</span>
            <input
              type="search"
              placeholder="Search name, email or branch"
              value={filters.search}
              onChange={(event) => change('search', event.target.value)}
            />
          </label>
          <label>
            <span className="av-dashboard-sr-only">Filter by role</span>
            <select
              value={filters.roleId}
              onChange={(event) => change('roleId', event.target.value)}
            >
              <option value="">All Roles</option>
              {data.roles.map((role) => (
                <option value={role.id} key={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="av-dashboard-sr-only">Filter by location</span>
            <select
              value={filters.locationId}
              onChange={(event) => change('locationId', event.target.value)}
            >
              <option value="">All Locations</option>
              {data.locations.map((location) => (
                <option value={location.id} key={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="av-dashboard-sr-only">Filter by status</span>
            <select
              value={filters.status}
              onChange={(event) => change('status', event.target.value)}
            >
              <option value="">All Statuses</option>
              {['Active', 'Pending', 'Inactive'].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
        </div>
        {Object.values(filters).some(Boolean) && (
          <button
            type="button"
            className="av-access-clear"
            onClick={() => {
              setFilters(emptyDirectoryFilters)
              setPage(0)
            }}
          >
            Clear filters
          </button>
        )}
        <div
          className="av-access-table-scroll"
          tabIndex={0}
          role="region"
          aria-label="User directory table. Scroll horizontally on narrow screens."
        >
          <table className="av-access-user-table">
            <caption className="av-dashboard-sr-only">
              {real
                ? 'User accounts'
                : 'Fictional non-admin accounts. Actions affect this demo only.'}
            </caption>
            <thead>
              <tr>
                {['NAME', 'EMAIL', 'ROLE', 'LOCATION', 'STATUS', 'ACTIONS'].map((name) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayed.map((account) => (
                <tr key={account.id}>
                  <td>
                    <strong>{account.name}</strong>
                    <span>
                      {real ? (account.emailVerified ? 'Verified' : 'Unverified') : account.id} ·{' '}
                      {account.department}
                    </span>
                  </td>
                  <td>{account.email}</td>
                  <td>{roleName(account.roleId)}</td>
                  <td>{locationName(account.locationId)}</td>
                  <td>
                    <AccessBadge value={account.status} />
                  </td>
                  <td>
                    <button
                      className="av-access-user-menu-trigger"
                      type="button"
                      aria-label={`Actions for ${account.name}`}
                      aria-haspopup="dialog"
                      onClick={(event) => {
                        const box = event.currentTarget.getBoundingClientRect()
                        open({
                          kind: 'actions',
                          accountId: account.id,
                          style: {
                            left: Math.max(16, Math.min(box.right - 276, window.innerWidth - 292)),
                            top: Math.max(16, Math.min(box.bottom + 8, window.innerHeight - 279)),
                          },
                        })
                      }}
                    >
                      ⋯
                    </button>
                  </td>
                </tr>
              ))}
              {!accounts.length && (
                <tr>
                  <td colSpan={6} className="av-access-empty" role="status">
                    No accounts match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <footer className="av-access-directory-footer">
          <p aria-live="polite">
            Showing {accounts.length ? current * pageSize + 1 : 0}–
            {Math.min((current + 1) * pageSize, accounts.length)} of {accounts.length} non-admin
            accounts
          </p>
          <nav aria-label="User directory pagination">
            <button
              type="button"
              aria-label="Previous user page"
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
            >
              ‹
            </button>
            <span>
              Page {current + 1} of {pages}
            </span>
            <button
              type="button"
              aria-label="Next user page"
              disabled={current + 1 >= pages}
              onClick={() => setPage(current + 1)}
            >
              ›
            </button>
          </nav>
        </footer>
      </section>
      {dialog?.kind === 'invite' && (
        <AccountForm
          key="invite"
          data={data}
          service={service}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {selected && (dialog?.kind === 'edit' || dialog?.kind === 'role') && (
        <AccountForm
          key={dialog.kind}
          data={data}
          service={service}
          account={selected}
          intent={dialog.kind}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {selected && dialog?.kind === 'actions' && (
        <AdminDialog
          title="User Actions"
          className="av-access-actions-dialog"
          style={dialog.style}
          onClose={() => setDialog(null)}
        >
          <button
            type="button"
            className="av-access-menu-close"
            aria-label="Close user actions"
            onClick={() => setDialog(null)}
          >
            ×
          </button>
          <div className="av-access-user-actions">
            <button type="button" onClick={() => open({ kind: 'details', accountId: selected.id })}>
              {selected.status === 'Pending' ? 'View Invitation' : 'View User Details'}
            </button>
            <button type="button" onClick={() => open({ kind: 'edit', accountId: selected.id })}>
              {selected.status === 'Pending' ? 'Edit Invite Details' : 'Edit User Information'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (selected.status === 'Pending') {
                  setDialog(null)
                  notify('Demo preview only: no invitation email was sent.')
                } else open({ kind: 'role', accountId: selected.id })
              }}
            >
              {selected.status === 'Pending' ? 'Resend Invitation' : 'Change Assigned Role'}
            </button>
            <button
              type="button"
              className="av-access-danger"
              disabled={selected.status === 'Inactive'}
              onClick={() => open({ kind: 'deactivate', accountId: selected.id })}
            >
              Deactivate Account
            </button>
          </div>
          {!real && <p>Demo actions · no real account changes</p>}
        </AdminDialog>
      )}
      {selected && dialog?.kind === 'details' && (
        <AdminDialog
          title={selected.status === 'Pending' ? 'View Invitation' : 'User Details'}
          subtitle={
            real
              ? 'Registered account details'
              : 'Fictional account preview. No backend account is accessed.'
          }
          onClose={() => setDialog(null)}
          className="av-access-details-dialog"
        >
          <dl>
            {[
              ['Name', selected.name],
              ['Work email', selected.email],
              ['Role', roleName(selected.roleId)],
              ['Location', locationName(selected.locationId)],
              ['Status', selected.status],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <footer className="av-access-dialog-actions">
            <button type="button" className="av-access-cancel" onClick={() => setDialog(null)}>
              Close
            </button>
            {!real && (
              <button
                type="button"
                className="av-access-primary"
                onClick={() => {
                  setDialog(null)
                  onRoles(selected.roleId)
                }}
              >
                View role permissions
              </button>
            )}
          </footer>
        </AdminDialog>
      )}
      {selected && dialog?.kind === 'deactivate' && (
        <AdminDialog
          title={real ? 'Deactivate account?' : 'Deactivate demo account?'}
          subtitle={
            real
              ? 'This will revoke access and end active sessions.'
              : 'This changes only the fictional directory record. Real login access is unaffected.'
          }
          onClose={() => setDialog(null)}
          className="av-access-details-dialog"
        >
          <p className="av-access-confirm-copy">
            {real
              ? `Deactivate ${selected.name}?`
              : `Mark ${selected.name} as Inactive in this demo? Reloading or logging out restores the original records.`}
          </p>
          {actionError && <p role="alert">{actionError}</p>}
          <footer className="av-access-dialog-actions">
            <button
              type="button"
              className="av-access-cancel"
              disabled={saving}
              onClick={() => setDialog(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="av-access-primary"
              disabled={saving}
              onClick={() => void deactivate()}
            >
              {real ? 'Deactivate account' : 'Deactivate demo account'}
            </button>
          </footer>
        </AdminDialog>
      )}
    </>
  )
}
