import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse } from '../data/warehouseDemo'
import { StartChatModal } from '../components/WarehousePopups'

export function ChatPage({ initialChatId }: { initialChatId?: string }) {
  const { conversations, sendChatMessage } = useWarehouse()

  const [activeId, setActiveId] = useState(initialChatId || conversations[0]?.id || '')
  const [inputText, setInputText] = useState('')
  const [newChatModalOpen, setNewChatModalOpen] = useState(false)

  const activeConvo = conversations.find((c) => c.id === activeId) || conversations[0]

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputText.trim() || !activeConvo) return
    sendChatMessage(activeConvo.id, inputText.trim())
    setInputText('')
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-chat-layout">
        {/* Left Conversations Sidebar */}
        <aside className="wm-chat-sidebar">
          <div className="wm-chat-sidebar-head">
            <h3>Direct Messages</h3>
            <button
              type="button"
              className="wm-btn wm-btn--primary wm-btn--xs"
              onClick={() => setNewChatModalOpen(true)}
            >
              <WarehouseIcon name="plus" size={14} />
              <span>New Chat</span>
            </button>
          </div>

          <div className="wm-chat-list">
            {conversations.map((c) => {
              const isSelected = c.id === activeConvo?.id
              return (
                <div
                  key={c.id}
                  className={`wm-chat-item ${isSelected ? 'active' : ''}`}
                  onClick={() => setActiveId(c.id)}
                >
                  <div className="wm-avatar-circle">
                    {c.initials}
                    {c.online && <span className="wm-online-dot" />}
                  </div>
                  <div className="wm-chat-item-body">
                    <div className="wm-chat-item-top">
                      <strong>{c.name}</strong>
                      <small className="wm-td-muted">
                        {c.messages[c.messages.length - 1]?.time || 'Now'}
                      </small>
                    </div>
                    <span className="wm-chat-item-role">{c.role}</span>
                    <p className="wm-chat-item-snippet">{c.snippet}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </aside>

        {/* Right Active Chat Pane */}
        {activeConvo ? (
          <main className="wm-chat-pane">
            <div className="wm-chat-pane-header">
              <div className="wm-avatar-circle">
                {activeConvo.initials}
                {activeConvo.online && <span className="wm-online-dot" />}
              </div>
              <div className="wm-chat-pane-meta">
                <strong>{activeConvo.name}</strong>
                <small>
                  {activeConvo.role} · {activeConvo.username}
                </small>
              </div>
            </div>

            <div className="wm-chat-messages-area">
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
            </div>

            <form onSubmit={handleSend} className="wm-chat-input-bar">
              <input
                type="text"
                placeholder={`Message ${activeConvo.name}…`}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="wm-chat-text-input"
              />
              <button
                type="submit"
                className="wm-btn wm-btn--primary"
                disabled={!inputText.trim()}
              >
                Send Message
              </button>
            </form>
          </main>
        ) : (
          <div className="wm-chat-empty">
            <p>Select a conversation or start a new chat.</p>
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
