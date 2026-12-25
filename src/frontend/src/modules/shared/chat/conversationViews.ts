import type { ChatContact, ChatSnapshot } from '../../purchasing/chat/types.ts'
import type { SharedChatContact, SharedChatConversation } from './types.ts'

const messageTime = new Intl.DateTimeFormat('en-LK', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Colombo',
})

export function contactView(contact: ChatContact): SharedChatContact {
  return { ...contact, username: `@${contact.username}` }
}

/** Turns the stored chat into the rows of the screen. A chat without a known contact is hidden. */
export function conversationViews(snapshot: ChatSnapshot): SharedChatConversation[] {
  return snapshot.conversations.flatMap((conversation) => {
    const contact = snapshot.contacts.find((item) => item.id === conversation.contactId)
    if (!contact) return []
    const { unread, preview, hasOlderMessages, messages } = conversation
    return {
      ...contactView(contact),
      unread,
      preview,
      hasOlderMessages,
      messages: messages.map(({ id, sender, text, at }) => ({
        id,
        from: sender === 'self' ? 'me' : 'them',
        text,
        time: messageTime.format(new Date(at)),
      })),
    }
  })
}
