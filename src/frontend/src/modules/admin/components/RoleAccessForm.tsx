import { useState, type FormEvent } from 'react'
import { accessLevels, accessScopes, permissionNames } from '../types/accessTypes'
import type {
  AccessSnapshot,
  AdminAccessService,
  DirectoryRole,
  NewRoleInput,
  PermissionSetting,
} from '../types/accessTypes'
import { newRolePermissionKeys, unconfiguredPermissions } from '../data/mocks/accessData'
import { AccessValidationError, validateNewRole } from '../utils/access'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'

const descriptions: Partial<Record<string, string>> = {
  'userAccounts:No Access': 'No access to user management.',
  'productCatalog:View Only': 'Can view product information.',
  'branchInventory:View Only': 'Can view assigned branch stock.',
  'stockRequests:Create & View': 'Can create and view requests.',
  'stockAdjustments:Request Only': 'Can request adjustments for review.',
  'reportsAudit:No Access': 'No access to reports or audit logs.',
}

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
  const [step, setStep] = useState(role ? 1 : 0)
  const [input, setInput] = useState<NewRoleInput>({ name: '', description: '', scope: '' })
  const [permissions, setPermissions] = useState<PermissionSetting[]>(() =>
    role ? structuredClone(role.permissions) : unconfiguredPermissions(newRolePermissionKeys),
  )
  const [errors, setErrors] = useState<Record<string, string>>({}),
    [saving, setSaving] = useState(false)
  const change = (key: keyof NewRoleInput, value: string) => {
    setInput((previous) => ({ ...previous, [key]: value }))
    setErrors({})
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!role) {
      const invalid = validateNewRole(input, data)
      if (Object.keys(invalid).length) {
        setErrors(invalid)
        setStep(0)
        return
      }
    }
    if (step === 0) {
      setErrors({})
      setStep(1)
      return
    }
    setSaving(true)
    setErrors({})
    try {
      if (role) {
        await service.savePermissions(role.id, permissions)
        await onSaved(role.id)
      } else {
        const created = await service.createRole(input, permissions)
        await onSaved(created.id)
      }
      onClose()
    } catch (error) {
      setErrors(
        error instanceof AccessValidationError
          ? error.fields
          : { form: 'Could not save the demo role. Please retry.' },
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <AdminDialog
      title={step === 0 ? 'Create role' : 'Configure role access'}
      subtitle={
        step === 0
          ? 'Define a role for your organization. Demo role only.'
          : `${role?.name ?? input.name} · ${role?.scope ?? (role ? 'Scope not configured' : input.scope)}`
      }
      onClose={onClose}
      className="av-access-role-dialog"
    >
      <form noValidate onSubmit={submit}>
        {step === 0 ? (
          <>
            <span className="av-access-step">Step 1 of 2</span>
            <div className="av-access-role-fields">
              <AccessField
                label="Role name"
                required
                value={input.name}
                maxLength={80}
                autoFocus
                error={errors.name}
                onChange={(value) => change('name', value)}
              />
              <AccessField
                label="Description (optional)"
                value={input.description}
                maxLength={300}
                error={errors.description}
                onChange={(value) => change('description', value)}
              />
              <AccessField
                label="Access Scope"
                required
                value={input.scope}
                error={errors.scope}
                onChange={(value) => change('scope', value)}
              >
                <option value="">Select access scope</option>
                {accessScopes.map((scope) => (
                  <option key={scope}>{scope}</option>
                ))}
              </AccessField>
            </div>
            <p className="av-access-scope-help">
              Options: Organization-wide · Branch Level · Warehouse Level
            </p>
            <aside className="av-access-form-note">
              <h3>No Access Granted by Default</h3>
              <p>New demo roles start without permissions.</p>
              <p>Configure the illustrative access in the next step.</p>
            </aside>
          </>
        ) : (
          <>
            <p className="av-access-configure-note">
              {role
                ? 'Example permissions — edit the local demo settings below.'
                : 'Permissions begin unassigned.'}{' '}
              Real authorization is unchanged.
            </p>
            <div className="av-access-permission-fields">
              {permissions.map((setting, index) => (
                <div key={setting.key} className="av-access-permission-field">
                  <div>
                    <strong>{permissionNames[setting.key]}</strong>
                    <p>
                      {setting.level
                        ? (descriptions[`${setting.key}:${setting.level}`] ??
                          `Illustrative ${setting.level.toLowerCase()} setting.`)
                        : 'Not configured'}
                    </p>
                  </div>
                  <label>
                    <span className="av-dashboard-sr-only">
                      {permissionNames[setting.key]} access
                    </span>
                    <select
                      autoFocus={index === 0}
                      value={setting.level ?? ''}
                      onChange={(event) => {
                        const level = event.target.value as PermissionSetting['level']
                        setPermissions((previous) =>
                          previous.map((item) =>
                            item.key === setting.key ? { ...item, level: level || null } : item,
                          ),
                        )
                      }}
                    >
                      <option value="">Set access</option>
                      {accessLevels.map((level) => (
                        <option key={level}>{level}</option>
                      ))}
                    </select>
                  </label>
                </div>
              ))}
            </div>
          </>
        )}
        <AccessErrors errors={errors} />
        <footer className="av-access-dialog-actions">
          <button
            type="button"
            className="av-access-cancel"
            disabled={saving}
            onClick={() => {
              if (step === 1 && !role) {
                setErrors({})
                setStep(0)
              } else onClose()
            }}
          >
            {step === 0 ? 'Cancel' : 'Back'}
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {saving
              ? 'Saving demo…'
              : step === 0
                ? 'Next: Configure Access'
                : role
                  ? 'Save Permissions'
                  : 'Save role'}
          </button>
        </footer>
      </form>
    </AdminDialog>
  )
}
