import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ReactNode } from 'react'
import type { SharedChatContact, SharedChatConversation, SharedChatService } from './types'
import { MAX_CHAT_MESSAGE_LENGTH } from '../../purchasing/chat/limits'
import { sharedChatRoleOptions, type SharedChatRole } from './types'
import './chat.css'

export type ChatPageProps = {
  conversations: SharedChatConversation[]
  contacts: SharedChatContact[]
  service: SharedChatService
  branchName?: string
  deliveryMode?: 'local' | 'live'
  initialConversationId?: string
  /** Controlled by the shared live adapter so inbound updates never switch the recipient. */
  selectedConversationId?: string
  loading?: boolean
  error?: string
  onRetry?: () => void
  initialSearch?: string
  initialContactSearch?: string
  actions?: ReactNode
}

export function ChatPage({
  conversations,
  contacts,
  service,
  branchName,
  deliveryMode = 'local',
  initialConversationId,
  selectedConversationId,
  loading = false,
  error,
  onRetry,
  initialSearch = '',
  initialContactSearch = '',
  actions,
}: ChatPageProps) {
  const [selectedId, setSelectedId] = useState(initialConversationId ?? conversations[0]?.id ?? '')
  const [query, setQuery] = useState(initialSearch)
  const [draft, setDraft] = useState('')
  const [draftContactId, setDraftContactId] = useState('')
  const [creating, setCreating] = useState(Boolean(initialContactSearch))
  const [userQuery, setUserQuery] = useState(initialContactSearch)
  const [contactRole, setContactRole] = useState<SharedChatRole>('')
  const [candidateId, setCandidateId] = useState('')
  const [remoteCandidates, setRemoteCandidates] = useState<SharedChatContact[] | null>(null)
  const [contactSearchError, setContactSearchError] = useState('')
  const [searchingContacts, setSearchingContacts] = useState(false)
  const [contactPage, setContactPage] = useState(1)
  const [contactTotalCount, setContactTotalCount] = useState(0)
  const [contactHasMore, setContactHasMore] = useState(false)
  const [searchAttempt, setSearchAttempt] = useState(0)
  const [conversationError, setConversationError] = useState('')
  const newChat = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLElement>(null)
  const contactRequest = useRef<AbortController | null>(null)
  const searchContacts = service.searchContacts
  const [feedback, setFeedback] = useState('')
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const [clearTarget, setClearTarget] = useState<SharedChatContact | null>(null)
  const [clearing, setClearing] = useState(false)
  const [clearError, setClearError] = useState('')
  const clearTrigger = useRef<HTMLButtonElement>(null)
  const clearCancel = useRef<HTMLButtonElement>(null)
  const [opening, setOpening] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const blocked = loading || Boolean(error)
  const history = useRef<HTMLDivElement>(null)
  const currentId = selectedConversationId ?? selectedId
  const conversation =
    conversations.find((item) => item.id === currentId) ??
    (selectedConversationId === undefined ? conversations[0] : undefined)
  const canSend = Boolean(
    conversation &&
    conversation.active !== false &&
    !sending &&
    !opening &&
    !loadingOlder &&
    !clearing &&
    !clearTarget &&
    !blocked,
  )
  const filtered = conversations.filter((item) =>
    `${item.name} ${item.username}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const candidates = service.searchContacts
    ? (remoteCandidates ?? [])
    : contacts.filter((contact) => {
        const query = `${contact.name} ${contact.username} ${contact.role}`.toLowerCase()
        const roles = contact.role.split(',').map((value) => value.trim())
        return (
          query.includes(userQuery.trim().toLowerCase()) &&
          (!contactRole || roles.includes(contactRole))
        )
      })

  useEffect(() => {
    if (!creating || !searchContacts) return
    const query = userQuery.trim().replace(/^@/, '')
    const controller = new AbortController()
    contactRequest.current = controller
    const timer = window.setTimeout(() => {
      setSearchingContacts(true)
      searchContacts(query, 1, contactRole, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return
          setRemoteCandidates(result.items)
          setContactPage(result.page)
          setContactTotalCount(result.totalCount)
          setContactHasMore(result.hasMore)
        })
        .catch((reason) => {
          if (!controller.signal.aborted)
            setContactSearchError(
              reason instanceof Error ? reason.message : 'Could not search authorized contacts.',
            )
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearchingContacts(false)
        })
    }, 250)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [creating, searchContacts, userQuery, contactRole, searchAttempt])

  const resetContactSearch = () => {
    contactRequest.current?.abort()
    setRemoteCandidates(null)
    setContactSearchError('')
    setSearchingContacts(false)
    setContactPage(1)
    setContactTotalCount(0)
    setContactHasMore(false)
    setCandidateId('')
    setConversationError('')
  }

  const loadMoreContacts = async () => {
    const signal = contactRequest.current?.signal
    if (!searchContacts || !signal || signal.aborted || searchingContacts || !contactHasMore) return
    setSearchingContacts(true)
    setContactSearchError('')
    try {
      const result = await searchContacts(
        userQuery.trim().replace(/^@/, ''),
        contactPage + 1,
        contactRole,
        signal,
      )
      if (signal.aborted) return
      setRemoteCandidates((current) => {
        const byId = new Map((current ?? []).map((item) => [item.id, item]))
        for (const item of result.items) byId.set(item.id, item)
        return [...byId.values()]
      })
      setContactPage(result.page)
      setContactTotalCount(result.totalCount)
      setContactHasMore(result.hasMore)
    } catch (reason) {
      if (!signal.aborted)
        setContactSearchError(
          reason instanceof Error ? reason.message : 'Could not load more active users.',
        )
    } finally {
      if (!signal.aborted) setSearchingContacts(false)
    }
  }

  const previousConversation = useRef('')
  const previousLastMessage = useRef<string | number | undefined>(undefined)
  const nearBottom = useRef(true)
  const lastMessage = conversation?.messages.at(-1)
  useEffect(() => {
    const changed = previousConversation.current !== conversation?.id
    const received = previousLastMessage.current !== lastMessage?.id
    if (changed || (received && (nearBottom.current || lastMessage?.from === 'me'))) {
      history.current?.scrollTo({ top: history.current.scrollHeight })
    }
    previousConversation.current = conversation?.id ?? ''
    previousLastMessage.current = lastMessage?.id
  }, [conversation?.id, lastMessage?.id, lastMessage?.from])
  useEffect(() => {
    if (!creating || blocked) return
    const content = dialog.current
    const trigger = newChat.current
    content?.querySelector<HTMLInputElement>('input[type=search]')?.focus()
    return () => {
      if (trigger?.isConnected) trigger.focus()
    }
  }, [creating, blocked])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    const text = draft.trim()
    if (
      !text ||
      !conversation ||
      draftContactId !== conversation.id ||
      !canSend ||
      text.length > MAX_CHAT_MESSAGE_LENGTH
    )
      return
    setSending(true)
    setSendError('')
    try {
      if (await service.sendMessage(conversation.id, text)) {
        setDraft('')
        setFeedback(
          deliveryMode === 'live'
            ? ''
            : 'Message kept in this browser only; no message was delivered.',
        )
      } else setSendError('Could not send this message. Your text has been kept.')
    } catch (reason) {
      setSendError(
        reason instanceof Error
          ? reason.message
          : 'Could not send this message. Your text has been kept.',
      )
    } finally {
      setSending(false)
    }
  }

  const startConversation = async () => {
    const target = candidates.find((contact) => contact.id === candidateId)
    if (!target || !service.addContact || opening || sending || blocked || searchingContacts) return
    setOpening(true)
    setConversationError('')
    try {
      await service.addContact(target)
      setSelectedId(target.id)
      setCreating(false)
      setUserQuery('')
      setQuery('')
      if (target.id !== conversation?.id) setDraft('')
      setSendError('')
      setFeedback(deliveryMode === 'live' ? '' : 'Opened local demo conversation.')
    } catch (reason) {
      setConversationError(
        reason instanceof Error ? reason.message : 'Could not open this conversation.',
      )
    } finally {
      setOpening(false)
    }
  }

  const loadOlder = async () => {
    if (
      !conversation ||
      !service.loadOlder ||
      loadingOlder ||
      opening ||
      sending ||
      clearing ||
      clearTarget
    )
      return
    const panel = history.current
    const previousHeight = panel?.scrollHeight ?? 0
    const previousTop = panel?.scrollTop ?? 0
    setLoadingOlder(true)
    try {
      await service.loadOlder(conversation.id)
      requestAnimationFrame(() => {
        if (panel) panel.scrollTop = previousTop + panel.scrollHeight - previousHeight
      })
    } catch (reason) {
      setSendError(reason instanceof Error ? reason.message : 'Could not load earlier messages.')
    } finally {
      setLoadingOlder(false)
    }
  }

  const selectConversation = async (contactId: string) => {
    if (sending || opening || loadingOlder || clearing || clearTarget || blocked) return
    setOpening(true)
    setFeedback('')
    setSendError('')
    try {
      await service.selectConversation?.(contactId)
      if (contactId !== conversation?.id) setDraft('')
      setSelectedId(contactId)
    } catch (reason) {
      setSendError(reason instanceof Error ? reason.message : 'Could not open this conversation.')
    } finally {
      setOpening(false)
    }
  }

  useEffect(() => {
    if (!clearTarget) return
    const trigger = clearTrigger.current
    clearCancel.current?.focus()
    return () => {
      if (trigger?.isConnected) trigger.focus()
    }
  }, [clearTarget])

  const confirmClear = async () => {
    if (!clearTarget || !service.clearConversation || clearing) return
    setClearing(true)
    setClearError('')
    try {
      await service.clearConversation(clearTarget.id)
      setClearTarget(null)
      setDraft('')
      setFeedback('')
      setSendError('')
    } catch (reason) {
      setClearError(
        reason instanceof Error ? reason.message : 'Could not clear this chat. Please retry.',
      )
    } finally {
      setClearing(false)
    }
  }

  return (
    <section className="sp-chat-page" aria-label="Private chat">
      <header className="sp-chat-title">
        <div>
          <h1>Private Chat</h1>
          <p>{branchName ?? 'Find an authorized user to start a one-to-one conversation.'}</p>
        </div>
        {service.addContact && !blocked && (
          <button
            ref={newChat}
            className="sp-chat-primary"
            type="button"
            disabled={sending || opening || loadingOlder || clearing || Boolean(clearTarget)}
            onClick={() => {
              resetContactSearch()
              setContactRole('')
              setUserQuery('')
              setCreating(true)
              setSendError('')
            }}
          >
            ＋ New Private Chat
          </button>
        )}
      </header>
      <div className="sp-chat-info">
        {service.searchContacts
          ? 'Search the active user directory. Only conversation participants can access its messages.'
          : 'Private conversations are limited to the contacts supplied by this workspace.'}
      </div>
      {error && (
        <div className="sp-chat-error" role="alert">
          {error}
          {onRetry && (
            <button type="button" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      )}
      {sendError && (
        <p className="sp-chat-error" role="alert">
          {sendError}
        </p>
      )}
      {feedback && (
        <p className="sp-chat-feedback" role="status">
          {feedback}
        </p>
      )}
      {loading ? (
        <div className="sp-chat-state" role="status">
          Loading conversations...
        </div>
      ) : error ? null : conversations.length === 0 ? (
        <div className="sp-chat-state" role="status">
          {service.searchContacts
            ? 'No conversations yet. Start a private chat to send a message.'
            : 'No other active contacts are available.'}
        </div>
      ) : (
        <div className="sp-chat-layout">
          <aside className="sp-chat-directory" aria-label="Conversations">
            <div className="sp-chat-directory-title">
              <strong>Messages</strong>
              <span>
                {conversations.length} {conversations.length === 1 ? 'chat' : 'chats'}
              </span>
            </div>
            <label className="sp-chat-search">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search @username..."
                aria-label="Search conversations"
              />
            </label>
            <p className="sp-chat-help">
              {branchName ? 'Find a branch member' : 'Find a conversation'}
            </p>
            <div className="sp-chat-contacts">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={sending || opening || loadingOlder || clearing || Boolean(clearTarget)}
                  aria-pressed={item.id === conversation?.id}
                  className={item.id === conversation?.id ? 'is-active' : ''}
                  onClick={() => void selectConversation(item.id)}
                >
                  <span className="sp-chat-avatar">{item.initials}</span>
                  <span className="sp-chat-contact-copy">
                    <strong>{item.name}</strong>
                    <small>{item.username}</small>
                    <small>{item.messages.at(-1)?.text ?? item.preview ?? 'No messages yet'}</small>
                  </span>
                  {Boolean(item.unread) && (
                    <span className="sp-chat-unread" aria-label={`${item.unread} unread messages`}>
                      {item.unread}
                    </span>
                  )}
                </button>
              ))}
              {!filtered.length && (
                <p className="sp-chat-empty">No conversations match this search.</p>
              )}
            </div>
          </aside>
          {conversation ? (
            <section
              className="sp-chat-conversation"
              aria-label={`Conversation with ${conversation.name}`}
            >
              <header className="sp-chat-recipient">
                <span className="sp-chat-avatar">{conversation.initials}</span>
                <span>
                  <strong>{conversation.name}</strong>
                  <small>
                    {conversation.username} · {conversation.role}
                    {conversation.active === false
                      ? ' · Inactive account'
                      : conversation.setupPending
                        ? ' · Account setup pending'
                        : ''}
                  </small>
                </span>
                <div className="sp-chat-recipient-actions">
                  <b>● Private</b>
                  {service.clearConversation && (
                    <button
                      ref={clearTrigger}
                      type="button"
                      className="sp-chat-clear"
                      disabled={
                        sending ||
                        opening ||
                        loadingOlder ||
                        clearing ||
                        Boolean(clearTarget) ||
                        blocked
                      }
                      onClick={() => {
                        setClearError('')
                        setClearTarget(conversation)
                      }}
                      aria-label="Clear chat"
                      title="Clear chat"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6m4-6v6" />
                      </svg>
                      <span>Clear Chat</span>
                    </button>
                  )}
                </div>
              </header>
              <div
                className="sp-chat-history"
                ref={history}
                aria-live="polite"
                onScroll={(event) => {
                  const panel = event.currentTarget
                  nearBottom.current =
                    panel.scrollHeight - panel.scrollTop - panel.clientHeight < 80
                }}
              >
                {conversation.hasOlderMessages && (
                  <button
                    className="sp-chat-load-older"
                    type="button"
                    disabled={
                      loadingOlder || opening || sending || clearing || Boolean(clearTarget)
                    }
                    onClick={() => void loadOlder()}
                  >
                    {loadingOlder ? 'Loading…' : 'Load earlier messages'}
                  </button>
                )}
                {conversation.messages.map((message) => (
                  <article
                    key={message.id}
                    className={`sp-chat-bubble ${message.from === 'me' ? 'is-me' : ''}`}
                  >
                    <p>{message.text}</p>
                    <time>{message.time}</time>
                  </article>
                ))}
                {!conversation.messages.length && (
                  <p className="sp-chat-empty">No messages yet. Start a conversation below.</p>
                )}
              </div>
              <form className="sp-chat-composer" onSubmit={(event) => void send(event)}>
                <input
                  disabled={!canSend}
                  maxLength={MAX_CHAT_MESSAGE_LENGTH}
                  value={draftContactId === conversation.id ? draft : ''}
                  onChange={(event) => {
                    setDraftContactId(conversation.id)
                    setDraft(event.target.value)
                  }}
                  placeholder={
                    conversation.active === false
                      ? 'This account is inactive'
                      : 'Type your private message...'
                  }
                  aria-label="Type a message"
                />
                <button
                  className="sp-chat-primary"
                  type="submit"
                  disabled={!canSend || draftContactId !== conversation.id || !draft.trim()}
                >
                  {sending ? 'Sending…' : 'Send ➤'}
                </button>
              </form>
            </section>
          ) : (
            <section className="sp-chat-conversation sp-chat-empty" aria-live="polite">
              Select a conversation.
            </section>
          )}
        </div>
      )}
      {actions}
      {clearTarget && (
        <div className="sp-chat-backdrop" role="presentation">
          <section
            className="sp-chat-dialog sp-chat-clear-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="sp-chat-clear-title"
            aria-describedby="sp-chat-clear-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !clearing) {
                event.stopPropagation()
                setClearTarget(null)
              }
              if (event.key === 'Tab') {
                const buttons = [
                  ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
                    'button:not(:disabled)',
                  ),
                ]
                const first = buttons[0],
                  last = buttons.at(-1)
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault()
                  last?.focus()
                }
                if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault()
                  first?.focus()
                }
              }
            }}
          >
            <h2 id="sp-chat-clear-title">Clear chat with {clearTarget.name}?</h2>
            <p id="sp-chat-clear-description">
              This clears the existing messages from your chat history only. The other person's chat
              history is unchanged. New messages will still appear here.
            </p>
            {clearError && (
              <p className="sp-chat-error" role="alert">
                {clearError}
              </p>
            )}
            <div className="sp-chat-clear-actions">
              <button
                type="button"
                ref={clearCancel}
                className="sp-chat-secondary"
                disabled={clearing}
                onClick={() => setClearTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="sp-chat-danger"
                disabled={clearing}
                onClick={() => void confirmClear()}
              >
                {clearing ? 'Clearing…' : 'Clear chat'}
              </button>
            </div>
          </section>
        </div>
      )}
      {creating && !blocked && (
        <div
          className="sp-chat-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !opening) setCreating(false)
          }}
        >
          <section
            ref={dialog}
            className="sp-chat-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sp-chat-dialog-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !opening) {
                event.stopPropagation()
                setCreating(false)
              }
              if (event.key === 'Tab') {
                const controls = [
                  ...event.currentTarget.querySelectorAll<HTMLElement>(
                    'button:not(:disabled), input:not(:disabled), select:not(:disabled)',
                  ),
                ]
                const first = controls[0],
                  last = controls.at(-1)
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault()
                  last?.focus()
                }
                if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault()
                  first?.focus()
                }
              }
            }}
          >
            <header>
              <div>
                <h2 id="sp-chat-dialog-title">Start a Private Chat</h2>
                <p>Choose any active AUREVIX account, including newly created users.</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={opening}
                onClick={() => setCreating(false)}
              >
                ×
              </button>
            </header>
            <label>
              FILTER BY ROLE
              <select
                aria-label="Filter contacts by role"
                disabled={opening}
                value={contactRole}
                onChange={(event) => {
                  resetContactSearch()
                  setContactRole(event.target.value as SharedChatRole)
                }}
              >
                {sharedChatRoleOptions.map((option) => (
                  <option key={option.value || 'all'} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              SEARCH USERS
              <input
                type="search"
                disabled={opening}
                value={userQuery}
                onChange={(event) => {
                  resetContactSearch()
                  setUserQuery(event.target.value)
                }}
                placeholder="Search username or display name..."
              />
            </label>
            <p className="sp-chat-result-count">
              {service.searchContacts
                ? `${remoteCandidates?.length ?? 0} of ${contactTotalCount} active users`
                : `${candidates.length} matching ${candidates.length === 1 ? 'user' : 'users'}`}
            </p>
            {contactSearchError && (
              <p className="sp-chat-error" role="alert">
                {contactSearchError}
                <button
                  type="button"
                  onClick={() => {
                    resetContactSearch()
                    setSearchAttempt((value) => value + 1)
                  }}
                >
                  Retry
                </button>
              </p>
            )}
            {conversationError && (
              <p className="sp-chat-error" role="alert">
                {conversationError}
              </p>
            )}
            {searchingContacts && <p role="status">Searching active users…</p>}
            <div className="sp-chat-results">
              {candidates.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  disabled={opening || searchingContacts}
                  aria-pressed={contact.id === candidateId}
                  className={candidateId === contact.id ? 'is-selected' : ''}
                  onClick={() => setCandidateId(contact.id)}
                >
                  <span className="sp-chat-avatar">{contact.initials}</span>
                  <span>
                    <strong>{contact.name}</strong>
                    <small>{contact.username}</small>
                    <small>
                      {contact.role}
                      {contact.setupPending ? ' · Account setup pending' : ''}
                    </small>
                  </span>
                </button>
              ))}
            </div>
            {service.searchContacts && contactHasMore && (
              <button
                type="button"
                disabled={searchingContacts || opening}
                onClick={() => void loadMoreContacts()}
              >
                {searchingContacts ? 'Loading…' : 'Load more active users'}
              </button>
            )}
            {!searchingContacts &&
              !contactSearchError &&
              (service.searchContacts
                ? remoteCandidates !== null && remoteCandidates.length === 0
                : userQuery.trim().length >= 2 && candidates.length === 0) && (
                <p role="status">No active users match this search.</p>
              )}
            <button
              className="sp-chat-primary sp-chat-start"
              type="button"
              disabled={opening || searchingContacts || !candidateId}
              onClick={() => void startConversation()}
            >
              {opening ? 'Opening…' : 'Start Private Conversation →'}
            </button>
          </section>
        </div>
      )}
    </section>
  )
}
