import { readApiError, readErrorBody } from '../../../services/api/apiErrors.ts'
import { AuthServiceError, type Session } from '../../../services/auth.ts'

type ApiOptions = {
  /** Page name for messages, for example "Product Catalog". */
  name: string
  /** Shown when the server fails without a useful reason. */
  failure: string
  onSessionRejected?: (session: Session) => void
}
type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH'
  body?: unknown
  signal?: AbortSignal
  failure?: string
}

/** Returns one function for all Admin API calls, so each page handles errors in the same way. */
export function createAdminApi(session: Session | null, options: ApiOptions) {
  return async function request<T>(
    path: string,
    { method = 'GET', body, signal, failure = options.failure }: RequestOptions = {},
  ): Promise<T> {
    if (session?.mode !== 'real' || !session.accessToken)
      throw new AuthServiceError(
        `${options.name} requires an authenticated session. No demo fallback in REAL mode.`,
        'authentication',
      )
    const headers: Record<string, string> = { Authorization: `Bearer ${session.accessToken}` }
    if (body !== undefined) headers['Content-Type'] = 'application/json'

    let response: Response
    try {
      response = await fetch(path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
        signal,
      })
    } catch (error) {
      if (signal?.aborted) throw error
      throw new Error(
        `${options.name} could not reach the service. Check your connection and try again.`,
        { cause: error },
      )
    }

    if (response.status === 401) {
      options.onSessionRejected?.(session)
      throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
    }
    if (response.status === 403)
      throw new AuthServiceError('Current Admin access is required.', 'authorization')
    if (response.status >= 500) throw new Error(failure)
    if (!response.ok)
      throw new Error(
        readApiError(response.status, await readErrorBody(response), options.name).message,
      )
    // 204 and other empty answers have no JSON.
    return (await response.json().catch(() => null)) as T
  }
}

/** Every Admin service checks the role again, also in Demo mode. */
export function requireAdmin(session: Session, area: string) {
  if (!session.user.roles.includes('Admin'))
    throw new AuthServiceError(`Admin access is required for ${area}.`, 'authorization')
}
