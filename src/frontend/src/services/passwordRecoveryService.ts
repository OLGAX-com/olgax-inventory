import { appMode } from '../app/config'

export type RecoveryRequest = { challengeId?: string; resendCooldownSeconds: number }
export type RecoveryVerify = { resetTicket: string; expiresInSeconds: number }

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const value = await response.json().catch(() => ({})) as T & { message?: string }
  if (!response.ok) throw new Error(value.message || 'Password recovery could not be completed.')
  return value
}

export const passwordRecoveryService = {
  async request(email: string): Promise<RecoveryRequest> {
    if (appMode === 'demo') throw new Error('Password recovery is unavailable in Demo mode. No real email or password is changed.')
    const value = await post<{ challengeId?: string; resendCooldownSeconds: number }>('/api/auth/forgot-password/request', { email })
    return value
  },
  async verify(challengeId: string, code: string): Promise<RecoveryVerify> {
    if (appMode === 'demo') throw new Error('Password recovery is unavailable in Demo mode.')
    return post('/api/auth/forgot-password/verify', { challengeId, code })
  },
  async reset(resetTicket: string, newPassword: string, confirmPassword: string): Promise<void> {
    if (appMode === 'demo') throw new Error('Password recovery is unavailable in Demo mode.')
    await post('/api/auth/forgot-password/reset', { resetTicket, newPassword, confirmPassword })
  },
}
