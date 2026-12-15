import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChatPage } from '../../shared'
import type { SharedChatContact, SharedChatConversation } from '../../shared'
import type { Session } from '../../../services/auth'
import { createPrivateChatService } from './service'
import type { ChatSnapshot, PrivateChatService } from './types'
import { startChatPolling } from './polling'

export function SharedPrivateChatPage({ session, search, contactSearch, service: suppliedService, onReauthenticate }: {
  session: Session; search: string; contactSearch?: string; service?: PrivateChatService; onReauthenticate?: () => void
}) {
  const [expiredSession, setExpiredSession] = useState<Session | null>(null)
  const sessionExpired = expiredSession === session
  const service = useMemo(() => suppliedService ?? createPrivateChatService({ session, onSessionExpired: () => setExpiredSession(session) }),
    [suppliedService, session])
  const [snapshot, setSnapshot] = useState<ChatSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [resetPending, setResetPending] = useState(false)
  const [activeContactId, setActiveContactId] = useState('')
  const [pollingWarning, setPollingWarning] = useState('')
  const [loadedService, setLoadedService] = useState(service)
  const [loadedAttempt, setLoadedAttempt] = useState(attempt)
  if (loadedService !== service || loadedAttempt !== attempt) {
    setLoadedService(service); setLoadedAttempt(attempt)
    setSnapshot(null); setError(''); setLoading(true); setActiveContactId('')
  }

  useEffect(() => {
    const controller = new AbortController()
    service.load().then(data => {
      if (controller.signal.aborted) return
      setSnapshot(data)
      const selected = data.conversations[0]?.contactId ?? ''
      setActiveContactId(selected)
      setError(''); setLoading(false)
    }).catch(reason => {
      if (!controller.signal.aborted) { setSnapshot(null); setError(reason instanceof Error ? reason.message : 'Private Chat is unavailable.'); setLoading(false) }
    })
    return () => controller.abort()
  }, [service, attempt])

  useEffect(() => {
    if (session.mode !== 'real' || sessionExpired || !service.refresh || loading || error) return
    return startChatPolling(async signal => {
      const next = await service.refresh!(activeContactId, signal)
      if (!signal.aborted) {
        setSnapshot(next)
        if (!activeContactId && next.conversations.length) setActiveContactId(next.conversations[0].contactId)
        setPollingWarning('')
      }
    }, {
      isVisible: () => !document.hidden,
      subscribeVisibility: listener => {
        document.addEventListener('visibilitychange', listener)
        return () => document.removeEventListener('visibilitychange', listener)
      },
      onError: reason => {
        if (!(reason instanceof DOMException && reason.name === 'AbortError'))
          setPollingWarning('Messages could not refresh. Retrying automatically.')
      },
    })
  }, [activeContactId, service, session.mode, sessionExpired, attempt, loading, error])

  const searchContacts = useCallback(async (query: string, page: number, signal?: AbortSignal) => {
    if (!service.searchContactPage) throw new Error('Contact search is unavailable.')
    const result = await service.searchContactPage(query, page, signal)
    return { ...result, items: result.items.map(contact => ({ ...contact, username: `@${contact.username}` })) }
  }, [service])

  const contacts: SharedChatContact[] = snapshot?.contacts.map(contact => ({ ...contact, username: `@${contact.username}` })) ?? []
  const conversations: SharedChatConversation[] = snapshot?.conversations.flatMap(conversation => {
    const contact = contacts.find(item => item.id === conversation.contactId)
    return contact ? [{ ...contact, unread: conversation.unread, preview: conversation.preview,
      hasOlderMessages: conversation.hasOlderMessages, messages: conversation.messages.map(message => ({
        id: message.id, from: message.sender === 'self' ? 'me' as const : 'them' as const, text: message.text,
        time: new Intl.DateTimeFormat('en-LK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo' }).format(new Date(message.at)),
      })) }] : []
  }) ?? []

  const apply = (next: ChatSnapshot) => { setSnapshot(next); setError(''); setPollingWarning('') }
  const select = async (id: string) => {
    setActiveContactId(id)
    apply(await service.open(id))
  }
  const openContact = async (contact: SharedChatContact) => {
    setActiveContactId(contact.id)
    apply(await service.open(contact.id))
  }
  const actions = <>
    <p className="sp-chat-info" role="status">{session.mode === 'real'
      ? 'REAL MODE · Messages are persisted by the authenticated API. Server authorization controls access; this chat does not claim end-to-end encryption.'
      : 'DEMO MODE · Fictional messages stay in this browser and are not delivered to other users.'}</p>
    {session.mode === 'demo' && <div className="p-chat-reset"><button type="button" disabled={!snapshot} onClick={() => setResetPending(true)}>Reset Chat Demo</button>
      {resetPending && <div role="alertdialog" aria-label="Reset chat demo"><p>Reset local demo chat messages for this browser identity?</p>
        <button type="button" onClick={() => setResetPending(false)}>Cancel</button>
        <button type="button" onClick={() => { void service.reset().then(apply).then(() => setResetPending(false)).catch(reason => setError(reason instanceof Error ? reason.message : 'Could not reset chat.')) }}>Reset chat messages</button>
      </div>}</div>}
  </>

  if (sessionExpired) return <div className="sp-chat-error" role="alert">
    Your chat session expired. Sign in again.
    {onReauthenticate && <button type="button" onClick={onReauthenticate}>Return to sign in</button>}
  </div>

  return <>
    {snapshot?.storageWarning && <p className="p-storage-warning" role="alert">{snapshot.storageWarning}</p>}
    {pollingWarning && <p className="sp-chat-feedback" role="status">{pollingWarning}</p>}
    <ChatPage
      conversations={conversations} contacts={contacts} loading={loading} error={error || undefined}
      onRetry={() => setAttempt(value => value + 1)} initialSearch={search} initialContactSearch={contactSearch} actions={actions}
      deliveryMode={session.mode === 'real' ? 'live' : 'local'}
      service={{
        selectConversation: select,
        addContact: openContact,
        searchContacts: session.mode === 'real' && service.searchContactPage ? searchContacts : undefined,
        loadOlder: service.loadOlder ? async id => apply(await service.loadOlder!(id)) : undefined,
        sendMessage: async (id, text) => { apply(await service.send(id, text)); return true },
      }}
    />
  </>
}
