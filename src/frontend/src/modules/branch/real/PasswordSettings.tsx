import { useState } from 'react'
import type { RealSession } from '../../../services/auth'
export function PasswordSettings({
  session,
  onExpired,
}: {
  session: RealSession
  onExpired: () => void
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  return (
    <form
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
      <h3>Change password</h3>
      {[
        ['current', 'Current password'],
        ['new', 'New password'],
        ['confirm', 'Confirm new password'],
      ].map(([name, label]) => (
        <label key={name}>
          {label}
          <input
            type="password"
            name={name}
            autoComplete={name === 'current' ? 'current-password' : 'new-password'}
            maxLength={1024}
            required
          />
        </label>
      ))}
      <button disabled={busy}>Change password and sign in again</button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
