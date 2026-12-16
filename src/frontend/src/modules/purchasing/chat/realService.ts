import type { RealSession } from '../../../services/auth.ts'
import type { ChatContact, ChatConversation, ChatMessage, ChatServiceOptions, ChatSnapshot, PrivateChatService } from './types.ts'
import type { SharedChatRole } from '../../shared/chat/types.ts'
import { MAX_CHAT_MESSAGE_LENGTH } from './limits.ts'

type ContactDto = { id: string; username: string; displayName: string; role: string }
type ContactPageDto = { items: ContactDto[]; page: number; pageSize: number; totalCount: number; hasMore: boolean }
type ConversationDto = {
  id: string; contactId: string; username: string; displayName: string; role: string
  unreadCount: number; lastMessageSequence: number; lastMessagePreview: string | null; lastMessageAtUtc: string | null
}
type MessageDto = {
  id: string; sequence: number; isMine: boolean; body: string
  createdAtUtc: string; clientMessageId: string
}
type MessagePageDto = { messages: MessageDto[]; hasMore: boolean; nextBeforeSequence: number | null }

export class ChatApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ChatApiError'
    this.status = status
  }
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || '?'
}

export function createRealPrivateChatService({ session, onSessionExpired, fetcher = fetch }: ChatServiceOptions): PrivateChatService {
  if (session.mode !== 'real') throw new Error('REAL chat requires an authenticated REAL session.')
  const realSession: RealSession = session
  const people = new Map<string, ChatContact>()
  const conversationIds = new Map<string, string>()
  const messageCache = new Map<string, ChatMessage[]>()
  const lastSequences = new Map<string, number>()
  const pendingMessageIds = new Map<string, { body: string; id: string }>()
  const olderMessagesAvailable = new Map<string, boolean>()
  let conversations: ConversationDto[] = []
  let expiredNotified = false
  let listVersion = 0

  const contactFromDto = (dto: ContactDto): ChatContact => {
    const contact = { id: dto.id, username: dto.username, name: dto.displayName, role: dto.role, initials: initials(dto.displayName) }
    people.set(contact.id, contact)
    return contact
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let response: Response
    try {
      response = await fetcher(`/api/chat${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${realSession.accessToken}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new ChatApiError('The chat backend is unavailable. Your message was not confirmed.', 0)
    }
    if (response.status === 401) {
      if (!expiredNotified) { expiredNotified = true; onSessionExpired?.() }
      throw new ChatApiError('Your session expired. Sign in again.', 401)
    }
    if (response.status === 403) throw new ChatApiError('Your account is not authorized to use this chat service.', 403)
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { message?: string; title?: string; detail?: string }
      if (response.status === 404) {
        const method = init.method ?? 'GET'
        const endpoint = path.split('?')[0]
        const message = endpoint.startsWith('/conversations/')
          ? 'This conversation is unavailable or you no longer have access to it.'
          : `The connected API returned 404 for ${method} /api/chat${endpoint}. Check that the running API includes shared chat.`
        throw new ChatApiError(body.message ?? message, 404)
      }
      throw new ChatApiError(body.message ?? body.detail ?? body.title ?? `Chat request failed (${response.status}).`, response.status)
    }
    if (response.status === 204) return undefined as T
    return await response.json() as T
  }

  function conversationFromDto(dto: ConversationDto): ChatConversation {
    const person = contactFromDto({ id: dto.contactId, username: dto.username, displayName: dto.displayName, role: dto.role })
    conversationIds.set(person.id, dto.id)
    return {
      contactId: person.id,
      conversationId: dto.id,
      unread: dto.unreadCount,
      messages: messageCache.get(person.id) ?? [],
      lastSequence: dto.lastMessageSequence,
      preview: dto.lastMessagePreview,
      hasOlderMessages: olderMessagesAvailable.get(person.id) ?? false,
    }
  }

  async function refreshList(signal?: AbortSignal): Promise<void> {
    const version = ++listVersion
    const result = await request<ConversationDto[]>('/conversations', { signal })
    if (signal?.aborted) throw new DOMException('Chat refresh cancelled.', 'AbortError')
    if (version !== listVersion) return
    conversations = result
    conversations.forEach(dto => { contactFromDto({ id: dto.contactId, username: dto.username, displayName: dto.displayName, role: dto.role }); conversationIds.set(dto.contactId, dto.id) })
  }

  async function readMessages(contactId: string, options: { afterSequence?: number; beforeSequence?: number; signal?: AbortSignal } = {}): Promise<MessagePageDto> {
    const conversationId = conversationIds.get(contactId)
    if (!conversationId) return { messages: [], hasMore: false, nextBeforeSequence: null }
    const query = new URLSearchParams({ pageSize: '100' })
    if (options.afterSequence !== undefined) query.set('afterSequence', String(options.afterSequence))
    if (options.beforeSequence !== undefined) query.set('beforeSequence', String(options.beforeSequence))
    const page = await request<MessagePageDto>(`/conversations/${encodeURIComponent(conversationId)}/messages?${query}`, { signal: options.signal })
    const existing = messageCache.get(contactId) ?? []
    const byId = new Map(existing.map(message => [message.id, message]))
    for (const dto of page.messages) byId.set(dto.id, {
      id: dto.id, sequence: dto.sequence, sender: dto.isMine ? 'self' : 'contact', text: dto.body,
      at: dto.createdAtUtc, origin: 'real', clientMessageId: dto.clientMessageId,
    })
    const messages = [...byId.values()].sort((first, second) => (first.sequence ?? 0) - (second.sequence ?? 0))
    messageCache.set(contactId, messages)
    if (messages.length) lastSequences.set(contactId, Math.max(lastSequences.get(contactId) ?? 0, messages.at(-1)!.sequence ?? 0))
    if (options.afterSequence === undefined) {
      olderMessagesAvailable.set(contactId, options.beforeSequence !== undefined
        ? page.hasMore
        : page.hasMore || olderMessagesAvailable.get(contactId) === true)
    }
    return page
  }

  const markConversationRead = (conversationId: string, contactId: string, signal?: AbortSignal) =>
    request<void>(`/conversations/${encodeURIComponent(conversationId)}/read`, {
      method: 'POST', body: JSON.stringify({ throughSequence: lastSequences.get(contactId) ?? 0 }), signal,
    })

  const snapshot = (): ChatSnapshot => ({
    contacts: [...people.values()],
    conversations: conversations.map(conversationFromDto),
    storageWarning: null,
  })

  async function searchContactPage(username: string, page: number, role?: SharedChatRole, signal?: AbortSignal) {
    const query = username.trim().replace(/^@/, '')
    const parameters = new URLSearchParams({ username: query, page: String(page), pageSize: '20' })
    if (role) parameters.set('role', role)
    const results = await request<ContactPageDto>(`/contacts?${parameters}`, { signal })
    return { ...results, items: results.items.map(contactFromDto) }
  }

  async function open(contactId: string): Promise<ChatSnapshot> {
    if (!people.has(contactId)) throw new ChatApiError('Choose an authorized contact from the active user directory.', 403)
    let conversationId = conversationIds.get(contactId)
    if (!conversationId) {
      const created = await request<ConversationDto>('/conversations', {
        method: 'POST', body: JSON.stringify({ contactId }),
      })
      conversationFromDto(created)
      conversationId = created.id
      await refreshList()
    }
      await readMessages(contactId)
    await markConversationRead(conversationId, contactId)
    await refreshList()
    return snapshot()
  }

  return {
    async load() {
      await refreshList()
      const first = conversations[0]
      if (first) {
        await readMessages(first.contactId)
        await markConversationRead(first.id, first.contactId)
        await refreshList()
      }
      return snapshot()
    },
    async searchContacts(username, role, signal) {
      return (await searchContactPage(username, 1, role, signal)).items
    },
    searchContactPage,
    open,
    async markRead(contactId) {
      const conversationId = conversationIds.get(contactId)
      if (!conversationId) throw new ChatApiError('Open the conversation before marking it as read.', 404)
      await markConversationRead(conversationId, contactId)
      await refreshList()
      return snapshot()
    },
    async send(contactId, body) {
      const text = body.trim()
      if (!text || body.length > MAX_CHAT_MESSAGE_LENGTH) throw new ChatApiError('Enter a message of 1–2,000 characters.', 400)
      const conversationId = conversationIds.get(contactId)
      if (!conversationId) throw new ChatApiError('Open the conversation before sending a message.', 404)
      let pending = pendingMessageIds.get(contactId)
      if (!pending || pending.body !== text) {
        pending = { body: text, id: crypto.randomUUID() }
        pendingMessageIds.set(contactId, pending)
      }
      await request<MessageDto>(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
        method: 'POST', body: JSON.stringify({ clientMessageId: pending.id, body: text }),
      })
      let page = await readMessages(contactId, { afterSequence: lastSequences.get(contactId) ?? 0 })
      let pages = 0
      while (page.hasMore && pages < 10) {
        page = await readMessages(contactId, { afterSequence: lastSequences.get(contactId) ?? 0 })
        pages++
      }
      if (page.hasMore) throw new ChatApiError('Message was saved, but the conversation is still catching up. Retry the send safely.', 0)
      await markConversationRead(conversationId, contactId)
      await refreshList()
      pendingMessageIds.delete(contactId)
      return snapshot()
    },
    async refresh(contactId, signal) {
      await refreshList(signal)
      const conversation = conversations.find(item => item.contactId === contactId)
      if (conversation && (conversation.lastMessageSequence > (lastSequences.get(contactId) ?? 0) || conversation.unreadCount > 0)) {
        let page = await readMessages(contactId, { afterSequence: lastSequences.get(contactId) ?? 0, signal })
        let pages = 0
        while (page.hasMore && pages < 10) {
          page = await readMessages(contactId, { afterSequence: lastSequences.get(contactId) ?? 0, signal })
          pages++
        }
        if (page.hasMore) return snapshot()
        if (conversation.unreadCount > 0) {
          await markConversationRead(conversation.id, contactId, signal)
          await refreshList(signal)
        }
      }
      return snapshot()
    },
    async loadOlder(contactId) {
      const oldest = messageCache.get(contactId)?.[0]?.sequence
      if (!oldest || !olderMessagesAvailable.get(contactId)) return snapshot()
      await readMessages(contactId, { beforeSequence: oldest })
      return snapshot()
    },
    async reset() { throw new ChatApiError('Reset is available only for fictional demo chat data.', 403) },
  }
}
