import type { PrivateChatService, ChatContact, ChatSnapshot } from '../../purchasing/chat/types.ts'
export type { ChatConversation, ChatMessage, ChatSnapshot } from '../../purchasing/chat/types.ts'
export type AdminChatContact = ChatContact & { location?: string }
export type AdminChatView = { search: string; selectedId: string; drafts: Record<string, string> }
// Reuses P09's message/snapshot/method contracts; A11 adds retry idempotency.
export interface AdminPrivateChatService extends PrivateChatService {
  readonly mode: 'demo' | 'real'
  send(contactId: string, text: string, requestId?: string): Promise<ChatSnapshot>
}
