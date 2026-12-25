import { seedChats, type Conversation, type ChatMessage } from '../data/portalData'
import { useBranchDemo } from '../data/branchDemoStore'
import { ChatPage as SharedChatPage } from '../../shared'
export function ChatPage() {
  const { chats, setChats } = useBranchDemo()
  return (
    <ManagerChatView
      chats={chats}
      contacts={seedChats}
      sendMessage={async (id, text) => {
        const msg: ChatMessage = {
          id: 'm-' + Date.now(),
          from: 'me',
          text,
          time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        }
        setChats((old) =>
          old.map((c) => (c.id === id ? { ...c, messages: [...c.messages, msg] } : c)),
        )
        return true
      }}
      addContact={(target) =>
        setChats((old) =>
          old.some((c) => c.id === target.id) ? old : [...old, { ...target, messages: [] }],
        )
      }
    />
  )
}
export function ManagerChatView({
  chats,
  contacts,
  sendMessage,
  addContact,
  branch,
  deliveryMode,
}: {
  chats: Conversation[]
  contacts: Conversation[]
  sendMessage: (id: string, text: string) => Promise<boolean>
  addContact?: (c: Conversation) => void
  branch?: string
  deliveryMode?: 'local' | 'live'
}) {
  return (
    <SharedChatPage
      conversations={chats}
      contacts={contacts}
      branchName={branch}
      deliveryMode={deliveryMode}
      service={{
        sendMessage,
        ...(addContact
          ? { addContact: (contact) => addContact({ ...contact, messages: [] }) }
          : {}),
      }}
    />
  )
}
