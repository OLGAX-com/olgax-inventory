import { passwordRules } from '../../../shared/auth/passwordPolicy'
import { useState, type FormEvent } from 'react'
import type {
  AccessSnapshot,
  AccountInput,
  AdminAccessService,
  DirectoryAccount,
} from '../types/accessTypes'
import { AccessValidationError, validateAccount } from '../utils/access'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'

export function AccountForm({
  data,
  service,
  account,
  intent = 'invite',
  onClose,
  onSaved,
}: {
  data: AccessSnapshot
  service: AdminAccessService
  account?: DirectoryAccount
  intent?: 'invite' | 'edit' | 'role'
  onClose: () => void
  onSaved: (account: DirectoryAccount) => Promise<void>
}) {
  const [input, setInput] = useState<AccountInput>(() =>
    account
      ? {
          name: account.name,
          username: '',
          email: account.email,
          phoneNumber: account.phoneNumber ?? '',
          roleId: account.roleId,
          locationId: account.locationId,
          accountStatus: account.status,
          expectedConcurrencyStamp: account.concurrencyStamp,
        }
      : {
          name: '',
          username: '',
          email: '',
          phoneNumber: '',
          roleId: '',
          locationId: 'unassigned',
          temporaryPassword: '',
          confirmTemporaryPassword: '',
          accountStatus: 'Active',
        },
  )
  const [errors, setErrors] = useState<Record<string, string>>({}),
    [saving, setSaving] = useState(false)
  const [visible, setVisible] = useState(false)
  const invite = intent === 'invite',
    realMode = service.mode === 'real'
  const branch = ['BranchManager', 'BranchStaff'].includes(input.roleId)
  const warehouse = ['WarehouseManager', 'WarehouseStaff'].includes(input.roleId)
  const roleLocations = data.locations.filter(
    (location) =>
      location.active &&
      (!realMode ||
        (location.internal &&
          (branch
            ? location.type === 'Branch'
            : warehouse
              ? location.type === 'Warehouse' || location.type === 'Storage'
              : false))),
  )

  const change = (key: keyof AccountInput, value: string) => {
    setInput((previous) => {
      const next = { ...previous, [key]: value }
      if (key === 'roleId' && realMode && next.locationId !== 'unassigned') {
        const nextBranch = ['BranchManager', 'BranchStaff'].includes(value)
        const nextWarehouse = ['WarehouseManager', 'WarehouseStaff'].includes(value)
        const site = data.locations.find((location) => location.id === next.locationId)
        if (
          !site ||
          !(nextBranch
            ? site.type === 'Branch'
            : nextWarehouse
              ? site.type === 'Warehouse' || site.type === 'Storage'
              : false)
        )
          next.locationId = 'unassigned'
      }
      return next
    })
    setErrors((previous) => {
      const next = { ...previous }
      delete next[key]
      if (key === 'roleId') delete next.locationId
      return next
    })
  }
  function generatePassword() {
    const password = `A!${crypto.randomUUID()}Z9a`
    setInput((previous) => ({
      ...previous,
      temporaryPassword: password,
      confirmTemporaryPassword: password,
    }))
  }
  const title = invite
    ? realMode
      ? 'Create user'
      : 'Invite User'
    : intent === 'role'
      ? 'Change Assigned Role'
      : account?.status === 'Pending'
        ? 'Edit Invite Details'
        : 'Edit User Information'

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const invalid = validateAccount(input, data, account?.id)
    if (realMode) {
      if (invalid.roleId) invalid.roleId = 'Select a role.'
      if (invalid.email && invalid.email.includes('already'))
        invalid.email = 'This work email is already registered.'
      if (
        input.locationId !== 'unassigned' &&
        !roleLocations.some((site) => site.id === input.locationId)
      )
        invalid.locationId = branch
          ? 'Select an active branch.'
          : warehouse
            ? 'Select an active warehouse or storage location.'
            : 'This role cannot be assigned a location.'
      if (phoneNumberInvalid(input.phoneNumber)) invalid.phoneNumber = 'Enter a valid phone number.'
      if (invite) {
        if ((input.username?.trim().length ?? 0) < 3)
          invalid.username = 'Enter at least three characters.'
        if (!passwordRules.every((rule) => rule.test(input.temporaryPassword ?? '')))
          invalid.temporaryPassword =
            'Use at least eight characters with uppercase, lowercase, a number and a symbol.'
        if (input.temporaryPassword !== input.confirmTemporaryPassword)
          invalid.confirmTemporaryPassword = 'Passwords must match.'
      }
    }
    if (Object.keys(invalid).length) {
      setErrors(invalid)
      return
    }
    setSaving(true)
    setErrors({})
    try {
      const updated = invite
        ? await service.inviteUser(input)
        : await service.updateUser(account!.id, input)
      await onSaved(updated)
      onClose()
    } catch (error) {
      setErrors(
        error instanceof AccessValidationError
          ? error.fields
          : {
              form: realMode
                ? 'Check the account details, username and email availability, then try again.'
                : 'Could not update the demo directory. Please retry.',
            },
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminDialog
      title={title}
      subtitle={
        realMode
          ? 'Manage this Identity account and its assigned role.'
          : invite
            ? 'Invite a user to the AUREVIX workspace. Demo only; no email is sent.'
            : 'Edit this fictional account only. Login roles and real access remain unchanged.'
      }
      onClose={onClose}
      className="av-access-account-dialog"
    >
      <form noValidate onSubmit={submit}>
        <div className="av-access-account-fields">
          <AccessField
            label="Full Name"
            required
            value={input.name}
            maxLength={120}
            autoFocus
            error={errors.name}
            readOnly={intent === 'role'}
            onChange={(value) => change('name', value)}
          />
          {realMode && invite && (
            <AccessField
              label="Username"
              placeholder="Enter username"
              autoComplete="off"
              required
              value={input.username ?? ''}
              maxLength={256}
              error={errors.username}
              onChange={(value) => change('username', value)}
            />
          )}
          <AccessField
            label="Work Email"
            required
            type="email"
            value={input.email}
            maxLength={254}
            error={errors.email}
            readOnly={intent === 'role'}
            onChange={(value) => change('email', value)}
          />
          {realMode && (
            <AccessField
              label="Phone Number"
              value={input.phoneNumber ?? ''}
              maxLength={32}
              error={errors.phoneNumber}
              onChange={(value) => change('phoneNumber', value)}
            />
          )}
          <AccessField
            label="Assign Role"
            required
            value={input.roleId}
            error={errors.roleId}
            onChange={(value) => change('roleId', value)}
          >
            <option value="">Select a role</option>
            {data.roles
              .filter((role) => !realMode || role.assignable)
              .map((role) => (
                <option value={role.id} key={role.id}>
                  {role.name}
                </option>
              ))}
          </AccessField>
          {(realMode || input.roleId) && (
            <AccessField
              label={realMode ? 'Assign Location' : 'Assign Location'}
              value={input.locationId}
              error={errors.locationId}
              onChange={(value) => change('locationId', value)}
            >
              <option value="unassigned">No location assigned</option>
              {(realMode
                ? roleLocations
                : data.locations.filter((location) => location.active)
              ).map((location) => (
                <option value={location.id} key={location.id}>
                  {location.name}
                </option>
              ))}
            </AccessField>
          )}
          {realMode && invite && (
            <AccessField
              label="Temporary Password"
              required
              type={visible ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Temporary password"
              value={input.temporaryPassword ?? ''}
              maxLength={1024}
              error={errors.temporaryPassword}
              onChange={(value) => change('temporaryPassword', value)}
            />
          )}
          {realMode && invite && (
            <AccessField
              label="Confirm Temporary Password"
              required
              type={visible ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Temporary password"
              value={input.confirmTemporaryPassword ?? ''}
              maxLength={1024}
              error={errors.confirmTemporaryPassword}
              onChange={(value) => change('confirmTemporaryPassword', value)}
            />
          )}
          {realMode && invite && (
            <button type="button" className="av-access-cancel" onClick={generatePassword}>
              Generate secure temporary password
            </button>
          )}
          {realMode && invite && (
            <button
              type="button"
              className="av-access-cancel"
              aria-pressed={visible}
              onClick={() => setVisible(!visible)}
            >
              {visible ? 'Hide' : 'Show'} temporary password
            </button>
          )}
          {realMode && (
            <AccessField
              label="Account Status"
              required
              value={input.accountStatus ?? 'Active'}
              error={errors.accountStatus}
              onChange={(value) => change('accountStatus', value)}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </AccessField>
          )}
        </div>
        {realMode ? (
          <aside className="av-access-form-note">
            <h3>Account security</h3>
            <p>
              {invite
                ? 'The account starts in required first-login setup. Share the temporary password through a secure channel; no email is sent by this action.'
                : 'Changing the work email signs the user out and requires verification of the corrected address.'}
            </p>
          </aside>
        ) : (
          <aside className="av-access-form-note">
            <h3>{invite ? 'Invitation starts as Pending' : 'Demo changes only'}</h3>
            <p>Assign a demo role and matching location.</p>
            <p>
              {invite
                ? 'A pending record is created locally. No email or real access is granted.'
                : 'Changes last until reload or logout. No real account is modified.'}
            </p>
          </aside>
        )}
        <AccessErrors errors={errors} title={realMode ? 'Review the account details' : undefined} />
        <footer className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {realMode
              ? saving
                ? 'Saving…'
                : invite
                  ? 'Create user'
                  : 'Save changes'
              : saving
                ? 'Saving demo…'
                : invite
                  ? 'Send Invitation'
                  : 'Save demo changes'}
          </button>
        </footer>
      </form>
    </AdminDialog>
  )
}

function phoneNumberInvalid(phone?: string) {
  return !!phone?.trim() && (phone.trim().length > 32 || !/^\+?[0-9 ()-]{7,24}$/.test(phone.trim()))
}
