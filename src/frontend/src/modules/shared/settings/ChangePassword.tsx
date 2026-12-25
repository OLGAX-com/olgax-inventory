import { PasswordStrengthIndicator } from '../../../shared/auth/PasswordStrengthIndicator'
import { PasswordField } from '../../../shared/auth/PasswordFields'
import {
  passwordRules as defaultRules,
  passwordStrength as defaultStrength,
} from '../../../shared/auth/passwordPolicy'
import { useState, type FormEvent } from 'react'
import type { SharedPasswordAdapter } from './types'
import { validatePasswordChange } from './passwordValidation'

export function ChangePassword({ adapter }: { adapter: SharedPasswordAdapter }) {
  const [error, setError] = useState('')
  const [invalidField, setInvalidField] = useState('')
  const [busy, setBusy] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [resetRevision, setResetRevision] = useState(0)
  const [success, setSuccess] = useState('')
  const rules = adapter.rules ?? defaultRules
  const strength = adapter.strength?.(newPassword) ?? defaultStrength(newPassword)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!adapter.supported || !adapter.changePassword || busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const current = String(fields.get('current') ?? '')
    const next = String(fields.get('new') ?? '')
    const confirmation = String(fields.get('confirm') ?? '')
    const validation = validatePasswordChange(current, next, confirmation, rules)
    if (validation) {
      setInvalidField(validation.field)
      setError(validation.message)
      return
    }
    const adapterError = adapter.validate?.(current, next, confirmation)
    if (adapterError) {
      setInvalidField('new')
      setError(adapterError)
      return
    }
    setBusy(true)
    setError('')
    setInvalidField('')
    setSuccess('')
    try {
      await adapter.changePassword(current, next)
      form.reset()
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setResetRevision((value) => value + 1)
      setSuccess(
        adapter.signsOut
          ? 'Password changed. Sign in again with your new password.'
          : 'Password changed successfully.',
      )
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : 'Password could not be changed. Check your current password and try again.'
      if (/current password is incorrect/i.test(message)) setInvalidField('current')
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  if (!adapter.supported || !adapter.changePassword)
    return (
      <section className="sp-settings-section">
        <header>
          <h2>Change password</h2>
          <p>Keep your account secure.</p>
        </header>
        <p className="sp-capability-note" role="status">
          {adapter.unavailableMessage ??
            'Password change is unavailable for this account. No credentials were changed.'}
        </p>
      </section>
    )

  return (
    <section className="sp-settings-section">
      <header>
        <h2>Change password</h2>
        <p>Verify your current password before choosing a replacement.</p>
      </header>
      <form className="sp-password-form" onSubmit={(event) => void submit(event)}>
        <div className="sp-password-fields">
          <PasswordField
            key={`current-${resetRevision}`}
            name="current"
            label="Current password"
            current
            value={currentPassword}
            onChange={(value) => {
              setCurrentPassword(value)
              if (invalidField === 'current') {
                setInvalidField('')
                setError('')
              }
              setSuccess('')
            }}
            disabled={busy}
            invalid={invalidField === 'current'}
            fieldClassName="sp-password-field"
            inputClassName="sp-password-input"
          />
          <PasswordField
            key={`new-${resetRevision}`}
            name="new"
            label="New password"
            value={newPassword}
            onChange={(value) => {
              setNewPassword(value)
              if (invalidField === 'new') {
                setInvalidField('')
                setError('')
              }
              setSuccess('')
            }}
            disabled={busy}
            invalid={invalidField === 'new'}
            fieldClassName="sp-password-field"
            inputClassName="sp-password-input"
          />
          <PasswordField
            key={`confirm-${resetRevision}`}
            name="confirm"
            label="Confirm new password"
            value={confirmPassword}
            onChange={(value) => {
              setConfirmPassword(value)
              if (invalidField === 'confirm') {
                setInvalidField('')
                setError('')
              }
              setSuccess('')
            }}
            disabled={busy}
            invalid={invalidField === 'confirm'}
            fieldClassName="sp-password-field"
            inputClassName="sp-password-input"
          />
        </div>
        <PasswordStrengthIndicator value={newPassword} rules={rules} strength={strength} />
        {error && (
          <p className="sp-profile-error" role="alert">
            {error}
          </p>
        )}
        {success && (
          <p className="sp-profile-feedback" role="status">
            {success}
          </p>
        )}
        <footer>
          <small>
            {adapter.signsOut
              ? 'Changing your password signs out active sessions.'
              : 'Your current password is never displayed.'}
          </small>
          <button className="sp-button-primary" type="submit" disabled={busy}>
            {busy ? 'Updating password…' : 'Update password'}
          </button>
        </footer>
      </form>
    </section>
  )
}
