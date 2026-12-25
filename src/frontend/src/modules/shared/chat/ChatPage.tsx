import { useRef, useState, type ReactNode } from 'react'
import { errorText } from '../../../utils/errorText'
import { MAX_CHAT_MESSAGE_LENGTH } from '../../purchasing/chat/limits'
import { ClearChatDialog } from './ClearChatDialog'
import { ContactPicker } from './ContactPicker'
import { ConversationList } from './ConversationList'
import { ConversationPanel } from './ConversationPanel'
import type { SharedChatContact, SharedChatConversation, SharedChatService } from './types'
import './chat.css'

export type ChatPageProps = {
  conversations: SharedChatConversation[]
  contacts: SharedChatContact[]
  service: SharedChatService
  branchName?: string
  /** Text below the page title and below the conversation search. */
  description?: string
  searchHelp?: string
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

const sendFailed = 'Could not send this message. Your text has been kept.'
const noDraft = { contactId: '', text: '' }

function BinIcon() {
  return (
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
  )
}

/** Private chat screen of every role. The service prop decides if messages are sent or only local. */
export function ChatPage({
  conversations,
  contacts,
  service,
  branchName,
  description = branchName ?? 'Find an authorized user to start a one-to-one conversation.',
  searchHelp = branchName ? 'Find a branch member' : 'Find a conversation',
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
  // The draft belongs to one contact. It is never shown or sent in another conversation.
  const [draft, setDraft] = useState(noDraft)
  const [action, setAction] = useState<'opening' | 'sending' | 'loadingOlder' | null>(null)
  const [feedback, setFeedback] = useState('')
  const [actionError, setActionError] = useState('')
  /** Search text of the open contact window, or null while the window is closed. */
  const [contactSearch, setContactSearch] = useState(initialContactSearch || null)
  const [clearTarget, setClearTarget] = useState<SharedChatContact | null>(null)
  const newChatButton = useRef<HTMLButtonElement>(null)
  const clearButton = useRef<HTMLButtonElement>(null)

  const unavailable = loading || Boolean(error)
  const busy = action !== null || clearTarget !== null
  const live = deliveryMode === 'live'
  const currentId = selectedConversationId ?? selectedId
  const conversation =
    conversations.find((item) => item.id === currentId) ??
    (selectedConversationId === undefined ? conversations[0] : undefined)
  const draftText = conversation && draft.contactId === conversation.id ? draft.text : ''

  const runAction = async (
    name: NonNullable<typeof action>,
    work: () => Promise<void>,
    failure: string,
  ) => {
    if (busy || unavailable) return
    setAction(name)
    setActionError('')
    try {
      await work()
    } catch (reason) {
      setActionError(errorText(reason, failure))
    } finally {
      setAction(null)
    }
  }

  const send = () => {
    const text = draftText.trim()
    if (!conversation || conversation.active === false) return
    if (!text || text.length > MAX_CHAT_MESSAGE_LENGTH) return
    void runAction(
      'sending',
      async () => {
        if (!(await service.sendMessage(conversation.id, text))) throw new Error(sendFailed)
        setDraft(noDraft)
        setFeedback(live ? '' : 'Message kept in this browser only; no message was delivered.')
      },
      sendFailed,
    )
  }

  const loadOlder = () =>
    runAction(
      'loadingOlder',
      async () => {
        if (conversation) await service.loadOlder?.(conversation.id)
      },
      'Could not load earlier messages.',
    )

  const showConversation = (contactId: string) => {
    if (contactId !== conversation?.id) setDraft(noDraft)
    setSelectedId(contactId)
  }

  const selectConversation = (contactId: string) => {
    setFeedback('')
    void runAction(
      'opening',
      async () => {
        await service.selectConversation?.(contactId)
        showConversation(contactId)
      },
      'Could not open this conversation.',
    )
  }

  // The contact window shows a failure itself, so the error is not caught here.
  const startConversation = async (contact: SharedChatContact) => {
    if (!service.addContact || busy || unavailable) return
    setAction('opening')
    try {
      await service.addContact(contact)
      showConversation(contact.id)
      setContactSearch(null)
      setQuery('')
      setActionError('')
      setFeedback(live ? '' : 'Opened local demo conversation.')
    } finally {
      setAction(null)
    }
  }

  const clearConversation = async (contact: SharedChatContact) => {
    await service.clearConversation?.(contact.id)
    setClearTarget(null)
    setDraft(noDraft)
    setFeedback('')
    setActionError('')
  }

  const clearChatButton = service.clearConversation && (
    <button
      ref={clearButton}
      type="button"
      className="sp-chat-clear"
      disabled={busy}
      onClick={() => setClearTarget(conversation ?? null)}
      aria-label="Clear chat"
      title="Clear chat"
    >
      <BinIcon />
      <span>Clear Chat</span>
    </button>
  )

  return (
    <section className="sp-chat-page" aria-label="Private chat">
      <header className="sp-chat-title">
        <div>
          <h1>Private Chat</h1>
          <p>{description}</p>
        </div>
        {service.addContact && !unavailable && (
          <button
            ref={newChatButton}
            className="sp-chat-primary"
            type="button"
            disabled={busy}
            onClick={() => {
              setContactSearch('')
              setActionError('')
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
      {actionError && (
        <p className="sp-chat-error" role="alert">
          {actionError}
        </p>
      )}
      {feedback && (
        <p className="sp-chat-feedback" role="status">
          {feedback}
        </p>
      )}
      {loading && (
        <div className="sp-chat-state" role="status">
          Loading conversations...
        </div>
      )}
      {!unavailable && conversations.length === 0 && (
        <div className="sp-chat-state" role="status">
          {service.searchContacts
            ? 'No conversations yet. Start a private chat to send a message.'
            : 'No other active contacts are available.'}
        </div>
      )}
      {!unavailable && conversations.length > 0 && (
        <div className="sp-chat-layout">
          <ConversationList
            conversations={conversations}
            selectedId={conversation?.id}
            query={query}
            onQueryChange={setQuery}
            help={searchHelp}
            disabled={busy}
            onSelect={selectConversation}
          />
          {conversation ? (
            <ConversationPanel
              conversation={conversation}
              draft={draftText}
              onDraftChange={(text) => setDraft({ contactId: conversation.id, text })}
              action={action}
              disabled={busy}
              headerActions={clearChatButton}
              onLoadOlder={loadOlder}
              onSend={send}
            />
          ) : (
            <section className="sp-chat-conversation sp-chat-empty" aria-live="polite">
              Select a conversation.
            </section>
          )}
        </div>
      )}
      {actions}
      {clearTarget && (
        <ClearChatDialog
          contact={clearTarget}
          openButton={clearButton}
          onClear={() => clearConversation(clearTarget)}
          onClose={() => setClearTarget(null)}
        />
      )}
      {contactSearch !== null && !unavailable && (
        <ContactPicker
          contacts={contacts}
          searchContacts={service.searchContacts}
          initialQuery={contactSearch}
          openButton={newChatButton}
          opening={action === 'opening'}
          onStart={startConversation}
          onClose={() => setContactSearch(null)}
        />
      )}
    </section>
  )
}
