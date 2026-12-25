import { useEffect, useRef, type ReactNode } from 'react'
import { MAX_CHAT_MESSAGE_LENGTH } from '../../purchasing/chat/limits'
import type { SharedChatConversation } from './types'

const nearBottomPixels = 80

type ConversationPanelProps = {
  conversation: SharedChatConversation
  draft: string
  onDraftChange: (text: string) => void
  action: 'opening' | 'sending' | 'loadingOlder' | null
  disabled: boolean
  /** Buttons of this conversation, for example "Clear Chat". */
  headerActions: ReactNode
  onLoadOlder: () => Promise<void>
  onSend: () => void
}

function accountNote({ active, setupPending }: SharedChatConversation) {
  if (active === false) return ' · Inactive account'
  return setupPending ? ' · Account setup pending' : ''
}

/** Messages of the selected conversation and the field to write a new one. */
export function ConversationPanel({
  conversation,
  draft,
  onDraftChange,
  action,
  disabled,
  headerActions,
  onLoadOlder,
  onSend,
}: ConversationPanelProps) {
  const history = useRef<HTMLDivElement>(null)
  const nearBottom = useRef(true)
  const shownConversation = useRef('')
  const shownMessage = useRef<string | number | undefined>(undefined)
  const inactive = conversation.active === false
  const lastMessage = conversation.messages.at(-1)

  // Show the newest message, but do not move a reader who scrolled up to older messages.
  useEffect(() => {
    const opened = shownConversation.current !== conversation.id
    const received = shownMessage.current !== lastMessage?.id
    if (opened || (received && (nearBottom.current || lastMessage?.from === 'me')))
      history.current?.scrollTo({ top: history.current.scrollHeight })
    shownConversation.current = conversation.id
    shownMessage.current = lastMessage?.id
  }, [conversation.id, lastMessage?.id, lastMessage?.from])

  const loadOlder = async () => {
    const panel = history.current
    const heightBefore = panel?.scrollHeight ?? 0
    const topBefore = panel?.scrollTop ?? 0
    await onLoadOlder()
    // Older messages are added above, so the same message must stay in view.
    requestAnimationFrame(() => {
      if (panel) panel.scrollTop = topBefore + panel.scrollHeight - heightBefore
    })
  }

  return (
    <section className="sp-chat-conversation" aria-label={`Conversation with ${conversation.name}`}>
      <header className="sp-chat-recipient">
        <span className="sp-chat-avatar">{conversation.initials}</span>
        <span>
          <strong>{conversation.name}</strong>
          <small>
            {conversation.username} · {conversation.role}
            {accountNote(conversation)}
          </small>
        </span>
        <div className="sp-chat-recipient-actions">
          <b>● Private</b>
          {headerActions}
        </div>
      </header>
      <div
        className="sp-chat-history"
        ref={history}
        aria-live="polite"
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
          nearBottom.current = scrollHeight - scrollTop - clientHeight < nearBottomPixels
        }}
      >
        {conversation.hasOlderMessages && (
          <button
            className="sp-chat-load-older"
            type="button"
            disabled={disabled}
            onClick={() => void loadOlder()}
          >
            {action === 'loadingOlder' ? 'Loading…' : 'Load earlier messages'}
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
      <form
        className="sp-chat-composer"
        onSubmit={(event) => {
          event.preventDefault()
          onSend()
        }}
      >
        <input
          disabled={disabled || inactive}
          maxLength={MAX_CHAT_MESSAGE_LENGTH}
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          placeholder={inactive ? 'This account is inactive' : 'Type your private message...'}
          aria-label="Type a message"
        />
        <button
          className="sp-chat-primary"
          type="submit"
          disabled={disabled || inactive || !draft.trim()}
        >
          {action === 'sending' ? 'Sending…' : 'Send ➤'}
        </button>
      </form>
    </section>
  )
}
