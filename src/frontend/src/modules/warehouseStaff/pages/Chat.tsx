import { useState } from 'react'
import { WarehouseStaffTitle } from '../components/WarehouseStaffChrome'
import { NewChatModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../warehouseStaffStore'

export function Chat() {
  const { chats, sendChatMessage, startNewChat } = useWarehouseStaff()

  const [activeChatId, setActiveChatId] = useState('sahiru')
  const [searchTerm, setSearchTerm] = useState('')
  const [inputMessage, setInputMessage] = useState('')
  const [newChatModalOpen, setNewChatModalOpen] = useState(false)

  const activeChat = chats.find((c) => c.id === activeChatId) || chats[0]

  const filteredChats = chats.filter(
    (c) =>
      !searchTerm ||
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.username.toLowerCase().includes(searchTerm.toLowerCase())
  )

  function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault()
    if (!inputMessage.trim()) return
    sendChatMessage(activeChat.id, inputMessage.trim())
    setInputMessage('')
  }

  return (
    <>
      <WarehouseStaffTitle
        eyebrow="CHAT"
        title="Private Chat"
        description="Search any registered AUREVIX username and privately chat with users across system roles."
      >
        <button
          type="button"
          className="ws-btn-primary"
          onClick={() => setNewChatModalOpen(true)}
        >
          + &nbsp; New Private Chat
        </button>
      </WarehouseStaffTitle>

      <div className="ws-info-box">
        <span>◈</span>
        <p>
          Private 1-to-1 conversations • Only participants can view their messages when access is enforced in the app.
        </p>
      </div>

      <section className="ws-chat-layout">
        {/* Left Directory */}
        <aside className="ws-chat-sidebar">
          <div className="ws-chat-sidebar-head">
            <strong>Messages</strong>
            <span className="ws-pill ws-pill--blue" style={{ fontSize: '11px' }}>
              {chats.length} chats
            </span>
          </div>

          <input
            className="ws-chat-search-input"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="⌕  Search @username…"
            aria-label="Search conversations"
          />
          <small>Find registered users across all branches and roles</small>

          <div className="ws-chat-list">
            {filteredChats.map((c) => {
              const isActive = c.id === activeChat.id
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`ws-chat-contact-btn ${isActive ? 'active' : ''}`}
                  onClick={() => setActiveChatId(c.id)}
                >
                  <span className="ws-contact-avatar-pill">{c.initials}</span>
                  <div className="ws-contact-meta">
                    <strong>{c.name}</strong>
                    <small>{c.username}</small>
                    <p>{c.snippet}</p>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="ws-info-box" style={{ marginTop: '16px' }}>
            <span>ℹ</span>
            <div>
              <strong>USERNAME SEARCH</strong>
              <p>Choose a registered account to open a private chat. Messages are saved locally.</p>
            </div>
          </div>
        </aside>

        {/* Right Active Conversation */}
        <main className="ws-chat-main">
          <div className="ws-chat-header-bar">
            <span className="ws-contact-avatar-pill">{activeChat.initials}</span>
            <div style={{ flex: 1 }}>
              <strong style={{ display: 'block' }}>{activeChat.name}</strong>
              <small>
                {activeChat.username} · {activeChat.role}
              </small>
            </div>
            <span className="ws-pill ws-pill--green">● Private</span>
          </div>

          <div className="ws-chat-history">
            <span className="ws-chat-history-label">SAMPLE CONVERSATION · WAREHOUSE OPERATIONAL LOG</span>
            {activeChat.messages.map((m) => (
              <div key={m.id} className={`ws-bubble ${m.from === 'me' ? 'me' : 'other'}`}>
                <p>{m.body}</p>
                <time>{m.time}</time>
              </div>
            ))}
            <div style={{ textAlign: 'center', fontSize: '11px', color: 'var(--ws-muted)', marginTop: 'auto', paddingTop: '20px' }}>
              End-to-end encryption is not implied by this UI prototype.
            </div>
          </div>

          <form className="ws-chat-input-bar" onSubmit={handleSend}>
            <input
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder="Type your private message…"
              aria-label="Message content"
            />
            <button type="submit" className="ws-btn-primary">
              Send &nbsp; ➤
            </button>
          </form>
        </main>
      </section>

      {newChatModalOpen && (
        <NewChatModal
          onClose={() => setNewChatModalOpen(false)}
          onStartChat={(name, username, role) => {
            const id = startNewChat(name, username, role)
            setActiveChatId(id)
            setNewChatModalOpen(false)
          }}
        />
      )}
    </>
  )
}
