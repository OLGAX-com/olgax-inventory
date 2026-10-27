import { demoUsers } from '../../../services/mock/data/demoUsers.ts'
import type { AdminChatContact, ChatConversation, ChatMessage } from './types.ts'

// Explicit demo-only allowlist, not a production permission matrix or invented accounts.
const labels: Record<string, { name: string; initials: string; location: string }> = {
  'nimal.kariyawasam': { name: 'Nimal Kariyawasam', initials: 'NK', location: 'Moratuwa (demo)' },
  'sandeepa.dilmina': { name: 'Sandeepa Dilmina', initials: 'SD', location: 'Branch Manager demo' },
  'demo.pasindu': { name: 'Demo Warehouse Manager', initials: 'WM', location: 'Warehouse demo' },
  'amaya.nawarathne': { name: 'Demo Supplier', initials: 'DS', location: 'Supplier demo' },
  'demo.dinuki': { name: 'Demo Purchasing Manager', initials: 'PM', location: 'Purchasing demo' },
  'demo.senuri': { name: 'Demo Warehouse Staff', initials: 'WS', location: 'Warehouse demo' },
}
export const adminChatContacts: AdminChatContact[] = Object.keys(labels).flatMap(username => {
  const account = demoUsers.find(user => user.username === username)
  return account ? [{ id: `demo-${account.role}`, username: account.username, role: account.label, ...labels[username] }] : []
})
const sample = (id: string, sender: ChatMessage['sender'], text: string, clock: string): ChatMessage => ({ id, sender, text, at: `2026-10-21T${clock}:00+05:30`, origin: 'sample' })
export const adminChatConversations: ChatConversation[] = [
  { contactId: 'demo-BranchStaff', unread: 2, messages: [
    sample('a11-n1', 'contact', 'Good morning! Fresh Milk stock is down to 24 units.', '09:18'),
    sample('a11-n2', 'self', 'Thanks Nimal. I will review the low-stock request.', '09:22'),
    sample('a11-n3', 'contact', 'I isolated 2 damaged Cleaning Liquid bottles on Shelf B2 and sent an exception report.', '09:27'),
    sample('a11-n4', 'self', 'Keep those damaged units isolated until removal is approved.', '09:34'),
    sample('a11-n5', 'contact', 'Understood. The latest product scan is complete.', '09:42'),
  ] },
  { contactId: 'demo-BranchManager', unread: 0, messages: [{ ...sample('a11-b1', 'contact', 'Branch status summary received.', '11:00'), at: '2026-10-20T11:00:00+05:30' }] },
  { contactId: 'demo-WarehouseManager', unread: 0, messages: [{ ...sample('a11-w1', 'contact', 'Thanks for the update.', '14:10'), at: '2026-10-19T14:10:00+05:30' }] },
  { contactId: 'demo-Supplier', unread: 0, messages: [{ ...sample('a11-s1', 'contact', 'Quotation details received.', '16:20'), at: '2026-10-18T16:20:00+05:30' }] },
]
