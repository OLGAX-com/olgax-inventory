import { AuthServiceError, type RealSession, type User } from '../../../services/auth.ts'

export type SettingsAccount = User & { fullName: string; email: string }

export async function loadSettingsAccount(session: RealSession, signal: AbortSignal): Promise<SettingsAccount> {
  if (session.mode !== 'real' || session.setupStep || !session.accessToken)
    throw new AuthServiceError('Sign in again to load your account.', 'authentication')
  const response = await fetch('/api/auth/me/settings', {
    headers: { Authorization: `Bearer ${session.accessToken}` }, cache: 'no-store', signal,
  })
  if (response.status === 401 || response.status === 403)
    throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
  if (response.status === 404)
    throw new AuthServiceError('The Settings API was not found. Ask your administrator to update and restart the server, then retry.', 'service')
  if (!response.ok) throw new Error('Your account could not be loaded.')
  const account: SettingsAccount | null = await response.json()
  if (!account || account.id !== session.user.id || account.username !== session.user.username ||
      !Array.isArray(account.roles) || account.roles.length !== session.user.roles.length ||
      !session.user.roles.every(role => account.roles.includes(role)) ||
      typeof account.email !== 'string' || typeof account.fullName !== 'string') {
    throw new Error('The profile does not match your signed-in account.')
  }
  return account
}
