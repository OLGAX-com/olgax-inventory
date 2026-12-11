export type SharedChatMessage = {
  id: string | number
  from: 'me' | 'them' | 'other'
  text: string
  time: string
}

export type SharedChatContact = {
  id: string
  name: string
  username: string
  role: string
  initials: string
}

export type SharedChatConversation = SharedChatContact & {
  messages: SharedChatMessage[]
  unread?: number
}

export type SharedChatService = {
  sendMessage: (contactId: string, text: string) => Promise<boolean>
  selectConversation?: (contactId: string) => Promise<void>
  addContact?: (contact: SharedChatContact) => void | Promise<void>
}