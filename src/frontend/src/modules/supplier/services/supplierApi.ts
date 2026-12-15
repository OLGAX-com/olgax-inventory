import type { RealSession } from '../../../services/auth'
import type { Workspace } from '../types/portal'

export function supplierApi(session: RealSession, buyer = false) {
  if (
    session.mode !== 'real' ||
    session.setupStep ||
    !session.accessToken ||
    !session.user.roles.includes(buyer ? 'PurchasingManager' : 'Supplier')
  )
    throw new Error('Invalid portal session.')
  const base = buyer ? '/api/purchasing/supplier-portal' : '/api/supplier'
  async function request(path: string, body?: object, signal?: AbortSignal) {
    const response = await fetch(path, {
      method: body ? (path.endsWith('/profile') ? 'PUT' : 'POST') : 'GET',
      headers: {
        Authorization: 'Bearer ' + session.accessToken,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal,
    })
    if (response.status === 401 || response.status === 403) throw new SessionEnded()
    if (!response.ok) {
      const detail = await response.json().catch(() => null)
      throw new Error(
        response.status === 429
          ? 'Too many requests. Please wait and retry.'
          : response.status >= 500
            ? 'The service is unavailable. Please retry.'
            : (detail?.message ?? 'Check the details or refresh the workspace.'),
      )
    }
    return response
  }
  return {
    load: async (signal?: AbortSignal): Promise<Workspace> => {
      const data = await (await request(base + (buyer ? '' : '/workspace'), undefined, signal)).json()
      if (
        !data?.profile?.username ||
        data.profile.username !== session.user.username ||
        ![data.orders, data.events, data.contacts, data.proposals].every(Array.isArray) ||
        (buyer && !Array.isArray(data.drafts))
      )
        throw new Error('Invalid supplier workspace response.')
      return data
    },
    save: (path: string, body: object) => request(base + '/' + path, body),
    password: (currentPassword: string, newPassword: string) =>
      request('/api/auth/change-password', { currentPassword, newPassword }),
  }
}
export class SessionEnded extends Error {}
