import { ChatPage as SharedChatPage } from '../../shared'
import { useWarehouseStaff } from '../data/warehouseStaffStore'

export function Chat() {
  const { chats, sendChatMessage, startNewChat } = useWarehouseStaff()
  const contacts = chats.map(({ id, name, username, role, initials }) => ({
    id,
    name,
    username,
    role,
    initials,
  }))
  return (
    <SharedChatPage
      conversations={chats.map(({ messages, ...chat }) => ({
        ...chat,
        messages: messages.map((message) => ({
          id: message.id,
          from: message.from === 'me' ? ('me' as const) : ('them' as const),
          text: message.body,
          time: message.time,
        })),
      }))}
      contacts={contacts}
      service={{
        sendMessage: async (id, text) => {
          sendChatMessage(id, text)
          return true
        },
        addContact: (contact) => {
          startNewChat(contact.name, contact.username, contact.role)
        },
      }}
    />
  )
}
