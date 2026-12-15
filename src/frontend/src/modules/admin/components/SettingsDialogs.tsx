import { useState, type FormEvent } from 'react'
import type { AdminSettingsService, PasswordInput } from '../types/settingsTypes'
import { passwordUnavailableMessage, validatePassword } from '../utils/settings'
import { AuthServiceError } from '../../../services/auth'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'

const emptyPasswords: PasswordInput = { currentPassword: '', newPassword: '', confirmPassword: '' }
export function SettingsPasswordPanel({ service, onClose, onPasswordChanged, onAuthenticationFailure }: { service: AdminSettingsService; onClose: () => void; onPasswordChanged: () => void; onAuthenticationFailure: () => void }) {
  const [input, setInput] = useState<PasswordInput>({ ...emptyPasswords })
  const [errors, setErrors] = useState<Record<string, string>>({}), [pending, setPending] = useState(false)
  const change = (key: keyof PasswordInput, value: string) => { setInput(previous => ({ ...previous, [key]: value })); setErrors({}) }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    const invalid = validatePassword(input)
    if (Object.keys(invalid).length) { setErrors(invalid); return }
    const { currentPassword, newPassword } = input
    setInput({ ...emptyPasswords }); setPending(true); setErrors({})
    try {
      await service.changePassword(currentPassword, newPassword)
      onPasswordChanged()
    }
    catch (error) {
      if (error instanceof AuthServiceError && error.kind !== 'service') { onAuthenticationFailure(); return }
      setErrors({ form: error instanceof Error ? error.message : (service.mode === 'demo' ? passwordUnavailableMessage : 'Password could not be changed. Retry later.') })
    }
    finally { setPending(false) }
  }
  return <AdminDialog title="Change Password" subtitle={service.mode === 'demo' ? 'Preview only. Password changes unavailable; use fictional values.' : 'Verify your current password and choose a new password.'} onClose={onClose} className="av-settings-password" >
    <form noValidate onSubmit={submit} autoComplete="off">
      <div className="av-settings-password-fields">
        <AccessField label="Current Password" required type="password" autoFocus autoComplete="current-password" value={input.currentPassword} placeholder="Enter current password" error={errors.currentPassword} onChange={value => change('currentPassword', value)} />
        <AccessField label="New Password" required type="password" autoComplete="new-password" value={input.newPassword} placeholder="Enter new password" error={errors.newPassword} onChange={value => change('newPassword', value)} />
        <AccessField label="Confirm New Password" required type="password" autoComplete="new-password" value={input.confirmPassword} placeholder="Confirm new password" error={errors.confirmPassword} onChange={value => change('confirmPassword', value)} />
      </div>
      <button type="submit" className="av-access-primary av-settings-password-submit" disabled={pending}>{pending ? 'Updating…' : 'Update Password'}</button>
      <AccessErrors errors={errors} title={service.mode === 'demo' ? undefined : 'Review password requirements'} />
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
