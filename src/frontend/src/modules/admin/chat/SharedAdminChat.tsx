import { ChatPage, type SharedChatContact, type SharedChatConversation } from '../../shared'
import { useAdminData } from '../hooks/useAdminData'
import type { AdminChatContact, AdminPrivateChatService, ChatConversation } from './types'

const messageTime = new Intl.DateTimeFormat('en-LK', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Colombo',
})

const toContact = (contact: AdminChatContact): SharedChatContact => ({
  id: contact.id,
  name: contact.name,
  username: `@${contact.username}`,
  role: contact.role,
  initials: contact.initials,
})

const toConversation = (
  contact: SharedChatContact,
  conversation: ChatConversation,
): SharedChatConversation => ({
  ...contact,
  unread: conversation.unread,
  messages: conversation.messages.map((message) => ({
    id: message.id,
    from: message.sender === 'self' ? 'me' : 'them',
    text: message.text,
    time: messageTime.format(new Date(message.at)),
  })),
})

/** The Demo chat of the Admin. Real mode uses SharedPrivateChatPage, which calls the chat API. */
export function SharedAdminChat({ service }: { service: AdminPrivateChatService }) {
  const { state, data, retry, setData } = useAdminData(service.load, 'Private Chat is unavailable.')
  const contacts = data?.contacts.map(toContact) ?? []
  const conversations =
    data?.conversations.flatMap((conversation) => {
      const contact = contacts.find((item) => item.id === conversation.contactId)
      return contact ? [toConversation(contact, conversation)] : []
    }) ?? []
  const open = async (id: string) => setData(await service.open(id))
  return (
    <ChatPage
      conversations={conversations}
      contacts={contacts}
      loading={state.status === 'loading'}
      error={state.status === 'error' ? state.message : undefined}
      onRetry={retry}
      service={{
        selectConversation: open,
        addContact: (contact) => open(contact.id),
        sendMessage: async (id, text) => {
          setData(await service.send(id, text, crypto.randomUUID()))
          return true
        },
      }}
    />
  )
}
