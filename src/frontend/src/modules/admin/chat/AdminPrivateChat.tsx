import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { AdminChatView, AdminPrivateChatService, ChatSnapshot } from './types'
import { adminChatDirectory, chatDate, chatTime, contactLocation } from './utils'
import { MAX_CHAT_MESSAGE_LENGTH } from './service'
import { StartPrivateChat } from './StartPrivateChat'
import './privateChat.css'

type State = { adapter: AdminPrivateChatService } & (
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: ChatSnapshot }
)
type FocusRequest = {
  target: 'composer' | 'contact' | 'origin'
  contactId?: string
  scroll?: 'top' | 'bottom'
}
export function AdminPrivateChat({
  service,
  view,
  onViewChange,
}: {
  service: AdminPrivateChatService
  view: AdminChatView
  onViewChange: (view: AdminChatView) => void
}) {
  const [state, setState] = useState<State>({ status: 'loading', adapter: service }),
    [attempt, setAttempt] = useState(0)
  const [modal, setModal] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [feedback, setFeedback] = useState(''),
    [mobileConversation, setMobileConversation] = useState(false)
  const generation = useRef(0),
    locked = useRef(false),
    history = useRef<HTMLDivElement>(null),
    origin = useRef<HTMLButtonElement | null>(null)
  const request = useRef<{ contactId: string; text: string; id: string } | null>(null)
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null),
    focused = useRef<FocusRequest | null>(null)
  useEffect(() => {
    const epoch = ++generation.current
    service
      .load()
      .then((data) => {
        if (generation.current === epoch) setState({ status: 'ready', adapter: service, data })
      })
      .catch((reason) => {
        if (generation.current === epoch)
          setState({
            status: 'error',
            adapter: service,
            message: reason instanceof Error ? reason.message : 'Private Chat is unavailable.',
          })
      })
    return () => {
      generation.current = epoch + 1
    }
  }, [service, attempt])
  useEffect(() => {
    if (!focusRequest || busy || focused.current === focusRequest) return
    // Wait for the committed, enabled controls; a requestAnimationFrame can precede React's commit.
    const target =
      focusRequest.target === 'origin'
        ? origin.current
        : focusRequest.target === 'composer'
          ? document.querySelector<HTMLTextAreaElement>('.av-a11-composer textarea')
          : (document.querySelector<HTMLElement>(
              `[data-chat-contact="${focusRequest.contactId}"]`,
            ) ?? document.querySelector<HTMLElement>('.av-a11-search input'))
    target?.focus({ preventScroll: true })
    if (focusRequest.scroll)
      history.current?.scrollTo({
        top: focusRequest.scroll === 'top' ? 0 : history.current.scrollHeight,
      })
    focused.current = focusRequest
  }, [focusRequest, busy])
  const data =
    service.mode === 'demo' && state.adapter === service && state.status === 'ready'
      ? state.data
      : null
  const conversation =
    data?.conversations.find((item) => item.contactId === view.selectedId) ?? data?.conversations[0]
  const contact = data?.contacts.find((person) => person.id === conversation?.contactId)
  const conversations = data ? adminChatDirectory(data, view.search) : []
  const draft = contact ? (view.drafts[contact.id] ?? '') : ''
  const close = () => {
    setModal(false)
    setFocusRequest({ target: 'origin' })
  }
  const open = async (id: string, focusComposer = false) => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    setFeedback('')
    const epoch = generation.current
    try {
      const next = await service.open(id)
      if (epoch !== generation.current) return
      setState({ status: 'ready', adapter: service, data: next })
      onViewChange({ ...view, selectedId: id, search: focusComposer ? '' : view.search })
      setModal(false)
      setMobileConversation(true)
      setFocusRequest({
        target:
          focusComposer || window.matchMedia('(max-width: 700px)').matches ? 'composer' : 'contact',
        contactId: id,
        scroll: 'top',
      })
    } finally {
      if (epoch === generation.current) {
        locked.current = false
        setBusy(false)
      }
    }
  }
  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!contact || locked.current) return
    if (!draft.trim() || draft.length > MAX_CHAT_MESSAGE_LENGTH) {
      setError('Enter a message of 1–2,000 characters.')
      return
    }
    locked.current = true
    setBusy(true)
    setError('')
    setFeedback('')
    const epoch = generation.current,
      id = contact.id
    if (!request.current || request.current.contactId !== id || request.current.text !== draft)
      request.current = { contactId: id, text: draft, id: crypto.randomUUID() }
    try {
      const next = await service.send(id, draft, request.current.id)
      if (epoch !== generation.current) return
      setState({ status: 'ready', adapter: service, data: next })
      onViewChange({ ...view, drafts: { ...view.drafts, [id]: '' } })
      request.current = null
      setFeedback(
        'Message saved in this signed-in demo session only. Nothing was delivered to another user.',
      )
      setFocusRequest({ target: 'composer', scroll: 'bottom' })
    } catch (reason) {
      if (epoch === generation.current)
        setError(
          reason instanceof Error
            ? reason.message
            : 'Message was not saved. Your draft is retained.',
        )
    } finally {
      if (epoch === generation.current) {
        locked.current = false
        setBusy(false)
      }
    }
  }
  return (
    <main className="av-admin-content av-a11-content" id="admin-dashboard-content" tabIndex={-1}>
      <div className="av-access-eyebrow-row">
        <p className="av-admin-eyebrow">ADMINISTRATION / A11</p>
        <span className="av-access-demo-label">
          {service.mode === 'demo'
            ? 'DEMO · Fictional conversations · Session memory only'
            : 'REAL MODE · Messaging backend unavailable'}
        </span>
      </div>
      <div className="av-access-title-row">
        <div>
          <h1>Private Chat</h1>
          <p>Find registered AUREVIX users by username and start a one-to-one conversation.</p>
        </div>
        <div className="av-access-heading-actions">
          <button
            type="button"
            className="av-access-primary av-a11-new"
            disabled={!data || busy}
            onClick={(event) => {
              event.currentTarget.focus()
              origin.current = event.currentTarget
              setModal(true)
              setError('')
            }}
          >
            + New Private Chat
          </button>
        </div>
      </div>
      <div className="av-a11-information" role="note">
        {service.mode === 'demo'
          ? 'Private 1-to-1 demo conversations · Fictional samples and session-only messages; no cross-user delivery.'
          : 'Private messaging requires an authenticated backend integration. No conversations are available.'}
      </div>
      {(state.adapter !== service || state.status === 'loading') && (
        <p className="av-admin-load-state" role="status">
          Loading Private Chat…
        </p>
      )}
      {state.adapter === service && state.status === 'error' && (
        <div className="av-admin-load-state" role="alert">
          <h2>Private Chat unavailable</h2>
          <p>{state.message}</p>
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Retry chat
          </button>
        </div>
      )}
      {error && (
        <p className="av-a11-error" role="alert">
          {error}
        </p>
      )}
      {data && (
        <div className={`av-a11-workspace${mobileConversation ? ' av-a11-show-conversation' : ''}`}>
          <aside className="av-a11-directory" aria-label="Private conversations">
            <header>
              <h2>Messages</h2>
              <span>
                {data.conversations.length} {data.conversations.length === 1 ? 'chat' : 'chats'}
              </span>
            </header>
            <label className="av-a11-search">
              <span aria-hidden="true">⌕</span>
              <span className="av-dashboard-sr-only">Search conversations by username or name</span>
              <input
                type="search"
                value={view.search}
                onChange={(event) => onViewChange({ ...view, search: event.target.value })}
                maxLength={120}
                placeholder="Search @username..."
              />
            </label>
            <p className="av-a11-directory-help">Find users across branches and roles</p>
            <ul
              className="av-a11-contacts"
              onKeyDown={(event) => {
                if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || busy) return
                const buttons = [
                    ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button'),
                  ],
                  current = buttons.indexOf(document.activeElement as HTMLButtonElement)
                const next =
                  event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? buttons.length - 1
                      : Math.max(
                          0,
                          Math.min(
                            buttons.length - 1,
                            current + (event.key === 'ArrowDown' ? 1 : -1),
                          ),
                        )
                if (buttons[next]) {
                  event.preventDefault()
                  buttons[next].focus()
                  buttons[next].click()
                }
              }}
            >
              {conversations.map((item) => {
                const person = data.contacts.find((candidate) => candidate.id === item.contactId)!,
                  last = item.messages.at(-1)
                return (
                  <li key={item.contactId}>
                    <button
                      type="button"
                      data-chat-contact={person.id}
                      aria-pressed={person.id === contact?.id}
                      disabled={busy}
                      onClick={() => {
                        void open(person.id).catch((reason) =>
                          setError(
                            reason instanceof Error
                              ? reason.message
                              : 'Could not open conversation.',
                          ),
                        )
                      }}
                    >
                      <span className="av-a11-avatar" aria-hidden="true">
                        {person.initials}
                      </span>
                      <span className="av-a11-contact-copy">
                        <strong>{person.name}</strong>
                        <small>@{person.username}</small>
                        <span>{last?.text ?? 'No messages yet'}</span>
                      </span>
                      <span className="av-a11-contact-meta">
                        <time dateTime={last?.at}>{last ? chatTime(last.at) : 'New'}</time>
                        {item.unread > 0 && (
                          <span
                            className="av-a11-unread"
                            aria-label={`${item.unread} unread sample messages`}
                          >
                            {item.unread}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {!conversations.length && (
              <p className="av-a11-empty" role="status">
                {data.conversations.length
                  ? 'No conversations match this search.'
                  : 'No conversations yet. Start a new private chat.'}
              </p>
            )}
            <div className="av-a11-directory-note">
              <strong>USERNAME SEARCH</strong>
              <p>
                Registered demo accounts only · Fictional messages stay in this signed-in session.
              </p>
            </div>
          </aside>
          <section className="av-a11-conversation" aria-label="Selected private conversation">
            {contact && conversation ? (
              <>
                <header className="av-a11-recipient">
                  <button
                    type="button"
                    className="av-a11-back"
                    onClick={() => {
                      setMobileConversation(false)
                      setFocusRequest({ target: 'contact', contactId: contact.id })
                    }}
                  >
                    ← Conversations
                  </button>
                  <span className="av-a11-avatar" aria-hidden="true">
                    {contact.initials}
                  </span>
                  <div>
                    <h2>{contact.name}</h2>
                    <p>
                      @{contact.username} · {contactLocation(contact)}
                    </p>
                  </div>
                  <span className="av-a11-private">● Private</span>
                </header>
                <div
                  className="av-a11-history"
                  ref={history}
                  tabIndex={0}
                  aria-label={`Message history with ${contact.name}`}
                >
                  {!conversation.messages.length && (
                    <p className="av-a11-empty">
                      No messages yet. Save a fictional local message below.
                    </p>
                  )}
                  <ol className="av-a11-messages" aria-live="polite" aria-relevant="additions">
                    {conversation.messages.map((message, index) => (
                      <li key={message.id}>
                        {(index === 0 ||
                          chatDate(conversation.messages[index - 1].at) !==
                            chatDate(message.at)) && (
                          <p className="av-a11-date">
                            {chatDate(message.at).toUpperCase()} · DEMO CONVERSATION
                          </p>
                        )}
                        <div
                          className={`av-a11-bubble${message.sender === 'self' ? ' av-a11-bubble--self' : ''}`}
                        >
                          <span className="av-dashboard-sr-only">
                            {message.sender === 'self' ? 'You' : contact.name}:{' '}
                          </span>
                          <p>{message.text}</p>
                          <small>
                            <time dateTime={message.at}>{chatTime(message.at)}</time> ·{' '}
                            {message.origin === 'sample' ? 'Sample' : 'Local only · not delivered'}
                          </small>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
                <p className="av-a11-privacy">
                  Session-only demo · Messages reset on logout/reload. No end-to-end encryption is
                  provided.
                </p>
                <form className="av-a11-composer" onSubmit={send}>
                  <label>
                    <span className="av-dashboard-sr-only">Private message</span>
                    <textarea
                      rows={1}
                      maxLength={MAX_CHAT_MESSAGE_LENGTH}
                      placeholder="Type your private message..."
                      value={draft}
                      disabled={busy}
                      onChange={(event) =>
                        onViewChange({
                          ...view,
                          drafts: { ...view.drafts, [contact.id]: event.target.value },
                        })
                      }
                    />
                  </label>
                  <button
                    type="submit"
                    className="av-access-primary"
                    disabled={busy || !draft.trim()}
                  >
                    {busy ? 'Saving…' : 'Send →'}
                  </button>
                  <small>
                    {draft.length}/{MAX_CHAT_MESSAGE_LENGTH} · Local demo, no delivery
                  </small>
                </form>
              </>
            ) : (
              <div className="av-a11-empty">
                <h2>Select a conversation</h2>
                <p>Choose a registered demo contact or start a private chat.</p>
              </div>
            )}
          </section>
        </div>
      )}
      <p className="av-a11-feedback" role="status" aria-live="polite">
        {feedback}
      </p>
      {modal && data && (
        <StartPrivateChat
          service={service}
          onClose={close}
          onOpen={(id) => open(id, true)}
          busy={busy}
        />
      )}
    </main>
  )
}
