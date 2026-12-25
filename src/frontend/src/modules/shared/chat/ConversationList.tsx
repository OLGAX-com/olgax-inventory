import type { SharedChatConversation } from './types'

type ConversationListProps = {
  conversations: SharedChatConversation[]
  selectedId: string | undefined
  query: string
  onQueryChange: (query: string) => void
  help: string
  disabled: boolean
  onSelect: (contactId: string) => void
}

export function ConversationList({
  conversations,
  selectedId,
  query,
  onQueryChange,
  help,
  disabled,
  onSelect,
}: ConversationListProps) {
  const wanted = query.trim().toLowerCase()
  const visible = conversations.filter((item) =>
    `${item.name} ${item.username}`.toLowerCase().includes(wanted),
  )
  return (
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
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search @username..."
          aria-label="Search conversations"
        />
      </label>
      <p className="sp-chat-help">{help}</p>
      <div className="sp-chat-contacts">
        {visible.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            aria-pressed={item.id === selectedId}
            className={item.id === selectedId ? 'is-active' : ''}
            onClick={() => onSelect(item.id)}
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
        {!visible.length && <p className="sp-chat-empty">No conversations match this search.</p>}
      </div>
    </aside>
  )
}
