import type { CSSProperties } from 'react'
import { useFormSave } from '../hooks/useFormSave'
import type { AccessSnapshot, DirectoryAccount } from '../types/accessTypes'
import { locationName, roleName } from '../utils/access'
import { AdminDialog } from './AccessUI'
import { DetailList } from './AdminPageParts'

export function UserActions({
  account,
  real,
  style,
  onClose,
  onChoose,
  onResend,
}: {
  account: DirectoryAccount
  real: boolean
  style?: CSSProperties
  onClose: () => void
  onChoose: (dialog: 'details' | 'edit' | 'role' | 'deactivate') => void
  onResend: () => void
}) {
  // Only sample accounts can be Pending. The API creates accounts that are ready to use.
  const pending = account.status === 'Pending'
  return (
    <AdminDialog
      title="User Actions"
      className="av-access-actions-dialog"
      style={style}
      onClose={onClose}
    >
      <button
        type="button"
        className="av-access-menu-close"
        aria-label="Close user actions"
        onClick={onClose}
      >
        ×
      </button>
      <div className="av-access-user-actions">
        <button type="button" onClick={() => onChoose('details')}>
          {pending ? 'View Invitation' : 'View User Details'}
        </button>
        <button type="button" onClick={() => onChoose('edit')}>
          {pending ? 'Edit Invite Details' : 'Edit User Information'}
        </button>
        <button type="button" onClick={() => (pending ? onResend() : onChoose('role'))}>
          {pending ? 'Resend Invitation' : 'Change Assigned Role'}
        </button>
        <button
          type="button"
          className="av-access-danger"
          disabled={account.status === 'Inactive'}
          onClick={() => onChoose('deactivate')}
        >
          Deactivate Account
        </button>
      </div>
      {!real && <p>Demo actions · no real account changes</p>}
    </AdminDialog>
  )
}

export function UserDetails({
  account,
  data,
  real,
  onClose,
  onRole,
}: {
  account: DirectoryAccount
  data: AccessSnapshot
  real: boolean
  onClose: () => void
  onRole: () => void
}) {
  return (
    <AdminDialog
      title={account.status === 'Pending' ? 'View Invitation' : 'User Details'}
      subtitle={
        real
          ? 'Registered account details'
          : 'Fictional account preview. No backend account is accessed.'
      }
      onClose={onClose}
      className="av-access-details-dialog"
    >
      <DetailList
        rows={[
          ['Name', account.name],
          ['Work email', account.email],
          ['Role', roleName(data, account.roleId)],
          ['Location', locationName(data, account.locationId)],
          ['Status', account.status],
        ]}
      />
      <footer className="av-access-dialog-actions">
        <button type="button" className="av-access-cancel" onClick={onClose}>
          Close
        </button>
        {!real && (
          <button type="button" className="av-access-primary" onClick={onRole}>
            View role permissions
          </button>
        )}
      </footer>
    </AdminDialog>
  )
}

export function DeactivateAccountDialog({
  account,
  real,
  onClose,
  onConfirm,
}: {
  account: DirectoryAccount
  real: boolean
  onClose: () => void
  onConfirm: () => Promise<void>
}) {
  const { errors, saving, save } = useFormSave('Unable to deactivate this account.')
  const confirm = () =>
    save(async () => {
      await onConfirm()
      onClose()
    })
  return (
    <AdminDialog
      title={real ? 'Deactivate account?' : 'Deactivate demo account?'}
      subtitle={
        real
          ? 'This will revoke access and end active sessions.'
          : 'This changes only the fictional directory record. Real login access is unaffected.'
      }
      onClose={onClose}
      className="av-access-details-dialog"
    >
      <p className="av-access-confirm-copy">
        {real
          ? `Deactivate ${account.name}?`
          : `Mark ${account.name} as Inactive in this demo? Reloading or logging out restores the original records.`}
      </p>
      {errors.form && <p role="alert">{errors.form}</p>}
      <footer className="av-access-dialog-actions">
        <button type="button" className="av-access-cancel" disabled={saving} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="av-access-primary"
          disabled={saving}
          onClick={() => void confirm()}
        >
          {real ? 'Deactivate account' : 'Deactivate demo account'}
        </button>
      </footer>
    </AdminDialog>
  )
}
