import { useState, type FormEvent } from 'react'
import { PasswordField } from '../../../shared/auth/PasswordFields'
import {
  passwordRules as defaultRules,
  passwordStrength as defaultStrength,
} from '../../../shared/auth/passwordPolicy'
import { PasswordStrengthIndicator } from '../../../shared/auth/PasswordStrengthIndicator'
import { errorText } from '../../../utils/errorText'
import { validatePasswordChange } from './passwordValidation'
import type { SharedPasswordAdapter } from './types'

const emptyForm = { current: '', new: '', confirm: '' }
const passwordFields: { name: keyof typeof emptyForm; label: string }[] = [
  { name: 'current', label: 'Current password' },
  { name: 'new', label: 'New password' },
  { name: 'confirm', label: 'Confirm new password' },
]

export function ChangePassword({ adapter }: { adapter: SharedPasswordAdapter }) {
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [invalidField, setInvalidField] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  // A new key hides the passwords again after a change, when "Show" was pressed before.
  const [formVersion, setFormVersion] = useState(0)
  const rules = adapter.rules ?? defaultRules
  const strength = adapter.strength?.(form.new) ?? defaultStrength(form.new)

  const mismatch = form.confirm.length > 0 && form.confirm !== form.new

  const update = (name: keyof typeof emptyForm, value: string) => {
    setForm((current) => ({ ...current, [name]: value }))
    if (invalidField === name) {
      setInvalidField('')
      setError('')
    }
    setSuccess('')
  }

  const showError = (field: string, message: string) => {
    setInvalidField(field)
    setError(message)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!adapter.supported || !adapter.changePassword || busy) return
    const problem = validatePasswordChange(form.current, form.new, form.confirm, rules)
    if (problem) return showError(problem.field, problem.message)
    const adapterProblem = adapter.validate?.(form.current, form.new, form.confirm)
    if (adapterProblem) return showError('new', adapterProblem)

    setBusy(true)
    showError('', '')
    setSuccess('')
    try {
      await adapter.changePassword(form.current, form.new)
      setForm(emptyForm)
      setFormVersion((value) => value + 1)
      setSuccess(
        adapter.signsOut
          ? 'Password changed. Sign in again with your new password.'
          : 'Password changed successfully.',
      )
    } catch (reason) {
      const message = errorText(
        reason,
        'Password could not be changed. Check your current password and try again.',
      )
      showError(/current password is incorrect/i.test(message) ? 'current' : '', message)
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
          {passwordFields.map(({ name, label }) => (
            <PasswordField
              key={`${name}-${formVersion}`}
              name={name}
              label={label}
              current={name === 'current'}
              value={form[name]}
              onChange={(value) => update(name, value)}
              disabled={busy}
              invalid={invalidField === name || (name === 'confirm' && mismatch)}
              fieldClassName="sp-password-field"
              inputClassName="sp-password-input"
            />
          ))}
        </div>
        <PasswordStrengthIndicator value={form.new} rules={rules} strength={strength} />
        {mismatch && !error && (
          <p className="sp-profile-error" role="status">
            The new passwords do not match.
          </p>
        )}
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
