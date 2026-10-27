import { useState, type FormEvent } from 'react'
import type { AdminSettingsService, PasswordInput } from '../settingsTypes'
import { passwordUnavailableMessage, validatePassword } from '../utils/settings'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'

const emptyPasswords: PasswordInput = { currentPassword: '', newPassword: '', confirmPassword: '' }
export function SettingsPasswordPanel({ service, onClose }: { service: AdminSettingsService; onClose: () => void }) {
  const [input, setInput] = useState<PasswordInput>({ ...emptyPasswords })
  const [errors, setErrors] = useState<Record<string, string>>({}), [pending, setPending] = useState(false)
  const change = (key: keyof PasswordInput, value: string) => { setInput(previous => ({ ...previous, [key]: value })); setErrors({}) }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const invalid = validatePassword(input)
    if (Object.keys(invalid).length) { setErrors(invalid); return }
    // No credentials are passed to the unavailable integration or stored in settings.
    setInput({ ...emptyPasswords }); setPending(true); setErrors({})
    try { await service.requestPasswordChange() }
    catch { setErrors({ form: passwordUnavailableMessage }) }
    finally { setPending(false) }
  }
  return <AdminDialog title="Change Password" subtitle="Preview only. Password changes unavailable; use fictional values." onClose={onClose} className="av-settings-password" >
    <form noValidate onSubmit={submit} autoComplete="off">
      <div className="av-settings-password-fields">
        <AccessField label="Current Password" required type="password" autoFocus autoComplete="current-password" value={input.currentPassword} placeholder="Enter current password" error={errors.currentPassword} onChange={value => change('currentPassword', value)} />
        <AccessField label="New Password" required type="password" autoComplete="new-password" value={input.newPassword} placeholder="Enter new password" error={errors.newPassword} onChange={value => change('newPassword', value)} />
        <AccessField label="Confirm New Password" required type="password" autoComplete="new-password" value={input.confirmPassword} placeholder="Confirm new password" error={errors.confirmPassword} onChange={value => change('confirmPassword', value)} />
      </div>
      <button type="submit" className="av-access-primary av-settings-password-submit" disabled={pending}>{pending ? 'Checking availability…' : 'Update Password'}</button>
      <AccessErrors errors={errors} />
    </form>
    <button type="button" className="av-settings-dialog-close" aria-label="Close password panel" onClick={onClose}>×</button>
  </AdminDialog>
}

export function SettingsSaveConfirmation({ onClose }: { onClose: () => void }) {
  return <AdminDialog title="Preference saved — demonstration only." subtitle="Actual persistence requires U14 and API work." onClose={onClose} className="av-settings-confirm">
    <div className="av-settings-confirm-icon" aria-hidden="true">✓</div><p className="av-settings-confirm-label">SUCCESS · DEMO</p>
    <button type="button" className="av-access-primary" onClick={onClose}>Close preview</button>
  </AdminDialog>
}
