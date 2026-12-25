import type { RealSession } from '../../../services/auth'
import { ChangePassword } from '../../shared'
import type { SharedPasswordAdapter } from '../../shared'
import { branchManagerPasswordRules, branchManagerPasswordStrength } from './passwordPolicy'

function branchPasswordAdapter({
  session,
  onExpired,
  onPasswordChanged,
  manager,
}: {
  session: RealSession
  onExpired: () => void
  onPasswordChanged?: () => void
  manager: boolean
}): SharedPasswordAdapter {
  return {
    supported: true,
    signsOut: true,
    // Both branch roles use the same ASP.NET Identity password policy.
    rules: branchManagerPasswordRules,
    strength: branchManagerPasswordStrength,
    changePassword: async (currentPassword, newPassword) => {
      let response: Response
      try {
        response = await fetch(
          manager ? '/api/branch/me/change-password' : '/api/auth/change-password',
          {
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + session.accessToken,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ currentPassword, newPassword }),
            cache: 'no-store',
          },
        )
      } catch {
        throw new Error('Could not reach the authentication service. Try again.')
      }
      if (response.status === 401) {
        onExpired()
        throw new Error('Your session expired. Sign in again.')
      }
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        throw new Error(
          result.message ?? 'Password change failed. Check your current password and try again.',
        )
      }
      if (onPasswordChanged) onPasswordChanged()
      else onExpired()
    },
  }
}

export function PasswordSettings(props: Parameters<typeof branchPasswordAdapter>[0]) {
  return <ChangePassword adapter={branchPasswordAdapter(props)} />
}
