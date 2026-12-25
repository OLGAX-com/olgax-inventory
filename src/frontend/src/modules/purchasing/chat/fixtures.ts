import type { ChatContact, ChatConversation, ChatMessage } from './types.ts'

// Explicit fictional contact allowlist for this Purchasing demo only, not a production permission matrix.
export const chatContacts: ChatContact[] = [
  {
    id: 'p09-amaya',
    username: 'amaya.senadheera',
    name: 'Amaya Senadheera',
    role: 'Supplier',
    initials: 'AS',
  },
  {
    id: 'p09-sahiru',
    username: 'sahiru.sheyan',
    name: 'Sahiru Sheyan',
    role: 'Warehouse Manager',
    initials: 'SS',
  },
  {
    id: 'p09-himath',
    username: 'himath.kaveesha',
    name: 'Himath Kaveesha',
    role: 'Branch Manager',
    initials: 'HK',
  },
  {
    id: 'p09-kapila',
    username: 'kapila.gamage',
    name: 'Kapila Gamage',
    role: 'Warehouse Staff',
    initials: 'KG',
  },
  {
    id: 'p09-tharushi',
    username: 'tharushi.perera',
    name: 'Tharushi Perera',
    role: 'Supplier',
    initials: 'TP',
  },
]
const message = (
  id: string,
  sender: ChatMessage['sender'],
  text: string,
  at: string,
): ChatMessage => ({ id, sender, text, at, origin: 'sample' })
export const chatConversations: ChatConversation[] = [
  {
    contactId: 'p09-amaya',
    unread: 2,
    messages: [
      message(
        'sample-a1',
        'contact',
        'Hi Sakith, all 240 units for PO-2401 are available.',
        '2026-10-22T09:18:00+05:30',
      ),
      message(
        'sample-a2',
        'self',
        'Thanks Amaya. When can you dispatch them?',
        '2026-10-22T09:22:00+05:30',
      ),
      message(
        'sample-a3',
        'contact',
        'Dispatch is planned for 23 October.',
        '2026-10-22T09:27:00+05:30',
      ),
      message(
        'sample-a4',
        'self',
        'Great. Please share the tracking reference.',
        '2026-10-22T09:34:00+05:30',
      ),
      message(
        'sample-a5',
        'contact',
        'I will send the tracking reference shortly.',
        '2026-10-22T09:42:00+05:30',
      ),
    ],
  },
  {
    contactId: 'p09-sahiru',
    unread: 0,
    messages: [
      message(
        'sample-s1',
        'contact',
        'Receiving slot confirmed for 24 Oct.',
        '2026-10-21T15:00:00+05:30',
      ),
    ],
  },
  {
    contactId: 'p09-himath',
    unread: 0,
    messages: [
      message(
        'sample-h1',
        'contact',
        'Branch request needs purchasing review.',
        '2026-10-19T10:00:00+05:30',
      ),
    ],
  },
  {
    contactId: 'p09-kapila',
    unread: 0,
    messages: [
      message('sample-k1', 'contact', 'Inbound goods ready to scan.', '2026-10-18T08:30:00+05:30'),
    ],
  },
]
// Figma sample quantities are chat text, not approved PO/stock data or state changes.
