import type { AdminChatContact, ChatSnapshot } from './types.ts'
export const normalizeChatUsername = (value: string) => value.trim().replace(/^@/, '').toLowerCase()
export function chatUsernameError(value: string, self?: string) {
  const normalized = normalizeChatUsername(value)
  if (!normalized || normalized.length > 120 || !/^[a-z0-9][a-z0-9._-]*$/.test(normalized))
    return 'Enter a registered username using letters, numbers, dots, underscores or hyphens.'
  if (self && normalized === normalizeChatUsername(self))
    return 'You cannot start a private conversation with yourself.'
  return null
}
export const chatTime = (at: string) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Colombo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(at))
export const chatDate = (at: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(at))
export function adminChatDirectory(data: ChatSnapshot, search: string) {
  const query = normalizeChatUsername(search)
  return data.conversations
    .filter((conversation) => {
      const contact = data.contacts.find((person) => person.id === conversation.contactId)
      return (
        contact && (!query || `${contact.username} ${contact.name}`.toLowerCase().includes(query))
      )
    })
    .sort(
      (a, b) =>
        Date.parse(b.messages.at(-1)?.at ?? '1970-01-01') -
        Date.parse(a.messages.at(-1)?.at ?? '1970-01-01'),
    )
}
export const contactLocation = (contact: AdminChatContact) =>
  contact.location ? `${contact.role} · ${contact.location}` : contact.role
