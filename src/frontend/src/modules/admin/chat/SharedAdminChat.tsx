import { useEffect, useState } from 'react'
import { ChatPage } from '../../shared'
import type { SharedChatContact, SharedChatConversation } from '../../shared'
import type { AdminPrivateChatService, ChatSnapshot } from './types'

export function SharedAdminChat({ service }: { service: AdminPrivateChatService }) {
  const [snapshot, setSnapshot] = useState<ChatSnapshot | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(service.mode === 'demo')
  const [loadedService, setLoadedService] = useState(service)
  const [loadedAttempt, setLoadedAttempt] = useState(attempt)
  if (loadedService !== service || loadedAttempt !== attempt) {
    setLoadedService(service)
    setLoadedAttempt(attempt)
    setSnapshot(null)
    setError('')
    setLoading(true)
  }
  useEffect(() => {
    if (service.mode !== 'demo') return
    let active = true
    service
      .load()
      .then((data) => {
        if (active) {
          setSnapshot(data)
          setError('')
          setLoading(false)
        }
      })
      .catch((reason) => {
        if (active) {
          setSnapshot(null)
          setError(reason instanceof Error ? reason.message : 'Private Chat is unavailable.')
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [service, attempt])

  if (service.mode !== 'demo')
    return (
      <ChatPage
        conversations={[]}
        contacts={[]}
        error="Private Chat backend is unavailable in Real Mode. No demo contacts or messages are shown."
        service={{ sendMessage: async () => false }}
      />
    )

  const contacts: SharedChatContact[] =
    snapshot?.contacts.map((contact) => ({
      id: contact.id,
      name: contact.name,
      username: `@${contact.username}`,
      role: contact.role,
      initials: contact.initials,
    })) ?? []
  const conversations: SharedChatConversation[] =
    snapshot?.conversations.flatMap((conversation) => {
      const contact = contacts.find((item) => item.id === conversation.contactId)
      if (!contact) return []
      return [
        {
          ...contact,
          unread: conversation.unread,
          messages: conversation.messages.map((message) => ({
            id: message.id,
            from: message.sender === 'self' ? ('me' as const) : ('them' as const),
            text: message.text,
            time: new Intl.DateTimeFormat('en-LK', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'Asia/Colombo',
            }).format(new Date(message.at)),
          })),
        },
      ]
    }) ?? []
  const apply = (next: ChatSnapshot) => {
    setSnapshot(next)
    setError('')
  }
  const open = async (id: string) => apply(await service.open(id))
  return (
    <ChatPage
      conversations={conversations}
      contacts={contacts}
      loading={loading}
      error={error || undefined}
      onRetry={() => setAttempt((value) => value + 1)}
      service={{
        selectConversation: open,
        addContact: (contact) => open(contact.id),
        sendMessage: async (id, text) => {
          apply(await service.send(id, text, crypto.randomUUID()))
          return true
        },
      }}
    />
  )
}
