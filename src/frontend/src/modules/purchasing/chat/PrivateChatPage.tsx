import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { Session } from '../../../services/auth'
import { FeedbackDialog } from '../components/FeedbackDialog'
import { createPrivateChatService, MAX_CHAT_MESSAGE_LENGTH } from './service'
import type { ChatContact, ChatSnapshot, PrivateChatService } from './types'
import './privateChat.css'

type State = ({ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: ChatSnapshot }) & { adapter: PrivateChatService }
const time = (at: string) => new Intl.DateTimeFormat('en-LK', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Colombo' }).format(new Date(at))
function Avatar({ contact }: { contact: ChatContact }) {
  return <span aria-hidden="true" className={`p-chat-avatar ${contact.role === 'Supplier' ? 'p-chat-avatar-supplier' : ''}`}>{contact.initials}</span>
}
export function PrivateChatPage({ session, search, onSearch, service }: {
  session: Session; search: string; onSearch: (query: string) => void; service?: PrivateChatService
}) {
  const adapter = useMemo(() => service ?? createPrivateChatService({ session }), [service, session])
  const [state, setState] = useState<State>({ status: 'loading', adapter })
  const [retry, setRetry] = useState(0), [selectedId, setSelectedId] = useState(''), [newChat, setNewChat] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(''), [error, setError] = useState(''), [mobileConversation, setMobileConversation] = useState(false)
  const [resetting, setResetting] = useState(false)
  const history = useRef<HTMLDivElement>(null), generation = useRef(0)
  useEffect(() => {
    const epoch = ++generation.current
    adapter.load().then(data => { if (generation.current === epoch) setState({ status: 'ready', adapter, data }) })
      .catch((reason: unknown) => { if (generation.current === epoch) setState({ status: 'error', adapter, message: reason instanceof Error ? reason.message : 'Could not load Private Chat.' }) })
    return () => { generation.current = epoch + 1 }
  }, [adapter, retry])
  const view = state.adapter === adapter ? state : { status: 'loading' as const }
  const data = view.status === 'ready' ? view.data : null
  const conversation = data?.conversations.find(item => item.contactId === selectedId) ?? data?.conversations[0]
  const contact = data?.contacts.find(item => item.id === conversation?.contactId)
  useEffect(() => { history.current?.scrollTo({ top: 0 }) }, [contact?.id])
  const open = async (id: string) => {
    const epoch = generation.current
    setBusy(true); setError(''); setFeedback('')
    try {
      const next = await adapter.open(id)
      if (generation.current !== epoch) return
      setState({ status: 'ready', adapter, data: next }); setSelectedId(id); setNewChat(false); setMobileConversation(true)
    } catch (reason) { if (generation.current === epoch) setError(reason instanceof Error ? reason.message : 'Could not open conversation.') }
    finally { if (generation.current === epoch) setBusy(false) }
  }
  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!contact || busy) return
    const id = contact.id, epoch = generation.current
    setBusy(true); setError(''); setFeedback('')
    try {
      const next = await adapter.send(id, drafts[id] ?? '')
      if (generation.current !== epoch) return
      setState({ status: 'ready', adapter, data: next }); setDrafts(old => ({ ...old, [id]: '' }))
      setFeedback('Message saved to this demo session only. No message was delivered to another user.')
      requestAnimationFrame(() => history.current?.scrollTo({ top: history.current.scrollHeight }))
    } catch (reason) { if (generation.current === epoch) setError(reason instanceof Error ? reason.message : 'Could not save message. Your text has been kept.') }
    finally { if (generation.current === epoch) setBusy(false) }
  }
  const reset = async () => {
    const epoch = generation.current
    setBusy(true)
    try {
      const next = await adapter.reset()
      if (generation.current !== epoch) return
      setState({ status: 'ready', adapter, data: next }); setSelectedId(''); setDrafts({}); setResetting(false); setMobileConversation(false); setError(''); setFeedback('Chat demo reset for this browser identity only. Purchasing drafts and other modules were preserved.')
    } catch (reason) { if (generation.current === epoch) setError(reason instanceof Error ? reason.message : 'Could not reset chat.') }
    finally { if (generation.current === epoch) setBusy(false) }
  }
  const query = search.trim().replace(/^@/, '').toLowerCase()
  const conversations = data?.conversations.filter(item => data.contacts.find(person => person.id === item.contactId)?.username.includes(query)) ?? []
  return <>
    <button type="button" className="p01-primary p-chat-new" disabled={!data || busy} onClick={() => { setError(''); setNewChat(true) }}>+ New Private Chat</button>
    <div className="p-chat-information"><span aria-hidden="true">◈</span><p><strong>{session.mode === 'demo' ? 'DEMO MODE' : 'REAL MODE'}</strong> · Private 1-to-1 conversations. {session.mode === 'demo' ? 'Fictional contacts and browser-only messages; no cross-user delivery.' : 'A shared chat backend is required.'} Backend participant access control is required; this UI does not provide end-to-end encryption.</p></div>
    {view.status === 'loading' && <div className="p01-panel p01-load-state" role="status">Loading Private Chat...</div>}
    {view.status === 'error' && <div className="p01-panel p01-load-state" role="alert"><h2>Private Chat unavailable</h2><p>{view.message}</p><button onClick={() => { setState({ status: 'loading', adapter }); setRetry(value => value + 1) }}>Retry chat</button></div>}
    {data?.storageWarning && <div className="p-storage-warning" role="alert">{data.storageWarning}</div>}
    {error && !newChat && <p className="p-chat-error" role="alert">{error}</p>}
    {feedback && <p className="p-chat-feedback" role="status">{feedback}</p>}
    {data && <section className={`p-chat-workspace ${mobileConversation ? 'p-chat-show-conversation' : ''}`} aria-label="Private chat workspace">
      <aside className="p-chat-directory" aria-label="Conversations">
        <div className="p-chat-directory-title"><h2>Messages</h2><span>{data.conversations.length} chats</span></div>
        <label className="p-chat-search"><span aria-hidden="true">⌕</span><span className="p01-sr-only">Search conversations by username</span><input type="search" value={search} onChange={event => onSearch(event.target.value)} placeholder="Search @username..." /></label>
        <p className="p-chat-help">Find suppliers, warehouse teams and branch managers</p>
        <ul className="p-chat-contacts">{conversations.map(item => {
          const person = data.contacts.find(candidate => candidate.id === item.contactId)!
          const last = item.messages.at(-1)
          return <li key={item.contactId}><button type="button" aria-pressed={contact?.id === person.id} disabled={busy} onClick={() => void open(person.id)}>
            <Avatar contact={person} /><span className="p-chat-contact-copy"><strong>{person.name}</strong><small>@{person.username}</small><span>{last?.text ?? 'No messages yet'}</span></span><span className="p-chat-contact-meta"><time dateTime={last?.at}>{last ? time(last.at) : 'New'}</time>{item.unread > 0 && <span className="p-chat-unread" aria-label={`${item.unread} unread sample messages`}>{item.unread}</span>}</span>
          </button></li>
        })}</ul>
        {!conversations.length && <p className="p01-empty" role="status">{data.conversations.length ? 'No conversations match this username.' : 'No conversations yet. Start a new private chat.'}</p>}
        <div className="p-chat-directory-note"><strong>USERNAME SEARCH</strong><p>Find an authorized demo contact to start a private chat. All users and messages shown here are fictional.</p></div>
      </aside>
      <section className="p-chat-conversation" aria-label="Selected conversation">
        {contact && conversation ? <>
          <header className="p-chat-recipient"><button className="p-chat-back" onClick={() => setMobileConversation(false)}>Back to conversations</button><Avatar contact={contact} /><div><h2>{contact.name}</h2><p>@{contact.username} · {contact.role}</p></div><span className="p-chat-private">● Private</span></header>
          <div className="p-chat-history" ref={history} tabIndex={0} aria-label={`Message history with ${contact.name}`}>
            <p className="p-chat-sample-label">FICTIONAL SAMPLE / LOCAL CONVERSATION</p>
            {!conversation.messages.length && <p className="p01-empty">No messages yet. Save a fictional message below.</p>}
            <ol className="p-chat-messages">{conversation.messages.map(message => <li key={message.id} className={message.sender === 'self' ? 'p-chat-message-self' : ''}>
              <span className="p01-sr-only">{message.sender === 'self' ? 'You' : contact.name}: </span><p>{message.text}</p><small><time dateTime={message.at}>{time(message.at)}</time>{message.origin === 'local-only' ? ' · Local only — not delivered' : ' · Sample'}</small>
            </li>)}</ol><p className="p-chat-disclaimer">Prototype messages only; backend permissions are required. Chat text does not change orders, deliveries, or stock.</p>
          </div>
          <form className="p-chat-composer" onSubmit={send}><label><span className="p01-sr-only">Private message</span><textarea rows={2} value={drafts[contact.id] ?? ''} onChange={event => setDrafts(old => ({ ...old, [contact.id]: event.target.value }))} maxLength={MAX_CHAT_MESSAGE_LENGTH} placeholder="Type your private message..." disabled={busy} /></label><button type="submit" className="p01-primary" disabled={busy || !drafts[contact.id]?.trim()}>{busy ? 'Saving...' : 'Send ➤'}</button><small>DEMO: save locally, no delivery · {(drafts[contact.id] ?? '').length}/{MAX_CHAT_MESSAGE_LENGTH}</small></form>
        </> : <div className="p01-empty"><h2>Select a conversation</h2><p>Choose a fictional contact or start a new chat.</p></div>}
      </section>
    </section>}
    {data && <button className="p-chat-reset" disabled={busy} onClick={() => setResetting(true)}>Reset Chat Demo</button>}
    {newChat && <FeedbackDialog onClose={() => setNewChat(false)} content={{ title: 'Start a Private Chat', label: 'FICTIONAL DEMO CONTACTS', primary: { label: 'Cancel', run: () => setNewChat(false) }, message: <>{error && <p role="alert">{error}</p>}<NewChat service={adapter} onOpen={open} busy={busy} /></> }} />}
    {resetting && <FeedbackDialog onClose={() => setResetting(false)} content={{ title: 'Reset Chat Demo?', message: 'Remove saved chat messages and unread changes for this local demo identity only? Purchasing drafts and other module data will be preserved. This cannot be undone.', primary: { label: busy ? 'Resetting...' : 'Reset chat messages', run: () => { if (!busy) void reset() } }, secondary: { label: 'Cancel', run: () => setResetting(false) } }} />}
  </>
}
function NewChat({ service, onOpen, busy }: { service: PrivateChatService; onOpen: (id: string) => Promise<void>; busy: boolean }) {
  const [query, setQuery] = useState(''), [attempt, setAttempt] = useState(0)
  const [results, setResults] = useState<{ query: string; contacts: ChatContact[] } | null>(null), [error, setError] = useState('')
  useEffect(() => {
    let active = true
    service.searchContacts(query).then(contacts => { if (active) { setResults({ query, contacts }); setError('') } })
      .catch(() => { if (active) setError('Could not search authorized contacts. Please retry.') })
    return () => { active = false }
  }, [service, query, attempt])
  return <div className="p-chat-lookup"><label>Username<input autoFocus type="search" value={query} maxLength={120} onChange={event => setQuery(event.target.value)} placeholder="Search @username..." /></label>
    {error ? <div role="alert">{error}<button onClick={() => setAttempt(value => value + 1)}>Retry contact search</button></div> : results?.query !== query ? <p role="status">Searching contacts...</p> : <><p role="status">{results.contacts.length} matching authorized demo contacts</p><ul>{results.contacts.map(contact => <li key={contact.id}><button disabled={busy} onClick={() => void onOpen(contact.id)}><Avatar contact={contact} /><span><strong>{contact.name}</strong><small>@{contact.username}</small><small>{contact.role} · 1-to-1 only</small></span><span>Start →</span></button></li>)}</ul>{!results.contacts.length && <p>No authorized demo contacts match this username.</p>}</>}
    <p>Production search must return only users the authenticated participant is authorized to contact. This local demo list is not an access-control mechanism.</p>
  </div>
}
