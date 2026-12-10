import { useState } from 'react'
import type { RealSession } from '../../../services/auth'
export function PasswordSettings({
  session,
  onExpired,
  manager,
}: {
  session: RealSession
  onExpired: () => void
  manager: boolean
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [reveal, setReveal] = useState(false)
  return (
    <section className={manager ? 'bp-panel' : 'bs-panel'}>
      <div className={manager ? 'bp-panel-head' : 'bs-panel-head'}><div><h2>Change password</h2><p>Keep your account secure by updating your password regularly.</p></div></div>
    <form className={manager ? 'bp-profile-grid bp-profile-grid--two' : 'bs-form-grid'}
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget,
          fields = new FormData(form)
        if (fields.get('new') !== fields.get('confirm')) {
          setError('The new passwords do not match.')
          return
        }
        setBusy(true)
        setError('')
        try {
          const response = await fetch('/api/auth/change-password', {
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + session.accessToken,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              currentPassword: fields.get('current'),
              newPassword: fields.get('new'),
            }),
          })
          if (response.ok || response.status === 401) {
            form.reset()
            onExpired()
            return
          }
          const result = await response.json().catch(() => ({}))
          setError(
            result.message ??
              'Password change failed. Check your current password and the password policy.'
          )
        } catch {
          setError('Could not reach the authentication service.')
        } finally {
          setBusy(false)
        }
      }}
    >
      {[
        ['current', 'Current password'],
        ['new', 'New password'],
        ['confirm', 'Confirm new password'],
      ].map(([name, label]) => (
        <label key={name}>
          {label}
          <input
            type={reveal ? 'text' : 'password'}
            name={name}
            autoComplete={name === 'current' ? 'current-password' : 'new-password'}
            maxLength={1024}
            required
          />
        </label>
      ))}
      <div className={manager ? 'bp-password-hint' : 'bs-info'}><b>Password requirements</b><small>At least 8 characters. Your Identity policy also requires a digit, uppercase, lowercase, and symbol.</small></div>
      <button type="button" className={manager ? 'bp-secondary' : 'bs-link'} onClick={() => setReveal((value) => !value)}>{reveal ? 'Hide' : 'Show'} passwords</button>
      <button disabled={busy} className={manager ? 'bp-primary' : 'bs-primary'}>Change password and sign in again</button>
      {error && <p role="alert">{error}</p>}
    </form>
    </section>
  )
}
