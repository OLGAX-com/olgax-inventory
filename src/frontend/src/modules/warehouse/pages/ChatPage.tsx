import { useState } from 'react'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse } from '../data/warehouseStore'
import { StartChatModal } from '../components/WarehousePopups'

export function ChatPage({ initialChatId }: { initialChatId?: string }) {
  const { conversations, sendChatMessage } = useWarehouse()

  const [activeId, setActiveId] = useState(initialChatId || conversations[0]?.id || '')
  const [searchQuery, setSearchQuery] = useState('')
  const [inputText, setInputText] = useState('')
  const [newChatModalOpen, setNewChatModalOpen] = useState(false)

  const filteredConversations = conversations.filter(
    (c) =>
      searchQuery.trim() === '' ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.username.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const activeConvo = conversations.find((c) => c.id === activeId) || conversations[0]

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputText.trim() || !activeConvo) return
    sendChatMessage(activeConvo.id, inputText.trim())
    setInputText('')
  }

  return (
    <div className="wm-page wm-fade-in">
      <div className="wm-page-header">
        <div>
          <h2>Private Chat</h2>
          <p>Search any registered AUREVIX username and start a private conversation across system roles.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => setNewChatModalOpen(true)}
          >
            <WarehouseIcon name="plus" size={16} />
            <span>New Private Chat</span>
          </button>
        </div>
      </div>

      <div className="wm-notice-strip wm-notice-strip--blue">
        <span>◈</span>
        <span>
          Private 1-to-1 conversations • Only participants can view their messages when access is enforced in the app.
        </span>
      </div>

      <div className="wm-chat-layout">
        {/* Left Conversations Sidebar (Figma 749:3171) */}
        <aside className="wm-chat-sidebar">
          <div className="wm-chat-sidebar-head">
            <h3>Messages</h3>
            <span className="wm-context-pill">{conversations.length} chats</span>
          </div>

          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={14} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search @username…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <small className="wm-td-muted">Find registered users across warehouses, branches and roles</small>

          <div className="wm-chat-list">
            {filteredConversations.map((c, idx) => {
              const isSelected = c.id === activeConvo?.id
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`wm-chat-item ${isSelected ? 'active' : ''}`}
                  onClick={() => setActiveId(c.id)}
                >
                  <div className={`wm-avatar-circle ${idx === 0 ? 'wm-avatar-circle--green' : ''}`}>
                    {c.initials}
                  </div>
                  <div className="wm-chat-item-body">
                    <div className="wm-chat-item-top">
                      <strong>{c.name}</strong>
                      <small className="wm-td-muted">
                        {c.messages[c.messages.length - 1]?.time || 'Now'}
                      </small>
                    </div>
                    <span className="wm-chat-item-username">{c.username}</span>
                    <p className="wm-chat-item-snippet">{c.snippet}</p>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="wm-chat-note-box">
            <strong>USERNAME SEARCH</strong>
            Choose a registered account to open a private chat. Results and conversations shown here are demonstration data.
          </div>
        </aside>

        {/* Right Active Chat Pane */}
        {activeConvo ? (
          <main className="wm-chat-pane">
            <div className="wm-chat-pane-header">
              <div className="wm-chat-pane-user">
                <div className="wm-avatar-circle wm-avatar-circle--green">
                  {activeConvo.initials}
                </div>
                <div className="wm-chat-pane-meta">
                  <strong>{activeConvo.name}</strong>
                  <small>
                    {activeConvo.username} • {activeConvo.role} • Central Warehouse
                  </small>
                </div>
              </div>
              <span className="wm-status-pill wm-status-pill--approved">
                <span className="wm-status-dot" />
                Private
              </span>
            </div>

            <div className="wm-chat-messages-area">
              <div className="wm-chat-date-divider">TODAY · 21 OCT 2026</div>
              {activeConvo.messages.map((m) => {
                const isMe = m.from === 'me'
                return (
                  <div
                    key={m.id}
                    className={`wm-message-bubble-row ${isMe ? 'wm-message--me' : 'wm-message--them'}`}
                  >
                    <div className="wm-message-bubble">
                      <p>{m.text}</p>
                      <span className="wm-message-time">{m.time}</span>
                    </div>
                  </div>
                )
              })}
              <p className="wm-td-muted" style={{ textAlign: 'center', marginTop: 'auto', paddingTop: '12px' }}>
                End-to-end encryption is not implied by this UI prototype.
              </p>
            </div>

            <form onSubmit={handleSend} className="wm-chat-input-bar">
              <input
                type="text"
                placeholder="Type your private message…"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="wm-chat-text-input"
              />
              <button
                type="submit"
                className="wm-btn wm-btn--primary"
                disabled={!inputText.trim()}
              >
                Send ➤
              </button>
            </form>
          </main>
        ) : (
          <div style={{ display: 'grid', placeItems: 'center', padding: '40px' }}>
            <p className="wm-td-muted">Select a conversation or start a new private chat.</p>
          </div>
        )}
      </div>

      {newChatModalOpen && (
        <StartChatModal
          onClose={() => setNewChatModalOpen(false)}
          onChatSelected={(newId) => setActiveId(newId)}
        />
      )}
    </div>
  )
}
