import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ChatPage } from './ChatPage'
import type { SharedChatContact, SharedChatConversation, SharedChatRole } from './types'
import type { Session } from '../../../services/auth'
import { createPrivateChatService } from '../../purchasing/chat/service'
import type { ChatSnapshot, PrivateChatService } from '../../purchasing/chat/types'
import { startChatPolling } from '../../purchasing/chat/polling'
import { ChatSessionContext } from './chatSessionContext'

export function SharedPrivateChatPage({
  session,
  search,
  contactSearch,
  service: suppliedService,
  onReauthenticate,
}: {
  session: Session
  search: string
  contactSearch?: string
  service?: PrivateChatService
  onReauthenticate?: () => void
}) {
  const scope = useContext(ChatSessionContext)
  const publish = scope?.publish
  const registerPoll = scope?.register
  const scopedService = session.mode === 'real' ? scope?.service : undefined
  const actionPending = useRef(false)
  const actionVersion = useRef({ value: 0 })
  const pollRequest = useRef<AbortController | null>(null)
  const mounted = useRef(false)
  const [expiredSession, setExpiredSession] = useState<Session | null>(null)
  const sessionExpired =
    expiredSession === session || (session.mode === 'real' && scope?.expired === true)
  const service = useMemo(
    () =>
      suppliedService ??
      scopedService ??
      createPrivateChatService({ session, onSessionExpired: () => setExpiredSession(session) }),
    [suppliedService, scopedService, session],
  )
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
    setLoadedService(service)
    setLoadedAttempt(attempt)
    setSnapshot(null)
    setError('')
    setLoading(true)
    setActiveContactId('')
  }

  useEffect(() => {
    mounted.current = true
    const versionState = actionVersion.current
    return () => {
      mounted.current = false
      versionState.value++
      actionPending.current = false
      pollRequest.current?.abort()
    }
  }, [service])

  useEffect(() => {
    const controller = new AbortController()
    service
      .load(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        setSnapshot(data)
        publish?.(data)
        const selected = data.selectedContactId ?? data.conversations[0]?.contactId ?? ''
        setActiveContactId(selected)
        setError('')
        setLoading(false)
      })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setSnapshot(null)
          setError(reason instanceof Error ? reason.message : 'Private Chat is unavailable.')
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [service, attempt, publish])

  useEffect(() => {
    if (session.mode !== 'real' || sessionExpired || !service.refresh) return
    const poll = async (signal: AbortSignal) => {
      if (loading || error || actionPending.current) return
      const version = actionVersion.current.value
      const controller = new AbortController()
      pollRequest.current = controller
      const abort = () => controller.abort()
      if (signal.aborted) abort()
      else signal.addEventListener('abort', abort, { once: true })
      const isCurrent = () =>
        !controller.signal.aborted &&
        mounted.current &&
        !actionPending.current &&
        version === actionVersion.current.value
      try {
        let next = await service.refresh!(activeContactId, controller.signal)
        const currentAvailable = next.conversations.some(
          (item) => item.contactId === activeContactId,
        )
        const firstContact = !activeContactId ? next.conversations[0]?.contactId : undefined
        if (firstContact && isCurrent()) {
          next = await service.open(firstContact, controller.signal)
          if (isCurrent()) setActiveContactId(firstContact)
        }
        if (isCurrent()) {
          if (!currentAvailable && !firstContact) setActiveContactId('')
          setSnapshot(next)
          publish?.(next)
          setPollingWarning('')
        }
      } catch (reason) {
        if (isCurrent()) {
          setPollingWarning(
            reason instanceof Error ? reason.message : 'Messages could not refresh.',
          )
          throw reason
        }
      } finally {
        signal.removeEventListener('abort', abort)
        if (pollRequest.current === controller) pollRequest.current = null
      }
    }
    if (registerPoll) {
      const unregister = registerPoll(poll)
      return () => {
        pollRequest.current?.abort()
        unregister()
      }
    }
    return startChatPolling(poll, {
      isVisible: () => !document.hidden,
      subscribeVisibility: (listener) => {
        document.addEventListener('visibilitychange', listener)
        return () => document.removeEventListener('visibilitychange', listener)
      },
      onError: () => undefined,
    })
  }, [
    activeContactId,
    service,
    session.mode,
    sessionExpired,
    loading,
    error,
    publish,
    registerPoll,
  ])

  const searchContacts = useCallback(
    async (query: string, page: number, role?: SharedChatRole, signal?: AbortSignal) => {
      if (!service.searchContactPage) throw new Error('Contact search is unavailable.')
      const result = await service.searchContactPage(query, page, role, signal)
      return {
        ...result,
        items: result.items.map((contact) => ({ ...contact, username: `@${contact.username}` })),
      }
    },
    [service],
  )

  const contacts: SharedChatContact[] =
    snapshot?.contacts.map((contact) => ({ ...contact, username: `@${contact.username}` })) ?? []
  const conversations: SharedChatConversation[] =
    snapshot?.conversations.flatMap((conversation) => {
      const contact = contacts.find((item) => item.id === conversation.contactId)
      return contact
        ? [
            {
              ...contact,
              unread: conversation.unread,
              preview: conversation.preview,
              hasOlderMessages: conversation.hasOlderMessages,
              messages: conversation.messages.map((message) => ({
                id: message.id,
                from: message.sender === 'self' ? ('me' as const) : ('them' as const),
                text: message.text,
                time: new Intl.DateTimeFormat('en-LK', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                  timeZone: 'Asia/Colombo',
                }).format(new Date(message.at)),
              })),
            },
          ]
        : []
    }) ?? []

  const apply = (next: ChatSnapshot) => {
    setSnapshot(next)
    publish?.(next)
    setError('')
    setPollingWarning('')
  }
  const runAction = async (action: () => Promise<ChatSnapshot>, contactId?: string) => {
    if (actionPending.current) throw new Error('Wait for the current chat action to finish.')
    actionPending.current = true
    const version = ++actionVersion.current.value
    pollRequest.current?.abort()
    try {
      const next = await action()
      if (mounted.current && version === actionVersion.current.value) {
        apply(next)
        if (contactId) setActiveContactId(contactId)
      }
    } finally {
      if (version === actionVersion.current.value) actionPending.current = false
    }
  }
  const select = (id: string) => runAction(() => service.open(id), id)
  const openContact = (contact: SharedChatContact) => select(contact.id)
  const actions = (
    <>
      <p className="sp-chat-info" role="status">
        {session.mode === 'real'
          ? 'REAL MODE · Messages are persisted by the authenticated API. Server authorization controls access; this chat does not claim end-to-end encryption.'
          : 'DEMO MODE · Fictional messages stay in this browser and are not delivered to other users.'}
      </p>
      {session.mode === 'demo' && (
        <div className="p-chat-reset">
          <button type="button" disabled={!snapshot} onClick={() => setResetPending(true)}>
            Reset Chat Demo
          </button>
          {resetPending && (
            <div role="alertdialog" aria-label="Reset chat demo">
              <p>Reset local demo chat messages for this browser identity?</p>
              <button type="button" onClick={() => setResetPending(false)}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void service
                    .reset()
                    .then(apply)
                    .then(() => setResetPending(false))
                    .catch((reason) =>
                      setError(reason instanceof Error ? reason.message : 'Could not reset chat.'),
                    )
                }}
              >
                Reset chat messages
              </button>
            </div>
          )}
        </div>
      )}
    </>
  )

  if (sessionExpired)
    return (
      <div className="sp-chat-error" role="alert">
        Your chat session expired. Sign in again.
        {onReauthenticate && (
          <button type="button" onClick={onReauthenticate}>
            Return to sign in
          </button>
        )}
      </div>
    )

  return (
    <div className="sp-chat-workspace">
      {snapshot?.storageWarning && (
        <p className="p-storage-warning" role="alert">
          {snapshot.storageWarning}
        </p>
      )}
      {pollingWarning && (
        <p className="sp-chat-feedback" role="status">
          {pollingWarning}
        </p>
      )}
      <ChatPage
        conversations={conversations}
        contacts={contacts}
        loading={loading}
        error={error || undefined}
        selectedConversationId={activeContactId}
        onRetry={() => setAttempt((value) => value + 1)}
        initialSearch={search}
        initialContactSearch={contactSearch}
        actions={actions}
        deliveryMode={session.mode === 'real' ? 'live' : 'local'}
        service={{
          selectConversation: select,
          addContact: openContact,
          searchContacts:
            session.mode === 'real' && service.searchContactPage ? searchContacts : undefined,
          loadOlder: service.loadOlder
            ? (id) => runAction(() => service.loadOlder!(id))
            : undefined,
          clearConversation: service.clear
            ? (id) => runAction(() => service.clear!(id), id)
            : undefined,
          sendMessage: async (id, text) => {
            await runAction(() => service.send(id, text))
            return true
          },
        }}
      />
    </div>
  )
}
