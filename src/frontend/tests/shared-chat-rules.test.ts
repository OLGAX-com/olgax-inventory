import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ChatSnapshot } from '../src/modules/purchasing/chat/types.ts'
import { conversationViews } from '../src/modules/shared/chat/conversationViews.ts'
import type { SharedChatContact } from '../src/modules/shared/chat/types.ts'
import { filterContacts, joinContacts } from '../src/modules/shared/chat/useContactSearch.ts'

const contact = (id: string, role: string): SharedChatContact => ({
  id,
  name: `Person ${id}`,
  username: `user.${id}`,
  role,
  initials: 'P',
})
const admin = contact('1', 'Admin')
const supplier = contact('2', 'Supplier, BranchStaff')

test('contact search checks name, username and role and can be limited to one role', () => {
  const contacts = [admin, supplier]
  assert.deepEqual(filterContacts(contacts, { query: ' PERSON ', role: '' }), contacts)
  assert.deepEqual(filterContacts(contacts, { query: 'user.2', role: '' }), [supplier])
  assert.deepEqual(filterContacts(contacts, { query: '', role: 'BranchStaff' }), [supplier])
  assert.deepEqual(filterContacts(contacts, { query: 'user.2', role: 'Admin' }), [])
})

test('the next result page never shows the same contact twice', () => {
  assert.deepEqual(joinContacts([admin, supplier], [supplier, contact('3', 'Admin')]), [
    admin,
    supplier,
    contact('3', 'Admin'),
  ])
})

test('messages are shown as mine or theirs in Sri Lanka time and unknown contacts are hidden', () => {
  const message = { text: 'Hello', at: '2026-07-01T20:00:00Z', origin: 'real' as const }
  const snapshot: ChatSnapshot = {
    contacts: [admin],
    conversations: [
      {
        contactId: '1',
        unread: 1,
        messages: [
          { id: 'a', sender: 'self', ...message },
          { id: 'b', sender: 'contact', ...message },
        ],
      },
      { contactId: 'removed', unread: 0, messages: [] },
    ],
    storageWarning: null,
  }
  const [view, ...others] = conversationViews(snapshot)
  assert.equal(others.length, 0)
  assert.equal(view.username, '@user.1')
  assert.deepEqual(
    view.messages.map((item) => item.from),
    ['me', 'them'],
  )
  // 20:00 UTC is already the next day in Colombo.
  assert.match(view.messages[0].time, /Jul 2, 2026.*1:30/)
})
