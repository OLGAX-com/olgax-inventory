import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { RealSession } from '../../../services/auth'
import { createRealPrivateChatService } from '../../purchasing/chat/realService'
import { pageVisibility, startChatPolling } from '../../purchasing/chat/polling'
import type { ChatSnapshot } from '../../purchasing/chat/types'
import { ChatSessionContext, ChatUnreadContext, type ActivePoll } from './chatSessionContext'

/** Keeps the unread count of a signed-in user up to date on every page of the portal. */
export function ChatSession({ session, children }: { session: RealSession; children: ReactNode }) {
  return (
    <ChatSessionState key={session.user.id} session={session}>
      {children}
    </ChatSessionState>
  )
}

function ChatSessionState({ session, children }: { session: RealSession; children: ReactNode }) {
  const [expiredSession, setExpiredSession] = useState<RealSession | null>(null)
  const expired = expiredSession === session
  const [unread, setUnread] = useState(0)
  const active = useRef<ActivePoll | null>(null)
  const service = useMemo(
    () =>
      createRealPrivateChatService({
        session,
        onSessionExpired: () => {
          setExpiredSession(session)
          setUnread(0)
        },
      }),
    [session],
  )
  const publish = useCallback((snapshot: ChatSnapshot) => {
    setUnread(
      snapshot.conversations.reduce((count, conversation) => count + conversation.unread, 0),
    )
  }, [])
  const register = useCallback((poll: ActivePoll) => {
    active.current = poll
    return () => {
      if (active.current === poll) active.current = null
    }
  }, [])
  useEffect(() => {
    if (expired) return
    return startChatPolling(
      async (signal) => {
        if (active.current) return active.current(signal)
        const snapshot = await service.refresh!('', signal)
        if (!signal.aborted && !active.current) publish(snapshot)
      },
      {
        ...pageVisibility,
        // The menu keeps the last known count while the next request waits longer.
        onError: () => undefined,
      },
    )
  }, [service, expired, publish])
  const scope = useMemo(
    () => ({ service, expired, publish, register }),
    [service, expired, publish, register],
  )
  return (
    <ChatSessionContext.Provider value={scope}>
      <ChatUnreadContext.Provider value={unread}>{children}</ChatUnreadContext.Provider>
    </ChatSessionContext.Provider>
  )
}
