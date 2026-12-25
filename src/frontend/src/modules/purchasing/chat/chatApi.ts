import type { RealSession } from '../../../services/auth.ts'
import { readApiError, readErrorBody } from '../../../services/api/apiErrors.ts'

export type ContactDto = {
  id: string
  username: string
  displayName: string
  role: string
  setupPending?: boolean
  contactActive?: boolean
}

export type ContactPageDto = {
  items: ContactDto[]
  page: number
  pageSize: number
  totalCount: number
  hasMore: boolean
}

export type ConversationDto = {
  id: string
  contactId: string
  username: string
  displayName: string
  role: string
  unreadCount: number
  lastMessageSequence: number
  lastMessagePreview: string | null
  lastMessageAtUtc: string | null
  setupPending?: boolean
  contactActive?: boolean
  clearedThroughSequence?: number
}

export type MessageDto = {
  id: string
  sequence: number
  isMine: boolean
  body: string
  createdAtUtc: string
  clientMessageId: string
}

export type MessagePageDto = {
  messages: MessageDto[]
  hasMore: boolean
  nextBeforeSequence: number | null
  clearedThroughSequence?: number
}

export class ChatApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ChatApiError'
    this.status = status
  }
}

export type ChatRequest = <T>(path: string, init?: RequestInit) => Promise<T>

function notFoundMessage(method: string, endpoint: string) {
  return endpoint.startsWith('/conversations/')
    ? 'This conversation is unavailable or you no longer have access to it.'
    : `The connected API returned 404 for ${method} /api/chat${endpoint}. Check that the running API includes shared chat.`
}

/** Creates the function that sends authenticated chat requests and explains their errors. */
export function createChatRequest(
  session: RealSession,
  fetcher: typeof fetch,
  onSessionExpired?: () => void,
): ChatRequest {
  let expiredNotified = false

  return async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    let response: Response
    try {
      response = await fetcher(`/api/chat${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        },
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new ChatApiError('The chat backend is unavailable. Your message was not confirmed.', 0)
    }
    const { status } = response
    if (status === 204) return undefined as T
    if (response.ok) return (await response.json()) as T

    if (status === 401) {
      // Several requests can fail at the same time, but the user is signed out only once.
      if (!expiredNotified) onSessionExpired?.()
      expiredNotified = true
      throw new ChatApiError('Your session expired. Sign in again.', status)
    }
    if (status === 403)
      throw new ChatApiError('Your account is not authorized to use this chat service.', status)
    const body = await readErrorBody(response)
    if (status === 404 && !(body as { message?: string } | null)?.message)
      throw new ChatApiError(notFoundMessage(init.method ?? 'GET', path.split('?')[0]), status)
    throw new ChatApiError(readApiError(status, body, 'chat').message, status)
  }
}
