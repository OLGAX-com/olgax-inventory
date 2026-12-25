import type { RealSession } from '../../../services/auth'
import type {
  SupplierOffer,
  SupplierOfferInput,
  SupplierOfferPage,
  SupplierOfferProduct,
  SupplierOfferRevision,
  Workspace,
} from '../types/portal'

export function supplierApi(session: RealSession, buyer = false) {
  if (
    session.mode !== 'real' ||
    session.setupStep ||
    !session.accessToken ||
    !session.user.roles.includes(buyer ? 'PurchasingManager' : 'Supplier')
  )
    throw new Error('Invalid portal session.')
  const base = buyer ? '/api/purchasing/supplier-portal' : '/api/supplier'
  const requireSupplierOfferAccess = () => {
    if (buyer)
      throw new Error('Supplier offer operations are unavailable in the Purchasing workspace.')
  }
  async function request(path: string, body?: object, signal?: AbortSignal, method?: string) {
    const response = await fetch(path, {
      method: method ?? (body ? (path.endsWith('/profile') ? 'PUT' : 'POST') : 'GET'),
      headers: {
        Authorization: 'Bearer ' + session.accessToken,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal,
    })
    if (response.status === 401) throw new SessionEnded()
    if (response.status === 403) throw new Error('You are not authorized to perform this action.')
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
      const data = await (
        await request(base + (buyer ? '' : '/workspace'), undefined, signal)
      ).json()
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
    loadOfferProducts: async (signal?: AbortSignal): Promise<SupplierOfferProduct[]> => {
      requireSupplierOfferAccess()
      return await (await request('/api/supplier/offers/products', undefined, signal)).json()
    },
    loadOffers: async (
      page = 1,
      pageSize = 100,
      signal?: AbortSignal,
    ): Promise<SupplierOfferPage> => {
      requireSupplierOfferAccess()
      return await (
        await request(`/api/supplier/offers?page=${page}&pageSize=${pageSize}`, undefined, signal)
      ).json()
    },
    loadAllOffers: async (signal?: AbortSignal): Promise<SupplierOffer[]> => {
      requireSupplierOfferAccess()
      const first = (await (
        await request('/api/supplier/offers?page=1&pageSize=100', undefined, signal)
      ).json()) as SupplierOfferPage
      const pageCount = Math.ceil(first.total / first.pageSize)
      const remaining = await Promise.all(
        Array.from({ length: Math.max(0, pageCount - 1) }, async (_, index) => {
          const page = index + 2
          return (await (
            await request(
              `/api/supplier/offers?page=${page}&pageSize=${first.pageSize}`,
              undefined,
              signal,
            )
          ).json()) as SupplierOfferPage
        }),
      )
      const seen = new Set<string>()
      return [...first.items, ...remaining.flatMap((result) => result.items)].filter((offer) => {
        if (seen.has(offer.id)) return false
        seen.add(offer.id)
        return true
      })
    },
    saveOffer: async (input: SupplierOfferInput, offer?: SupplierOffer): Promise<SupplierOffer> => {
      requireSupplierOfferAccess()
      return await (
        await request(
          offer ? `/api/supplier/offers/${encodeURIComponent(offer.id)}` : '/api/supplier/offers',
          offer ? { ...input, version: offer.version } : input,
          undefined,
          offer ? 'PUT' : 'POST',
        )
      ).json()
    },
    withdrawOffer: async (offer: SupplierOffer): Promise<SupplierOffer> => {
      requireSupplierOfferAccess()
      return await (
        await request(`/api/supplier/offers/${encodeURIComponent(offer.id)}/withdraw`, {
          version: offer.version,
        })
      ).json()
    },
    offerHistory: async (id: string): Promise<SupplierOfferRevision[]> => {
      requireSupplierOfferAccess()
      return await (await request(`/api/supplier/offers/${encodeURIComponent(id)}/history`)).json()
    },
    password: (currentPassword: string, newPassword: string) =>
      request('/api/auth/change-password', { currentPassword, newPassword }),
  }
}
export type SupplierApi = ReturnType<typeof supplierApi>

/** The access token is no longer valid, so the user must sign in again. */
export class SessionEnded extends Error {}

/** The browser reports a failed connection as a TypeError with a technical text. */
export function supplierErrorMessage(
  reason: unknown,
  fallback = 'Cannot reach the server. Please retry.',
) {
  return reason instanceof Error && !(reason instanceof TypeError) ? reason.message : fallback
}
