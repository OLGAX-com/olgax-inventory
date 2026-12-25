import { useState, type CSSProperties } from 'react'
import { SummaryCard } from '../../../components/dashboard/DashboardUI'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AccessPageHeading } from '../components/AccessUI'
import { AccountForm } from '../components/AccountForm'
import { DeactivateAccountDialog, UserActions, UserDetails } from '../components/UserDialogs'
import { UserDirectory } from '../components/UserDirectory'
import type {
  AccessSnapshot,
  AdminAccessService,
  DirectoryAccount,
  DirectoryFilters,
} from '../types/accessTypes'
import { emptyDirectoryFilters } from '../utils/access'
import { popupPosition } from '../utils/popups'

type AccountDialog = 'actions' | 'details' | 'edit' | 'role' | 'deactivate'
type OpenDialog =
  { kind: 'invite' } | { kind: AccountDialog; accountId: string; style?: CSSProperties }

export function UserAccountsPage({
  data,
  theme,
  service,
  reload,
  onRoles,
  notify,
}: {
  data: AccessSnapshot
  theme: DashboardTheme
  service: AdminAccessService
  reload: () => Promise<unknown>
  onRoles: (roleId?: string) => void
  notify: (message: string) => void
}) {
  const [filters, setFilters] = useState<DirectoryFilters>(emptyDirectoryFilters)
  const [page, setPage] = useState(0)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const real = service.mode === 'real'
  const selected =
    dialog && 'accountId' in dialog
      ? data.accounts.find((account) => account.id === dialog.accountId)
      : undefined
  const close = () => setDialog(null)

  const changeFilters = (changes: Partial<DirectoryFilters>) => {
    setFilters((previous) => ({ ...previous, ...changes }))
    setPage(0)
  }

  async function showSaved(account: DirectoryAccount, isNew: boolean) {
    await reload()
    // Only the saved account is listed, so the user sees the result at once.
    changeFilters({ ...emptyDirectoryFilters, search: account.email })
    if (real)
      notify(isNew ? 'Account created. Setup is required at first login.' : 'Account updated.')
    else
      notify(
        isNew
          ? 'Demo invitation added locally as Pending. No email was sent and no access was granted.'
          : 'Fictional account updated in memory. Real accounts and login roles are unchanged.',
      )
  }

  async function deactivate(account: DirectoryAccount) {
    await service.deactivateUser(account.id)
    await reload()
    notify(
      real
        ? 'Account deactivated.'
        : 'Demo account marked Inactive locally. Real login access is unchanged.',
    )
  }

  return (
    <>
      <AccessPageHeading
        page="users"
        real={real}
        theme={theme}
        onSwitch={() => onRoles()}
        onCreate={() => setDialog({ kind: 'invite' })}
      />
      <AccountTotals data={data} real={real} />
      <UserDirectory
        data={data}
        real={real}
        theme={theme}
        filters={filters}
        onFilter={changeFilters}
        page={page}
        onPage={setPage}
        onActions={(account, button) =>
          setDialog({
            kind: 'actions',
            accountId: account.id,
            style: popupPosition(button, { width: 276, height: 279, gap: 8 }),
          })
        }
      />
      {dialog?.kind === 'invite' && (
        <AccountForm
          key="invite"
          data={data}
          service={service}
          onClose={close}
          onSaved={(account) => showSaved(account, true)}
        />
      )}
      {selected && (dialog?.kind === 'edit' || dialog?.kind === 'role') && (
        <AccountForm
          key={dialog.kind}
          data={data}
          service={service}
          account={selected}
          intent={dialog.kind}
          onClose={close}
          onSaved={(account) => showSaved(account, false)}
        />
      )}
      {selected && dialog?.kind === 'actions' && (
        <UserActions
          account={selected}
          real={real}
          style={dialog.style}
          onClose={close}
          onChoose={(kind) => setDialog({ kind, accountId: selected.id })}
          onResend={() => {
            close()
            notify('Demo preview only: no invitation email was sent.')
          }}
        />
      )}
      {selected && dialog?.kind === 'details' && (
        <UserDetails
          account={selected}
          data={data}
          real={real}
          onClose={close}
          onRole={() => {
            close()
            onRoles(selected.roleId)
          }}
        />
      )}
      {selected && dialog?.kind === 'deactivate' && (
        <DeactivateAccountDialog
          account={selected}
          real={real}
          onClose={close}
          onConfirm={() => deactivate(selected)}
        />
      )}
    </>
  )
}

function AccountTotals({ data, real }: { data: AccessSnapshot; real: boolean }) {
  const activeLocations = data.locations.filter((site) => site.active && site.internal)
  const waiting = data.accounts.filter((account) =>
    real ? !account.emailVerified : account.status === 'Pending',
  )
  return (
    <section className="av-access-kpis" aria-label="User account totals">
      <SummaryCard label="TOTAL USER ACCOUNTS" value={data.accounts.length} note="" icon={null} />
      <SummaryCard label="ACTIVE LOCATIONS" value={activeLocations.length} note="" icon={null} />
      <SummaryCard
        label={real ? 'UNVERIFIED EMAILS' : 'PENDING INVITES'}
        value={waiting.length}
        note=""
        icon={null}
      />
    </section>
  )
}
