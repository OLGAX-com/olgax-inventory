import { ChatPage as SharedChatPage } from '../../shared'
import { useStaff } from '../data/staffStore'

const directory = [
  { name: 'Sandeepa Dilmina', username: '@sandeepa.dilmina', role: 'Branch Manager · Moratuwa' },
  { name: 'Himath Kaveesha', username: '@himath.kaveesha', role: 'Admin' },
  { name: 'Amaya Perera', username: '@amaya.perera', role: 'Assistant Manager' },
  { name: 'Demo Supplier', username: '@demo.supplier', role: 'Supplier' },
]

const initials = (name: string) =>
  name
    .split(' ')
    .map((word) => word[0])
    .slice(0, 2)
    .join('')

export function Chat() {
  const { chats, addChatMessage, addChat } = useStaff()
  return (
    <SharedChatPage
      conversations={chats.map((chat) => ({
        ...chat,
        initials: initials(chat.name),
        messages: chat.messages.map((message) => ({
          id: message.id,
          from: message.from === 'me' ? ('me' as const) : ('them' as const),
          text: message.body,
          time: message.time,
        })),
      }))}
      contacts={directory.map((contact) => ({
        ...contact,
        id:
          chats.find((chat) => chat.username === contact.username)?.id ??
          contact.username.replace('@', ''),
        initials: initials(contact.name),
      }))}
      service={{
        sendMessage: async (id, text) => {
          addChatMessage(id, text)
          return true
        },
        addContact: (contact) => addChat(contact.name, contact.username, contact.role),
      }}
    />
  )
}
