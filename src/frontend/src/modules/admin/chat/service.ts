import type { Session } from '../../../services/auth.ts'
import { demoUsers } from '../../../services/mock/data/demoUsers.ts'
import { MAX_CHAT_MESSAGE_LENGTH } from '../../purchasing/chat/service.ts'
import { adminChatContacts, adminChatConversations } from './data.ts'
import { chatUsernameError, normalizeChatUsername } from './utils.ts'
import type { AdminPrivateChatService, ChatConversation, ChatSnapshot } from './types.ts'

export { MAX_CHAT_MESSAGE_LENGTH }

const maximumDemoMessages = 200
const requestIdPattern = /^[a-zA-Z0-9-]{1,100}$/

/** The Demo chat keeps its messages in memory. It never uses the browser storage of another chat. */
export function createAdminPrivateChatService(session: Session): AdminPrivateChatService {
  const owner = {
    id: session.user.id,
    username: normalizeChatUsername(session.user.username),
    admin: session.user.roles.includes('Admin'),
    mode: session.mode,
  }
  const guard = () => {
    if (!owner.admin) throw new Error('Admin access is required for Admin Private Chat.')
    if (owner.mode !== 'demo')
      throw new Error(
        'Private Chat backend is unavailable in REAL mode. No demo contacts, messages or delivery are provided.',
      )
    const registered = demoUsers.find(
      (user) => user.role === 'Admin' && user.username === owner.username,
    )
    if (!registered || owner.id !== `demo-${registered.role}`)
      throw new Error('A registered authenticated Demo Admin identity is required.')
  }
  const contacts = structuredClone(
    adminChatContacts.filter(
      (person) => person.id !== owner.id && person.username !== owner.username,
    ),
  )
  let conversations: ChatConversation[] | null = null
  const requests = new Map<string, { contactId: string; text: string }>()
  const initialize = () => {
    guard()
    conversations ??= structuredClone(
      adminChatConversations.filter((item) =>
        contacts.some((person) => person.id === item.contactId),
      ),
    )
  }
  const authorized = (contactId: string) => {
    if (contactId === owner.id)
      throw new Error('You cannot start a private conversation with yourself.')
    if (!contacts.some((person) => person.id === contactId))
      throw new Error('This recipient is not in the permitted registered demo directory.')
  }
  const snapshot = (): ChatSnapshot => {
    initialize()
    return {
      contacts: structuredClone(contacts),
      conversations: structuredClone(conversations!),
      storageWarning: null,
    }
  }
  return {
    mode: session.mode,
    async load() {
      return snapshot()
    },
    async searchContacts(value) {
      initialize()
      const error = chatUsernameError(value, owner.username)
      if (error) throw new Error(error)
      const query = normalizeChatUsername(value)
      return structuredClone(contacts.filter((contact) => contact.username.includes(query)))
    },
    async open(contactId) {
      initialize()
      authorized(contactId)
      let conversation = conversations!.find((item) => item.contactId === contactId)
      if (!conversation) {
        conversation = { contactId, unread: 0, messages: [] }
        conversations!.push(conversation)
      }
      conversation.unread = 0
      return snapshot()
    },
    async markRead(contactId) {
      initialize()
      authorized(contactId)
      const conversation = conversations!.find((item) => item.contactId === contactId)
      if (!conversation) throw new Error('Open this conversation before marking it read.')
      conversation.unread = 0
      return snapshot()
    },
    async send(contactId, body, requestId) {
      initialize()
      authorized(contactId)
      const text = body.trim()
      if (!text || body.length > MAX_CHAT_MESSAGE_LENGTH)
        throw new Error(
          `Enter a message of 1–${MAX_CHAT_MESSAGE_LENGTH.toLocaleString('en-US')} characters.`,
        )
      if (requestId && !requestIdPattern.test(requestId))
        throw new Error('Invalid local message request.')
      // The page can send the same request twice. Only the first one adds a message.
      const previous = requestId ? requests.get(requestId) : undefined
      if (previous) {
        if (previous.contactId !== contactId || previous.text !== text)
          throw new Error('This message request was already used for different content.')
        return snapshot()
      }
      const conversation = conversations!.find((item) => item.contactId === contactId)
      if (!conversation) throw new Error('Open this conversation before saving a message.')
      if (conversation.messages.length >= maximumDemoMessages)
        throw new Error(
          `This demo allows ${maximumDemoMessages} messages per conversation. Start a fresh session to reset it.`,
        )
      conversation.messages.push({
        id: `local-${crypto.randomUUID()}`,
        sender: 'self',
        text,
        at: new Date().toISOString(),
        origin: 'local-only',
      })
      conversation.unread = 0
      if (requestId) requests.set(requestId, { contactId, text })
      return snapshot()
    },
    async reset() {
      guard()
      conversations = null
      requests.clear()
      return snapshot()
    },
  }
}
