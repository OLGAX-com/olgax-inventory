import type { DemoStorage } from '../types/domain.ts'
import type { Session } from '../../../services/auth.ts'

export type ChatContact = { id: string; username: string; name: string; role: string; initials: string }
export type ChatMessage = { id: string; sender: 'self' | 'contact'; text: string; at: string; origin: 'sample' | 'local-only' }
export type ChatConversation = { contactId: string; unread: number; messages: ChatMessage[] }
export type ChatSnapshot = { contacts: ChatContact[]; conversations: ChatConversation[]; storageWarning: string | null }
// Future adapters must obtain authorized contacts and participant-scoped conversations from the backend.
export interface PrivateChatService {
  load(): Promise<ChatSnapshot>
  searchContacts(username: string): Promise<ChatContact[]>
  open(contactId: string): Promise<ChatSnapshot>
  send(contactId: string, text: string): Promise<ChatSnapshot>
  markRead(contactId: string): Promise<ChatSnapshot>
  reset(): Promise<ChatSnapshot>
}
export type ChatServiceOptions = { session: Session; storage?: () => DemoStorage }
