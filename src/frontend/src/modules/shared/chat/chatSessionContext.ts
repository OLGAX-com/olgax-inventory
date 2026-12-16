import { createContext } from 'react'
import type { ChatSnapshot, PrivateChatService } from '../../purchasing/chat/types'

export type ActivePoll = (signal: AbortSignal) => Promise<void>

export const ChatSessionContext = createContext<{
  service: PrivateChatService
  expired: boolean
  publish: (snapshot: ChatSnapshot) => void
  register: (poll: ActivePoll) => () => void
} | null>(null)

export const ChatUnreadContext = createContext(0)
