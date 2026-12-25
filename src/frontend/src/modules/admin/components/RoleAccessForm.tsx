import { useState, type FormEvent } from 'react'
import { newRolePermissionKeys, unconfiguredPermissions } from '../data/mocks/accessData'
import { useFormSave } from '../hooks/useFormSave'
import {
  accessLevels,
  accessScopes,
  permissionNames,
  type AccessSnapshot,
  type AdminAccessService,
  type DirectoryRole,
  type NewRoleInput,
  type PermissionSetting,
} from '../types/accessTypes'
import { validateNewRole } from '../utils/access'
import { roleLimits } from '../utils/adminLimits'
import { hasErrors } from '../utils/fieldErrors'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'

const levelDescriptions: Partial<Record<string, string>> = {
  'userAccounts:No Access': 'No access to user management.',
  'productCatalog:View Only': 'Can view product information.',
  'branchInventory:View Only': 'Can view assigned branch stock.',
  'stockRequests:Create & View': 'Can create and view requests.',
  'stockAdjustments:Request Only': 'Can request adjustments for review.',
  'reportsAudit:No Access': 'No access to reports or audit logs.',
}
function describeLevel({ key, level }: PermissionSetting) {
  if (!level) return 'Not configured'
  return levelDescriptions[`${key}:${level}`] ?? `${level} setting.`
}

/**
 * Edits the access settings of a role. A new role has a first step for its name and scope.
 * Only the Demo mode can add a role: the API has seven fixed roles.
 */
export function RoleAccessForm({
  data,
  service,
  role,
  onClose,
  onSaved,
}: {
  data: AccessSnapshot
  service: AdminAccessService
  role?: DirectoryRole
  onClose: () => void
  onSaved: (id: string) => Promise<void>
}) {
  const [step, setStep] = useState<'details' | 'access'>(role ? 'access' : 'details')
  const [input, setInput] = useState<NewRoleInput>({ name: '', description: '', scope: '' })
  const [permissions, setPermissions] = useState<PermissionSetting[]>(() =>
    role ? structuredClone(role.permissions) : unconfiguredPermissions(newRolePermissionKeys),
  )
  const { errors, setErrors, saving, save } = useFormSave('The role could not be saved. Try again.')
  const change = (key: keyof NewRoleInput) => (value: string) => {
    setInput((previous) => ({ ...previous, [key]: value }))
    setErrors({})
  }
  const changeLevel = (changed: PermissionSetting, level: PermissionSetting['level']) =>
    setPermissions((previous) =>
      previous.map((item) => (item.key === changed.key ? { ...item, level } : item)),
    )

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!role) {
      const invalid = validateNewRole(input, data)
      setErrors(invalid)
      if (hasErrors(invalid)) return setStep('details')
    }
    if (step === 'details') return setStep('access')
    void save(async () => {
      if (role) await service.savePermissions(role.id, permissions)
      const id = role?.id ?? (await service.createRole(input, permissions)).id
      await onSaved(id)
      onClose()
    })
  }
  function goBack() {
    if (step === 'details' || role) return onClose()
    setErrors({})
    setStep('details')
  }
  const submitLabel = () => {
    if (saving) return 'Saving…'
    if (step === 'details') return 'Next: Configure Access'
    return role ? 'Save Permissions' : 'Save role'
  }

  return (
    <AdminDialog
      title={step === 'details' ? 'Create role' : 'Configure role access'}
      subtitle={
        step === 'details'
          ? 'Define a role for your organization. Demo role only.'
          : `${role?.name ?? input.name} · ${role ? (role.scope ?? 'Scope not configured') : input.scope}`
      }
      onClose={onClose}
      className="av-access-role-dialog"
    >
      <form noValidate onSubmit={submit}>
        {step === 'details' ? (
          <RoleDetailFields input={input} errors={errors} change={change} />
        ) : (
          <>
            <p className="av-access-configure-note">{accessNote(service.mode === 'real', role)}</p>
            <div className="av-access-permission-fields">
              {permissions.map((setting, index) => (
                <PermissionField
                  key={setting.key}
                  setting={setting}
                  autoFocus={index === 0}
                  onChange={(level) => changeLevel(setting, level)}
                />
              ))}
            </div>
          </>
        )}
        <AccessErrors errors={errors} />
        <footer className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" disabled={saving} onClick={goBack}>
            {step === 'details' ? 'Cancel' : 'Back'}
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {submitLabel()}
          </button>
        </footer>
      </form>
    </AdminDialog>
  )
}

function accessNote(real: boolean, role?: DirectoryRole) {
  if (real) return 'Edit the stored settings below. Real authorization is unchanged.'
  return role
    ? 'Example permissions — edit the local demo settings below. Real authorization is unchanged.'
    : 'Permissions begin unassigned. Real authorization is unchanged.'
}

function RoleDetailFields({
  input,
  errors,
  change,
}: {
  input: NewRoleInput
  errors: Record<string, string>
  change: (key: keyof NewRoleInput) => (value: string) => void
}) {
  return (
    <>
      <span className="av-access-step">Step 1 of 2</span>
      <div className="av-access-role-fields">
        <AccessField
          label="Role name"
          placeholder="e.g. Stock Auditor"
          required
          value={input.name}
          maxLength={roleLimits.name}
          autoFocus
          error={errors.name}
          onChange={change('name')}
        />
        <AccessField
          label="Description (optional)"
          placeholder="Describe this role"
          value={input.description}
          maxLength={roleLimits.description}
          error={errors.description}
          onChange={change('description')}
        />
        <AccessField
          label="Access Scope"
          required
          value={input.scope}
          error={errors.scope}
          onChange={change('scope')}
        >
          <option value="">Select access scope</option>
          {accessScopes.map((scope) => (
            <option key={scope}>{scope}</option>
          ))}
        </AccessField>
      </div>
      <p className="av-access-scope-help">Options: {accessScopes.join(' · ')}</p>
      <aside className="av-access-form-note">
        <h3>No Access Granted by Default</h3>
        <p>New demo roles start without permissions.</p>
        <p>Configure the illustrative access in the next step.</p>
      </aside>
    </>
  )
}

function PermissionField({
  setting,
  autoFocus,
  onChange,
}: {
  setting: PermissionSetting
  autoFocus: boolean
  onChange: (level: PermissionSetting['level']) => void
}) {
  const name = permissionNames[setting.key]
  return (
    <div className="av-access-permission-field">
      <div>
        <strong>{name}</strong>
        <p>{describeLevel(setting)}</p>
      </div>
      <label>
        <span className="av-dashboard-sr-only">{name} access</span>
        <select
          autoFocus={autoFocus}
          value={setting.level ?? ''}
          onChange={(event) => onChange((event.target.value || null) as PermissionSetting['level'])}
        >
          <option value="">Set access</option>
          {accessLevels.map((level) => (
            <option key={level}>{level}</option>
          ))}
        </select>
      </label>
    </div>
  )
}
