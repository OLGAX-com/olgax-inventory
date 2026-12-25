import { chatContacts, chatConversations } from './fixtures.ts'
import type {
  ChatConversation,
  ChatMessage,
  ChatServiceOptions,
  ChatSnapshot,
  PrivateChatService,
} from './types.ts'
import { MAX_CHAT_MESSAGE_LENGTH } from './limits.ts'
import { createRealPrivateChatService } from './realService.ts'

export const CHAT_STORAGE_PREFIX = 'aurevix.purchasing.private-chat.v1:'
export { MAX_CHAT_MESSAGE_LENGTH } from './limits.ts'
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const validMessage = (value: unknown): value is ChatMessage =>
  record(value) &&
  typeof value.id === 'string' &&
  value.id.length > 0 &&
  value.id.length <= 100 &&
  (value.sender === 'self' || value.sender === 'contact') &&
  typeof value.text === 'string' &&
  !!value.text.trim() &&
  value.text.length <= MAX_CHAT_MESSAGE_LENGTH &&
  typeof value.at === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?(Z|[+-]\d{2}:\d{2})$/.test(value.at) &&
  Number.isFinite(Date.parse(value.at)) &&
  new Date(value.at.slice(0, 10) + 'T00:00:00Z').toISOString().slice(0, 10) ===
    value.at.slice(0, 10) &&
  (value.origin === 'sample' || value.origin === 'local-only') &&
  (value.origin !== 'local-only' || value.sender === 'self')

export function createPrivateChatService(options: ChatServiceOptions): PrivateChatService {
  const { session, storage = () => window.localStorage } = options
  if (session.mode === 'real') {
    return createRealPrivateChatService(options)
  }
  const contacts = chatContacts.filter(
    (contact) => contact.username !== session.user.username.trim().toLowerCase(),
  )
  const key =
    CHAT_STORAGE_PREFIX +
    encodeURIComponent(session.user.id) +
    ':' +
    encodeURIComponent(session.user.username)
  const seed = () =>
    structuredClone(
      chatConversations.filter((conversation) =>
        contacts.some((contact) => contact.id === conversation.contactId),
      ),
    )
  let conversations = seed()
  let initialized = false
  let blocked = false
  let storageWarning: string | null = null
  const authorized = (id: string) => {
    if (!contacts.some((contact) => contact.id === id))
      throw new Error('This contact is not available in the authorized demo directory.')
  }
  function validConversations(value: unknown): value is ChatConversation[] {
    if (!Array.isArray(value) || value.length > contacts.length) return false
    const ids = new Set<string>()
    const messageIds = new Set<string>()
    return value.every((item) => {
      if (
        !record(item) ||
        typeof item.contactId !== 'string' ||
        ids.has(item.contactId) ||
        !contacts.some((contact) => contact.id === item.contactId) ||
        !Array.isArray(item.messages) ||
        item.messages.length > 200 ||
        !Number.isInteger(item.unread) ||
        Number(item.unread) < 0
      )
        return false
      ids.add(item.contactId)
      if (
        !item.messages.every((message) => {
          if (!validMessage(message) || messageIds.has(message.id)) return false
          // Restored incoming messages must be exact fixtures, never invented delivery from another user.
          if (
            message.origin === 'sample' &&
            !chatConversations
              .find((conversation) => conversation.contactId === item.contactId)
              ?.messages.some(
                (sample) =>
                  sample.id === message.id &&
                  sample.sender === message.sender &&
                  sample.text === message.text &&
                  sample.at === message.at &&
                  sample.origin === message.origin,
              )
          )
            return false
          messageIds.add(message.id)
          return true
        })
      )
        return false
      return (
        Number(item.unread) <=
        item.messages.filter((message) => message.sender === 'contact').length
      )
    })
  }
  function initialize() {
    if (initialized) return
    initialized = true
    try {
      const raw = storage().getItem(key)
      if (raw === null) return
      if (raw.length > 2500000) throw new Error('Oversized demo storage')
      const saved: unknown = JSON.parse(raw)
      if (
        !record(saved) ||
        saved.version !== 1 ||
        saved.owner !== session.user.id ||
        !validConversations(saved.conversations)
      )
        throw new Error('Invalid demo storage')
      conversations = saved.conversations
    } catch {
      blocked = true
      storageWarning =
        'Saved chat data could not be read or validated. It has not been overwritten. Changes stay in memory until Reset Chat Demo succeeds.'
    }
  }
  function snapshot(): ChatSnapshot {
    initialize()
    return {
      contacts: structuredClone(contacts),
      conversations: structuredClone(conversations),
      storageWarning,
    }
  }
  function persist() {
    if (blocked) return
    try {
      storage().setItem(key, JSON.stringify({ version: 1, owner: session.user.id, conversations }))
      storageWarning = null
    } catch {
      storageWarning =
        'Browser storage could not save these messages. They remain in this session only; nothing was delivered.'
    }
  }
  return {
    async load() {
      return snapshot()
    },
    async searchContacts(username) {
      initialize()
      const query = username.trim().replace(/^@/, '').toLowerCase()
      return structuredClone(contacts.filter((contact) => contact.username.includes(query)))
    },
    async searchContactPage(username, page) {
      initialize()
      const query = username.trim().replace(/^@/, '').toLowerCase()
      const matches = contacts.filter(
        (contact) => !query || `${contact.username} ${contact.name}`.toLowerCase().includes(query),
      )
      const pageSize = 20
      return {
        items: structuredClone(matches.slice((page - 1) * pageSize, page * pageSize)),
        page,
        pageSize,
        totalCount: matches.length,
        hasMore: page * pageSize < matches.length,
      }
    },
    async open(contactId) {
      initialize()
      authorized(contactId)
      if (!conversations.some((item) => item.contactId === contactId))
        conversations.push({ contactId, unread: 0, messages: [] })
      else
        conversations = conversations.map((item) =>
          item.contactId === contactId ? { ...item, unread: 0 } : item,
        )
      persist()
      return snapshot()
    },
    async markRead(contactId) {
      initialize()
      authorized(contactId)
      conversations = conversations.map((item) =>
        item.contactId === contactId ? { ...item, unread: 0 } : item,
      )
      persist()
      return snapshot()
    },
    async send(contactId, body) {
      initialize()
      authorized(contactId)
      const text = body.trim()
      if (!text || body.length > MAX_CHAT_MESSAGE_LENGTH)
        throw new Error('Enter a message of 1–2,000 characters.')
      const conversation = conversations.find((item) => item.contactId === contactId)
      if (!conversation) throw new Error('Open this conversation before saving a message.')
      if (conversation.messages.length >= 200)
        throw new Error(
          'This demo allows 200 messages per conversation. Reset Chat Demo to start again.',
        )
      conversation.messages.push({
        id: `local-${crypto.randomUUID()}`,
        sender: 'self',
        text,
        at: new Date().toISOString(),
        origin: 'local-only',
      })
      persist()
      return snapshot()
    },
    async reset() {
      initialized = true
      conversations = seed()
      blocked = false
      try {
        storage().removeItem(key)
        storageWarning = null
      } catch {
        blocked = true
        storageWarning =
          'Chat was reset in memory, but browser storage could not be cleared. Older messages may return after reload.'
      }
      return snapshot()
    },
  }
}
