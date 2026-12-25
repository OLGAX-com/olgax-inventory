import { useState, type FormEvent } from 'react'
import { useFormSave } from '../hooks/useFormSave'
import type {
  AccessSnapshot,
  AccountInput,
  AdminAccessService,
  DirectoryAccount,
} from '../types/accessTypes'
import { validateAccount } from '../utils/access'
import {
  accountInput,
  assignableLocations,
  emptyAccount,
  generateTemporaryPassword,
  isLocationAllowed,
  noLocation,
  validateRealAccount,
} from '../utils/accountRules'
import { accountLimits, nameLimit } from '../utils/adminLimits'
import { throwIfInvalid } from '../utils/fieldErrors'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'

type Intent = 'invite' | 'edit' | 'role'

/** Creates an account ("invite"), edits it, or changes only its role. */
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
  intent?: Intent
  onClose: () => void
  onSaved: (account: DirectoryAccount) => Promise<void>
}) {
  const [input, setInput] = useState<AccountInput>(() =>
    account ? accountInput(account) : emptyAccount,
  )
  const [visible, setVisible] = useState(false)
  const isNew = intent === 'invite'
  const real = service.mode === 'real'
  const text = formTexts(real, intent, account)
  const { errors, setErrors, saving, save } = useFormSave(
    'The account could not be saved. Try again.',
  )
  const roles = real ? data.roles.filter((role) => role.assignable) : data.roles
  const locations = real
    ? assignableLocations(data, input.roleId)
    : data.locations.filter((location) => location.active)

  const change = (key: keyof AccountInput) => (value: string) => {
    setInput((previous) => {
      const next = { ...previous, [key]: value }
      // A new role can make the chosen location wrong, for example a branch for a warehouse role.
      const location = data.locations.find((item) => item.id === next.locationId)
      if (real && key === 'roleId' && !(location && isLocationAllowed(value, location)))
        next.locationId = noLocation
      return next
    })
    setErrors((previous) => {
      const next = { ...previous }
      delete next[key]
      if (key === 'roleId') delete next.locationId
      return next
    })
  }
  const fillPassword = (password: string) =>
    setInput((previous) => ({
      ...previous,
      temporaryPassword: password,
      confirmTemporaryPassword: password,
    }))

  function submit(event: FormEvent) {
    event.preventDefault()
    void save(async () => {
      throwIfInvalid(
        real
          ? validateRealAccount(input, data, { isNew, currentId: account?.id })
          : validateAccount(input, data, account?.id),
      )
      const saved = account
        ? await service.updateUser(account.id, input)
        : await service.inviteUser(input)
      await onSaved(saved)
      onClose()
    })
  }

  return (
    <AdminDialog
      title={text.title}
      subtitle={text.subtitle}
      onClose={onClose}
      className="av-access-account-dialog"
    >
      <form noValidate onSubmit={submit}>
        <div className="av-access-account-fields">
          <AccessField
            label="Full Name"
            placeholder="Enter full name"
            required
            value={input.name}
            maxLength={nameLimit}
            autoFocus
            error={errors.name}
            readOnly={intent === 'role'}
            onChange={change('name')}
          />
          {real && isNew && (
            <AccessField
              label="Username"
              placeholder="Enter username"
              autoComplete="off"
              required
              value={input.username ?? ''}
              maxLength={accountLimits.username}
              error={errors.username}
              onChange={change('username')}
            />
          )}
          <AccessField
            label="Work Email"
            placeholder="name@organization.example"
            required
            type="email"
            value={input.email}
            maxLength={accountLimits.email}
            error={errors.email}
            readOnly={intent === 'role'}
            onChange={change('email')}
          />
          {real && (
            <AccessField
              label="Phone Number"
              placeholder="e.g. +94 77 123 4567"
              value={input.phoneNumber ?? ''}
              maxLength={accountLimits.phone}
              error={errors.phoneNumber}
              onChange={change('phoneNumber')}
            />
          )}
          <AccessField
            label="Assign Role"
            required
            value={input.roleId}
            error={errors.roleId}
            onChange={change('roleId')}
          >
            <option value="">Select a role</option>
            {roles.map((role) => (
              <option value={role.id} key={role.id}>
                {role.name}
              </option>
            ))}
          </AccessField>
          {(real || input.roleId) && (
            <AccessField
              label="Assign Location"
              value={input.locationId}
              error={errors.locationId}
              onChange={change('locationId')}
            >
              <option value={noLocation}>No location assigned</option>
              {locations.map((location) => (
                <option value={location.id} key={location.id}>
                  {location.name}
                </option>
              ))}
            </AccessField>
          )}
          {real && isNew && (
            <>
              <AccessField
                label="Temporary Password"
                required
                type={visible ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Temporary password"
                value={input.temporaryPassword ?? ''}
                maxLength={accountLimits.password}
                error={errors.temporaryPassword}
                onChange={change('temporaryPassword')}
              />
              <AccessField
                label="Confirm Temporary Password"
                required
                type={visible ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Temporary password"
                value={input.confirmTemporaryPassword ?? ''}
                maxLength={accountLimits.password}
                error={errors.confirmTemporaryPassword}
                onChange={change('confirmTemporaryPassword')}
              />
              <button
                type="button"
                className="av-access-cancel"
                onClick={() => fillPassword(generateTemporaryPassword())}
              >
                Generate secure temporary password
              </button>
              <button
                type="button"
                className="av-access-cancel"
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                {visible ? 'Hide' : 'Show'} temporary password
              </button>
            </>
          )}
          {real && (
            <AccessField
              label="Account Status"
              required
              value={input.accountStatus ?? 'Active'}
              error={errors.accountStatus}
              onChange={change('accountStatus')}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </AccessField>
          )}
        </div>
        <aside className="av-access-form-note">
          <h3>{text.noteTitle}</h3>
          {text.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </aside>
        <AccessErrors errors={errors} title="Review the account details" />
        <footer className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {saving ? 'Saving…' : text.submit}
          </button>
        </footer>
      </form>
    </AdminDialog>
  )
}

function formTitle(real: boolean, intent: Intent, account?: DirectoryAccount) {
  if (intent === 'invite') return real ? 'Create user' : 'Invite User'
  if (intent === 'role') return 'Change Assigned Role'
  return account?.status === 'Pending' ? 'Edit Invite Details' : 'Edit User Information'
}

/** The texts depend on the mode: only Real mode changes accounts that people sign in with. */
function formTexts(real: boolean, intent: Intent, account?: DirectoryAccount) {
  const isNew = intent === 'invite'
  const title = formTitle(real, intent, account)
  if (real)
    return {
      title,
      subtitle: 'Manage this Identity account and its assigned role.',
      noteTitle: 'Account security',
      notes: [
        isNew
          ? 'The account starts in required first-login setup. Share the temporary password through a secure channel; no email is sent by this action.'
          : 'Changing the work email signs the user out and requires verification of the corrected address.',
      ],
      submit: isNew ? 'Create user' : 'Save changes',
    }
  return {
    title,
    subtitle: isNew
      ? 'Invite a user to the AUREVIX workspace. Demo only; no email is sent.'
      : 'Edit this fictional account only. Login roles and real access remain unchanged.',
    noteTitle: isNew ? 'Invitation starts as Pending' : 'Demo changes only',
    notes: [
      'Assign a demo role and matching location.',
      isNew
        ? 'A pending record is created locally. No email or real access is granted.'
        : 'Changes last until reload or logout. No real account is modified.',
    ],
    submit: isNew ? 'Send Invitation' : 'Save demo changes',
  }
}
