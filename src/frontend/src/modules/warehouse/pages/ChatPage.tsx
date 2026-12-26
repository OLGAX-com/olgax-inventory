import type { Session } from '../../../services/auth'
import { SharedPrivateChatPage } from '../../shared/chat/SharedPrivateChatPage'
import { useWarehouse } from '../data/warehouseStore'
import { ChatPage as SharedChatPage } from '../../shared'

export function ChatPage({ session, initialChatId, onExpired }: {
  session: Session
  initialChatId?: string
  onExpired?: () => void
}) {
  return (
    <div id="wm-section-private-chat" className="wm-section-anchor" style={{ scrollMarginTop: '16px' }}>
      {session.mode === 'real' ? (
        <SharedPrivateChatPage
          session={session}
          search=""
          contactSearch={initialChatId}
          onReauthenticate={onExpired}
        />
      ) : (
        <DemoChat initialChatId={initialChatId} />
      )}
    </div>
  )
}

function DemoChat({ initialChatId }: { initialChatId?: string }) {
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