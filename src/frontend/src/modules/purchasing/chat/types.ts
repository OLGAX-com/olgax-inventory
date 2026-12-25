import type { DemoStorage } from '../types/domain.ts'
import type { Session } from '../../../services/auth.ts'
import type { SharedChatContactPage, SharedChatRole } from '../../shared/chat/types.ts'

export type ChatContact = {
  id: string
  username: string
  name: string
  role: string
  initials: string
  setupPending?: boolean
  active?: boolean
}
export type ChatMessage = {
  id: string
  sender: 'self' | 'contact'
  text: string
  at: string
  origin: 'sample' | 'local-only' | 'real'
  sequence?: number
  clientMessageId?: string
}
export type ChatConversation = {
  contactId: string
  conversationId?: string
  unread: number
  messages: ChatMessage[]
  lastSequence?: number
  preview?: string | null
  hasOlderMessages?: boolean
}
export type ChatSnapshot = {
  contacts: ChatContact[]
  conversations: ChatConversation[]
  storageWarning: string | null
  selectedContactId?: string
}
export type PurchasingChatContactPage = Omit<SharedChatContactPage, 'items'> & {
  items: ChatContact[]
}
// Future adapters must obtain authorized contacts and participant-scoped conversations from the backend.
export interface PrivateChatService {
  load(signal?: AbortSignal): Promise<ChatSnapshot>
  searchContacts(
    username: string,
    role?: SharedChatRole,
    signal?: AbortSignal,
  ): Promise<ChatContact[]>
  searchContactPage?(
    username: string,
    page: number,
    role?: SharedChatRole,
    signal?: AbortSignal,
  ): Promise<PurchasingChatContactPage>
  open(contactId: string, signal?: AbortSignal): Promise<ChatSnapshot>
  send(contactId: string, text: string): Promise<ChatSnapshot>
  markRead(contactId: string): Promise<ChatSnapshot>
  reset(): Promise<ChatSnapshot>
  refresh?(contactId: string, signal?: AbortSignal): Promise<ChatSnapshot>
  loadOlder?(contactId: string): Promise<ChatSnapshot>
  clear?(contactId: string): Promise<ChatSnapshot>
}
export type ChatServiceOptions = {
  session: Session
  storage?: () => DemoStorage
  onSessionExpired?: () => void
  fetcher?: typeof fetch
}
