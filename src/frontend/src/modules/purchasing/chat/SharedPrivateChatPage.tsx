import { useEffect, useMemo, useState } from 'react'
import { ChatPage } from '../../shared'
import type { SharedChatContact, SharedChatConversation } from '../../shared'
import type { Session } from '../../../services/auth'
import { createPrivateChatService } from './service'
import type { ChatSnapshot, PrivateChatService } from './types'

export function SharedPrivateChatPage({ session, search, service: suppliedService }: { session: Session; search: string; service?: PrivateChatService }) {
  const service = useMemo(() => suppliedService ?? createPrivateChatService({ session }), [suppliedService, session])
  const [snapshot, setSnapshot] = useState<ChatSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [resetPending, setResetPending] = useState(false)
  const [loadedService, setLoadedService] = useState(service)
  const [loadedAttempt, setLoadedAttempt] = useState(attempt)
  if (loadedService !== service || loadedAttempt !== attempt) {
    setLoadedService(service); setLoadedAttempt(attempt)
    setSnapshot(null); setError(''); setLoading(true)
  }
  useEffect(() => {
    let active = true
    service.load().then(data => { if (active) { setSnapshot(data); setError(''); setLoading(false) } })
      .catch(reason => { if (active) { setSnapshot(null); setError(reason instanceof Error ? reason.message : 'Private Chat is unavailable.'); setLoading(false) } })
    return () => { active = false }
  }, [service, attempt])

  const contacts: SharedChatContact[] = snapshot?.contacts.map(contact => ({ ...contact, username: `@${contact.username}` })) ?? []
  const conversations: SharedChatConversation[] = snapshot?.conversations.flatMap(conversation => {
    const contact = contacts.find(item => item.id === conversation.contactId)
    return contact ? [{ ...contact, unread: conversation.unread, messages: conversation.messages.map(message => ({
      id: message.id, from: message.sender === 'self' ? 'me' as const : 'them' as const, text: message.text,
      time: new Intl.DateTimeFormat('en-LK', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Colombo' }).format(new Date(message.at)),
    })) }] : []
  }) ?? []
  const apply = (next: ChatSnapshot) => { setSnapshot(next); setError('') }
  const actions = session.mode === 'demo' && <div className="p-chat-reset"><button type="button" disabled={!snapshot} onClick={() => setResetPending(true)}>Reset Chat Demo</button>{resetPending && <div role="alertdialog" aria-label="Reset chat demo"><p>Reset local demo chat messages for this browser identity?</p><button type="button" onClick={() => setResetPending(false)}>Cancel</button><button type="button" onClick={() => { void service.reset().then(apply).then(() => setResetPending(false)).catch(reason => setError(reason instanceof Error ? reason.message : 'Could not reset chat.')) }}>Reset chat messages</button></div>}</div>

  return <>
    {snapshot?.storageWarning && <p className="p-storage-warning" role="alert">{snapshot.storageWarning}</p>}
    <ChatPage
      conversations={conversations} contacts={contacts} loading={loading} error={error || undefined}
      onRetry={() => setAttempt(value => value + 1)} initialSearch={search} actions={actions}
      service={{
        selectConversation: async id => apply(await service.open(id)),
        addContact: async contact => apply(await service.open(contact.id)),
        sendMessage: async (id, text) => { apply(await service.send(id, text)); return true },
      }}
    />
  </>
}
