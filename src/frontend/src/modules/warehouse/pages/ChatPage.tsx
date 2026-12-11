import { useWarehouse } from '../data/warehouseStore'
import { ChatPage as SharedChatPage } from '../../shared'

export function ChatPage({ initialChatId }: { initialChatId?: string }) {
  const { conversations, sendChatMessage, startNewChat } = useWarehouse()
  const contacts = conversations.map(({ id, name, username, role, initials }) => ({ id, name, username, role, initials }))
  return <SharedChatPage
    conversations={conversations.map(({ messages, ...conversation }) => ({
      ...conversation,
      messages: messages.map(message => ({ id: message.id, from: message.from, text: message.text, time: message.time })),
    }))}
    contacts={contacts}
    initialConversationId={initialChatId}
    service={{
      sendMessage: async (id, text) => { sendChatMessage(id, text); return true },
      addContact: contact => { startNewChat(contact.name, contact.username, contact.role) },
    }}
  />
}