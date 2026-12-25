import type { ReactNode } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AccessSnapshot, DirectoryAccount, DirectoryFilters } from '../types/accessTypes'
import { emptyDirectoryFilters, filterDirectory, locationName, roleName } from '../utils/access'
import { AccessBadge } from './AccessUI'
import { AdminIcon } from './AdminIcon'

const accountsPerPage = 4
const columns = ['NAME', 'EMAIL', 'ROLE', 'LOCATION', 'STATUS', 'ACTIONS']
const statuses = ['Active', 'Pending', 'Inactive']

export function UserDirectory({
  data,
  real,
  theme,
  filters,
  onFilter,
  page,
  onPage,
  onActions,
}: {
  data: AccessSnapshot
  real: boolean
  theme: DashboardTheme
  filters: DirectoryFilters
  onFilter: (changes: Partial<DirectoryFilters>) => void
  page: number
  onPage: (page: number) => void
  onActions: (account: DirectoryAccount, button: HTMLButtonElement) => void
}) {
  const accounts = filterDirectory(data, filters)
  const pages = Math.max(1, Math.ceil(accounts.length / accountsPerPage))
  const current = Math.min(page, pages - 1)
  const first = current * accountsPerPage
  const displayed = accounts.slice(first, first + accountsPerPage)

  return (
    <section className="av-access-directory" aria-labelledby="admin-directory-title">
      <div className="av-access-directory-heading">
        <h2 id="admin-directory-title">User Directory</h2>
        <span>{real ? 'REAL MODE' : 'DEMO · FICTIONAL ACCOUNTS'}</span>
      </div>
      <DirectoryFilterBar data={data} theme={theme} filters={filters} onFilter={onFilter} />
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
              {columns.map((name) => (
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
                <td>{roleName(data, account.roleId)}</td>
                <td>{locationName(data, account.locationId)}</td>
                <td>
                  <AccessBadge value={account.status} />
                </td>
                <td>
                  <button
                    className="av-access-user-menu-trigger"
                    type="button"
                    aria-label={`Actions for ${account.name}`}
                    aria-haspopup="dialog"
                    onClick={(event) => onActions(account, event.currentTarget)}
                  >
                    ⋯
                  </button>
                </td>
              </tr>
            ))}
            {!accounts.length && (
              <tr>
                <td colSpan={columns.length} className="av-access-empty" role="status">
                  No accounts match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer className="av-access-directory-footer">
        <p aria-live="polite">
          Showing {accounts.length ? first + 1 : 0}–{first + displayed.length} of {accounts.length}{' '}
          non-admin accounts
        </p>
        <nav aria-label="User directory pagination">
          <button
            type="button"
            aria-label="Previous user page"
            disabled={current === 0}
            onClick={() => onPage(current - 1)}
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
            onClick={() => onPage(current + 1)}
          >
            ›
          </button>
        </nav>
      </footer>
    </section>
  )
}

function DirectoryFilterBar({
  data,
  theme,
  filters,
  onFilter,
}: {
  data: AccessSnapshot
  theme: DashboardTheme
  filters: DirectoryFilters
  onFilter: (changes: Partial<DirectoryFilters>) => void
}) {
  return (
    <>
      <div className="av-access-directory-filters">
        <label className="av-access-directory-search">
          <AdminIcon name="directorySearch" theme={theme} />
          <span className="av-dashboard-sr-only">Search name, email or branch</span>
          <input
            type="search"
            placeholder="Search name, email or branch"
            value={filters.search}
            onChange={(event) => onFilter({ search: event.target.value })}
          />
        </label>
        <FilterSelect
          label="Filter by role"
          value={filters.roleId}
          onChange={(roleId) => onFilter({ roleId })}
        >
          <option value="">All Roles</option>
          {data.roles.map((role) => (
            <option value={role.id} key={role.id}>
              {role.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Filter by location"
          value={filters.locationId}
          onChange={(locationId) => onFilter({ locationId })}
        >
          <option value="">All Locations</option>
          {data.locations.map((location) => (
            <option value={location.id} key={location.id}>
              {location.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Filter by status"
          value={filters.status}
          onChange={(status) => onFilter({ status })}
        >
          <option value="">All Statuses</option>
          {statuses.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </FilterSelect>
      </div>
      {Object.values(filters).some(Boolean) && (
        <button
          type="button"
          className="av-access-clear"
          onClick={() => onFilter(emptyDirectoryFilters)}
        >
          Clear filters
        </button>
      )}
    </>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <label>
      <span className="av-dashboard-sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </label>
  )
}
