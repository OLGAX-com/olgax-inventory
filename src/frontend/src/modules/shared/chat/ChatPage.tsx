import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ReactNode } from 'react'
import type { SharedChatContact, SharedChatConversation, SharedChatService } from './types'
import { sharedChatRoleOptions, type SharedChatRole } from './types'
import './chat.css'

export type ChatPageProps = {
  conversations: SharedChatConversation[]
  contacts: SharedChatContact[]
  service: SharedChatService
  branchName?: string
  deliveryMode?: 'local' | 'live'
  initialConversationId?: string
  loading?: boolean
  error?: string
  onRetry?: () => void
  initialSearch?: string
  initialContactSearch?: string
  actions?: ReactNode
}

export function ChatPage({ conversations, contacts, service, branchName, deliveryMode = 'local', initialConversationId, loading = false, error, onRetry, initialSearch = '', initialContactSearch = '', actions }: ChatPageProps) {
  const [selectedId, setSelectedId] = useState(initialConversationId ?? conversations[0]?.id ?? '')
  const [query, setQuery] = useState(initialSearch)
  const [draft, setDraft] = useState('')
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
  const contactRequest = useRef<AbortController | null>(null)
  const searchContacts = service.searchContacts
  const [feedback, setFeedback] = useState('')
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const [opening, setOpening] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const blocked = loading || Boolean(error)
  const history = useRef<HTMLDivElement>(null)
  const conversation = conversations.find((item) => item.id === selectedId) ?? conversations[0]
  const filtered = conversations.filter((item) =>
    `${item.name} ${item.username}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const candidates = service.searchContacts
    ? remoteCandidates ?? []
    : contacts.filter((contact) => {
      const query = `${contact.name} ${contact.username} ${contact.role}`.toLowerCase()
      const roles = contact.role.split(',').map(value => value.trim())
      return query.includes(userQuery.trim().toLowerCase()) && (!contactRole || roles.includes(contactRole))
    })

  useEffect(() => {
    if (!creating || !searchContacts) return
    const query = userQuery.trim().replace(/^@/, '')
    const controller = new AbortController()
    contactRequest.current = controller
    const timer = window.setTimeout(() => {
      if (query.length === 1) {
        setRemoteCandidates([])
        setSearchingContacts(false)
        return
      }
      setSearchingContacts(true)
      searchContacts(query, 1, contactRole, controller.signal).then(result => {
        if (controller.signal.aborted) return
        setRemoteCandidates(result.items)
        setContactPage(result.page)
        setContactTotalCount(result.totalCount)
        setContactHasMore(result.hasMore)
      })
        .catch(reason => { if (!controller.signal.aborted) setContactSearchError(reason instanceof Error ? reason.message : 'Could not search authorized contacts.') })
        .finally(() => { if (!controller.signal.aborted) setSearchingContacts(false) })
    }, 250)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [creating, searchContacts, userQuery, contactRole])

  const resetContactSearch = () => {
    contactRequest.current?.abort()
    setRemoteCandidates(null)
    setContactSearchError('')
    setSearchingContacts(false)
    setContactPage(1)
    setContactTotalCount(0)
    setContactHasMore(false)
    setCandidateId('')
  }

  const loadMoreContacts = async () => {
    const signal = contactRequest.current?.signal
    if (!searchContacts || !signal || signal.aborted || searchingContacts || !contactHasMore) return
    setSearchingContacts(true)
    setContactSearchError('')
    try {
      const result = await searchContacts(userQuery.trim().replace(/^@/, ''), contactPage + 1, contactRole, signal)
      if (signal.aborted) return
      setRemoteCandidates(current => [...(current ?? []), ...result.items])
      setContactPage(result.page)
      setContactTotalCount(result.totalCount)
      setContactHasMore(result.hasMore)
    } catch (reason) {
      if (!signal.aborted) setContactSearchError(reason instanceof Error ? reason.message : 'Could not load more active users.')
    } finally { if (!signal.aborted) setSearchingContacts(false) }
  }

  useEffect(() => {
    history.current?.scrollTo({ top: history.current.scrollHeight })
  }, [selectedId, conversation?.messages.length])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    const text = draft.trim()
    if (!text || !conversation || sending || blocked) return
    setSending(true)
    setSendError('')
    try {
      if (await service.sendMessage(conversation.id, text)) {
        setDraft('')
        setFeedback(deliveryMode === 'live' ? 'Message sent.' : 'Message kept in this browser only; no message was delivered.')
      } else setSendError('Could not send this message. Your text has been kept.')
    } catch (reason) {
      setSendError(reason instanceof Error ? reason.message : 'Could not send this message. Your text has been kept.')
    } finally { setSending(false) }
  }

  const startConversation = async () => {
    const target = candidates.find((contact) => contact.id === candidateId)
    if (!target || !service.addContact || opening || blocked) return
    setOpening(true)
    try {
      await service.addContact(target)
      setSelectedId(target.id)
      setCreating(false)
      setUserQuery('')
      setDraft('')
      setFeedback(deliveryMode === 'live' ? '' : 'Opened local demo conversation.')
    } catch (reason) {
      setSendError(reason instanceof Error ? reason.message : 'Could not open this conversation.')
    } finally { setOpening(false) }
  }

  const loadOlder = async () => {
    if (!conversation || !service.loadOlder || loadingOlder) return
    const panel = history.current
    const previousHeight = panel?.scrollHeight ?? 0
    const previousTop = panel?.scrollTop ?? 0
    setLoadingOlder(true)
    try {
      await service.loadOlder(conversation.id)
      requestAnimationFrame(() => { if (panel) panel.scrollTop = previousTop + panel.scrollHeight - previousHeight })
    } catch (reason) {
      setSendError(reason instanceof Error ? reason.message : 'Could not load earlier messages.')
    } finally { setLoadingOlder(false) }
  }

  const selectConversation = async (contactId: string) => {
    if (sending || opening || blocked) return
    if (contactId !== conversation?.id) setDraft('')
    setOpening(true)
    setFeedback('')
    setSendError('')
    try {
      await service.selectConversation?.(contactId)
      setSelectedId(contactId)
    }
    catch (reason) { setSendError(reason instanceof Error ? reason.message : 'Could not open this conversation.') }
    finally { setOpening(false) }
  }

  return <section className="sp-chat-page" aria-label="Private chat">
    <header className="sp-chat-title">
      <div><h1>Private Chat</h1><p>{branchName ?? 'Find an authorized user to start a one-to-one conversation.'}</p></div>
      {service.addContact && !blocked && <button className="sp-chat-primary" type="button" disabled={sending} onClick={() => { resetContactSearch(); setCreating(true); setSendError('') }}>＋ New Private Chat</button>}
    </header>
    <div className="sp-chat-info">{service.searchContacts
      ? 'Search the active user directory. Only conversation participants can access its messages.'
      : "Private conversations are limited to the contacts supplied by this workspace."}</div>
    {error && <div className="sp-chat-error" role="alert">{error}{onRetry && <button type="button" onClick={onRetry}>Retry</button>}</div>}
    {sendError && <p className="sp-chat-error" role="alert">{sendError}</p>}
    {feedback && <p className="sp-chat-feedback" role="status">{feedback}</p>}
    {loading ? <div className="sp-chat-state" role="status">Loading conversations...</div> : error ? null : conversations.length === 0 ?
      <div className="sp-chat-state" role="status">{service.searchContacts ? 'No conversations yet. Start a private chat to send a message.' : 'No other active contacts are available.'}</div> :
      <div className="sp-chat-layout">
        <aside className="sp-chat-directory" aria-label="Conversations">
          <div className="sp-chat-directory-title"><strong>Messages</strong><span>{conversations.length} chats</span></div>
          <label className="sp-chat-search"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search @username..." aria-label="Search conversations" /></label>
          <p className="sp-chat-help">{branchName ? 'Find a branch member' : 'Find a conversation'}</p>
          <div className="sp-chat-contacts">
            {filtered.map((item) => <button key={item.id} type="button" disabled={sending} aria-pressed={item.id === conversation?.id} className={item.id === conversation?.id ? 'is-active' : ''} onClick={() => void selectConversation(item.id)}>
              <span className="sp-chat-avatar">{item.initials}</span><span className="sp-chat-contact-copy"><strong>{item.name}</strong><small>{item.username}</small><small>{item.messages.at(-1)?.text ?? item.preview ?? 'No messages yet'}</small></span>{Boolean(item.unread) && <span className="sp-chat-unread" aria-label={`${item.unread} unread messages`}>{item.unread}</span>}
            </button>)}
            {!filtered.length && <p className="sp-chat-empty">No conversations match this search.</p>}
          </div>
        </aside>
        {conversation ? <section className="sp-chat-conversation" aria-label={`Conversation with ${conversation.name}`}>
          <header className="sp-chat-recipient"><span className="sp-chat-avatar">{conversation.initials}</span><span><strong>{conversation.name}</strong><small>{conversation.username} · {conversation.role}</small></span><b>● Private</b></header>
          <div className="sp-chat-history" ref={history} aria-live="polite">
            {conversation.hasOlderMessages && <button className="sp-chat-load-older" type="button" disabled={loadingOlder} onClick={() => void loadOlder()}>{loadingOlder ? 'Loading…' : 'Load earlier messages'}</button>}
            {conversation.messages.map((message) => <article key={message.id} className={`sp-chat-bubble ${message.from === 'me' ? 'is-me' : ''}`}><p>{message.text}</p><time>{message.time}</time></article>)}
            {!conversation.messages.length && <p className="sp-chat-empty">No messages yet. Start a conversation below.</p>}
          </div>
          <form className="sp-chat-composer" onSubmit={(event) => void send(event)}><input disabled={sending} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Type your private message..." aria-label="Type a message" /><button className="sp-chat-primary" type="submit" disabled={sending || !draft.trim()}>{sending ? 'Sending…' : 'Send ➤'}</button></form>
        </section> : <section className="sp-chat-conversation sp-chat-empty" aria-live="polite">Select a conversation.</section>}
      </div>}
    {actions}
    {creating && !blocked && <div className="sp-chat-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreating(false) }}>
      <section className="sp-chat-dialog" role="dialog" aria-modal="true" aria-labelledby="sp-chat-dialog-title">
        <header><div><h2 id="sp-chat-dialog-title">Start a Private Chat</h2><p>Choose any active AUREVIX user. Role labels help identify the account.</p></div><button type="button" aria-label="Close" onClick={() => setCreating(false)}>×</button></header>
        <label>FILTER BY ROLE<select aria-label="Filter contacts by role" value={contactRole} onChange={(event) => { resetContactSearch(); setContactRole(event.target.value as SharedChatRole) }}>{sharedChatRoleOptions.map(option => <option key={option.value || 'all'} value={option.value}>{option.label}</option>)}</select></label>
        <label>SEARCH USERS<input autoFocus type="search" value={userQuery} onChange={(event) => { resetContactSearch(); setUserQuery(event.target.value) }} placeholder="Search username or display name..." /></label>
        <p className="sp-chat-result-count">{service.searchContacts
          ? `${remoteCandidates?.length ?? 0} of ${contactTotalCount} active users`
          : `${candidates.length} matching ${candidates.length === 1 ? 'user' : 'users'}`}</p>
        {contactSearchError && <p className="sp-chat-error" role="alert">{contactSearchError}</p>}
        {searchingContacts && <p role="status">Searching active users…</p>}
        <div className="sp-chat-results">{candidates.map((contact) => <button key={contact.id} type="button" aria-pressed={contact.id === candidateId} className={candidateId === contact.id ? 'is-selected' : ''} onClick={() => setCandidateId(contact.id)}><span className="sp-chat-avatar">{contact.initials}</span><span><strong>{contact.name}</strong><small>{contact.username}</small><small>{contact.role}</small></span></button>)}</div>
        {service.searchContacts && contactHasMore && <button type="button" disabled={searchingContacts} onClick={() => void loadMoreContacts()}>{searchingContacts ? 'Loading…' : 'Load more active users'}</button>}
        {!searchingContacts && !contactSearchError && (service.searchContacts
          ? remoteCandidates !== null && remoteCandidates.length === 0
          : userQuery.trim().length >= 2 && candidates.length === 0) && <p role="status">No active users match this search.</p>}
        <button className="sp-chat-primary sp-chat-start" type="button" disabled={opening || !candidateId} onClick={() => void startConversation()}>Start Private Conversation →</button>
      </section>
    </div>}
  </section>
}
