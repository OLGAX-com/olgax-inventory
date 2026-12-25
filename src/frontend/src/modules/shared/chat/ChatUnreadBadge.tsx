import { useContext } from 'react'
import { ChatUnreadContext } from './chatSessionContext'

export function ChatUnreadBadge() {
  const unread = useContext(ChatUnreadContext)
  return unread > 0 ? (
    <span className="sp-chat-nav-unread" aria-label={`${unread} unread messages`}>
      {unread}
    </span>
  ) : null
}
