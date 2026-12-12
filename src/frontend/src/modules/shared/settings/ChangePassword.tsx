import { useState, type FormEvent } from 'react'
import type { SharedPasswordAdapter, SharedPasswordRule } from './types'

const defaultRules: SharedPasswordRule[] = [
  { id: 'length', label: 'At least 8 characters', test: value => value.length >= 8 },
  { id: 'upper', label: 'An uppercase letter', test: value => /[A-Z]/.test(value) },
  { id: 'lower', label: 'A lowercase letter', test: value => /[a-z]/.test(value) },
  { id: 'digit', label: 'A number', test: value => /[0-9]/.test(value) },
  { id: 'symbol', label: 'A special character', test: value => /[^\w]/.test(value) },
]

export function ChangePassword({ adapter }: { adapter: SharedPasswordAdapter }) {
  const [error, setError] = useState('')
  const [invalidField, setInvalidField] = useState('')
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState<Record<string, boolean>>({})
  const [newPassword, setNewPassword] = useState('')
  const [success, setSuccess] = useState('')
  const rules = adapter.rules ?? defaultRules
  const strength = adapter.strength?.(newPassword) ?? (() => {
    const score = rules.filter(rule => rule.test(newPassword)).length
    return { score, label: score <= 1 ? 'Weak' : score <= 3 ? 'Fair' : score === rules.length ? 'Strong' : 'Good' }
  })()

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!adapter.supported || !adapter.changePassword || busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const current = String(fields.get('current') ?? '')
    const next = String(fields.get('new') ?? '')
    const confirmation = String(fields.get('confirm') ?? '')
    if (!rules.every(rule => rule.test(next))) { setInvalidField('new'); setError('New password does not meet all listed requirements.'); return }
    if (next !== confirmation) { setInvalidField('confirm'); setError('The new passwords do not match.'); return }
    setBusy(true); setError(''); setInvalidField(''); setSuccess('')
    try {
      await adapter.changePassword(current, next)
      form.reset()
      setVisible({})
      setNewPassword('')
      setSuccess(adapter.signsOut ? 'Password changed. Sign in again with your new password.' : 'Password changed successfully.')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Password could not be changed. Check your current password and try again.'
      if (/current password is incorrect/i.test(message)) setInvalidField('current')
      setError(message)
    } finally { setBusy(false) }
  }

  if (!adapter.supported || !adapter.changePassword) return <section className="sp-settings-section"><header><h2>Change password</h2><p>Keep your account secure.</p></header><p className="sp-capability-note" role="status">{adapter.unavailableMessage ?? 'Password change is unavailable for this account. No credentials were changed.'}</p></section>

  return <section className="sp-settings-section"><header><h2>Change password</h2><p>Verify your current password before choosing a replacement.</p></header><form className="sp-password-form" onSubmit={event => void submit(event)}>
    <div className="sp-password-fields">{[['current','Current password','current-password'],['new','New password','new-password'],['confirm','Confirm new password','new-password']].map(([key,label,autocomplete]) => <label key={key}>{label}<span className="sp-password-input"><input name={key} type={visible[key] ? 'text' : 'password'} autoComplete={autocomplete} maxLength={1024} required disabled={busy} aria-invalid={invalidField === key} onChange={event => { if (key === 'new') setNewPassword(event.currentTarget.value); if (invalidField === key) { setInvalidField(''); setError('') }; setSuccess('') }}/><button type="button" disabled={busy} aria-label={`${visible[key] ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-pressed={Boolean(visible[key])} onClick={() => setVisible(value => ({ ...value, [key]: !value[key] }))}>{visible[key] ? 'Hide' : 'Show'}</button></span></label>)}</div>
    <aside className="sp-password-guidance"><div className="sp-password-strength"><strong>Password strength</strong><span>{strength.label}</span></div><div className="sp-password-meter" role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={rules.length} aria-valuenow={strength.score}>{rules.map((rule,index) => <i key={rule.id} className={index < strength.score ? 'is-met' : ''}/>)}</div><strong>Password requirements</strong><ul>{rules.map(rule => <li key={rule.id} aria-label={`${rule.label}: ${rule.test(newPassword) ? 'met' : 'not met'}`} className={rule.test(newPassword) ? 'is-met' : ''}><span aria-hidden="true">{rule.test(newPassword) ? '✓' : '○'}</span>{rule.label}</li>)}</ul></aside>
    {error && <p className="sp-profile-error" role="alert">{error}</p>}{success && <p className="sp-profile-feedback" role="status">{success}</p>}
    <footer><small>{adapter.signsOut ? 'Changing your password signs out active sessions.' : 'Your current password is never displayed.'}</small><button className="sp-button-primary" type="submit" disabled={busy}>{busy ? 'Updating password…' : 'Update password'}</button></footer>
  </form></section>
}