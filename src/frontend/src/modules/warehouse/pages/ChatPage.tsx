import { useMemo } from 'react'
import type { Session } from '../../../services/auth'
import { SharedPrivateChatPage } from '../../purchasing/chat/SharedPrivateChatPage'
import { createRealPrivateChatService } from '../../purchasing/chat/realService'
import { useWarehouse } from '../data/warehouseStore'
import { ChatPage as SharedChatPage } from '../../shared'

export function ChatPage({ session, initialChatId, onExpired }: {
  session: Session
  initialChatId?: string
  onExpired?: () => void
}) {
  const service = useMemo(() => session.mode === 'real'
    ? createRealPrivateChatService({ session, onSessionExpired: onExpired }) : undefined, [session, onExpired])
  if (session.mode === 'real') return <SharedPrivateChatPage session={session} service={service}
    search="" contactSearch={initialChatId} onReauthenticate={onExpired} />
  return <DemoChat initialChatId={initialChatId} />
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