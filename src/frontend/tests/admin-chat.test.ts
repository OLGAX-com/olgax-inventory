import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createAdminPrivateChatService,
  MAX_CHAT_MESSAGE_LENGTH,
} from '../src/modules/admin/chat/service.ts'
import { adminChatContacts, adminChatConversations } from '../src/modules/admin/chat/data.ts'
import {
  adminChatDirectory,
  chatDate,
  chatTime,
  chatUsernameError,
  contactLocation,
  normalizeChatUsername,
} from '../src/modules/admin/chat/utils.ts'
import { adminPageHash, parseAdminPage } from '../src/modules/admin/utils/access.ts'
import { demoUsers } from '../src/services/mock/data/demoUsers.ts'
import type { DemoSession, Session } from '../src/services/auth.ts'

const identity = (): DemoSession => ({
  mode: 'demo',
  user: { id: 'demo-Admin', username: 'himath.kaveesha', roles: ['Admin'] },
})
const first = 'demo-BranchStaff',
  newRecipient = 'demo-PurchasingManager'
const actions = (session: Session) => {
  const service = createAdminPrivateChatService(session)
  return [
    () => service.load(),
    () => service.searchContacts('nimal'),
    () => service.open(first),
    () => service.send(first, 'Denied'),
    () => service.markRead(first),
    () => service.reset(),
  ]
}

test('A11 exact route coexists with all implemented Admin routes and rejects unknown suffixes', () => {
  for (const page of [
    'chat',
    'audit-logs',
    'dashboard',
    'settings',
    'branches',
    'products',
    'references',
    'reports',
    'users',
    'roles',
  ] as const)
    assert.equal(parseAdminPage(adminPageHash(page)), page)
  for (const hash of [
    '#/admin/chat/other',
    '#/admin/chat?recipient=other',
    '#/admin/Chat',
    '#/admin/audit-logs/other',
    '#/admin/audit-logs?actor=other',
    '#/admin/audit',
    '#/purchasing/P09',
  ])
    assert.equal(parseAdminPage(hash), 'dashboard')
})
test('A11 recipient directory uses existing registered identities only and carries no credentials', async () => {
  const snapshot = await createAdminPrivateChatService(identity()).load()
  assert.equal(snapshot.contacts.length, 6)
  assert.equal(snapshot.conversations.length, 4)
  assert.equal(new Set(snapshot.contacts.map((person) => person.id)).size, 6)
  for (const contact of snapshot.contacts) {
    const registered = demoUsers.find((account) => account.username === contact.username)!
    assert.ok(registered)
    assert.notEqual(registered.role, 'Admin')
    assert.equal(contact.id, `demo-${registered.role}`)
    assert.equal('password' in contact, false)
    assert.equal('publicPassword' in contact, false)
  }
  assert.equal(snapshot.storageWarning, null)
  assert.equal(snapshot.conversations[0].unread, 2)
  assert.ok(
    snapshot.conversations.every((conversation) =>
      conversation.messages.every((message) => message.origin === 'sample'),
    ),
  )
  assert.ok(
    !snapshot.contacts.some((person) =>
      ['dilini.fernando', 'amaya.perera'].includes(person.username),
    ),
  )
})
test('A11 username normalization, validation, self prevention and registered-only lookup', async () => {
  assert.equal(normalizeChatUsername(' @NIMAL.KARIYAWASAM '), 'nimal.kariyawasam')
  for (const query of ['', '  ', '@', '@@nimal', 'has spaces', '<script>', 'x'.repeat(121)])
    assert.ok(chatUsernameError(query))
  assert.match(chatUsernameError('@HIMATH.KAVEESHA', 'himath.kaveesha')!, /yourself/)
  assert.equal(chatUsernameError('@nimal.kariyawasam'), null)
  const service = createAdminPrivateChatService(identity())
  assert.equal((await service.searchContacts(' @NIMAL '))[0].id, first)
  assert.ok((await service.searchContacts('a')).length > 1)
  assert.deepEqual(await service.searchContacts('not.registered'), [])
  assert.deepEqual(await service.searchContacts('dilini.fernando'), [])
  assert.deepEqual(await service.searchContacts('amaya.perera'), [])
  await assert.rejects(service.searchContacts('himath.kaveesha'), /yourself/)
  await assert.rejects(service.searchContacts(' '), /registered username/)
  await assert.rejects(service.searchContacts('not valid'), /registered username/)
})
test('A11 open is idempotent, acknowledges unread samples and never fabricates incoming messages', async () => {
  const service = createAdminPrivateChatService(identity()),
    baseline = await service.load()
  const selected = await service.open(first)
  assert.equal(selected.conversations.length, 4)
  assert.equal(selected.conversations[0].unread, 0)
  assert.deepEqual(selected.conversations[0].messages, baseline.conversations[0].messages)
  for (let i = 0; i < 3; i++) await service.open(newRecipient)
  const next = await service.load()
  assert.equal(next.conversations.length, 5)
  assert.deepEqual(next.conversations.at(-1), { contactId: newRecipient, unread: 0, messages: [] })
  assert.equal((await service.markRead(newRecipient)).conversations.at(-1)?.unread, 0)
})
test('A11 unregistered, self and unopened recipients are rejected for every relevant operation', async () => {
  const service = createAdminPrivateChatService(identity())
  for (const recipient of ['demo-Admin', 'other-admin', 'pending-user', 'p09-amaya']) {
    await assert.rejects(service.open(recipient), /yourself|permitted registered/)
    await assert.rejects(service.markRead(recipient), /yourself|permitted registered/)
    await assert.rejects(service.send(recipient, 'Denied'), /yourself|permitted registered/)
  }
  await assert.rejects(service.send(newRecipient, 'Not open'), /Open this conversation/)
  await assert.rejects(service.markRead(newRecipient), /Open this conversation/)
  assert.equal((await service.load()).conversations.length, 4)
})
test('A11 send validates P09-compatible length, trims whitespace and records local-only timestamps', async () => {
  assert.equal(MAX_CHAT_MESSAGE_LENGTH, 2000)
  const service = createAdminPrivateChatService(identity())
  for (const text of ['', ' \n\t ', 'x'.repeat(2001)])
    await assert.rejects(service.send(first, text), /1–2,000/)
  const before = Date.now(),
    saved = await service.send(first, '  Fictional A11 local message  '),
    message = saved.conversations[0].messages.at(-1)!
  assert.equal(message.text, 'Fictional A11 local message')
  assert.equal(message.sender, 'self')
  assert.equal(message.origin, 'local-only')
  assert.ok(Date.parse(message.at) >= before && Date.parse(message.at) <= Date.now())
  assert.equal(saved.conversations[0].unread, 0)
  assert.equal(
    (await service.send(first, 'x'.repeat(2000))).conversations[0].messages.at(-1)?.text.length,
    2000,
  )
})
test('A11 repeated request IDs suppress accidental sends and reject reusing IDs for different payloads', async () => {
  const service = createAdminPrivateChatService(identity())
  await Promise.all([
    service.send(first, 'Once', 'request-1'),
    service.send(first, 'Once', 'request-1'),
  ])
  assert.equal(
    (await service.load()).conversations[0].messages.filter((message) => message.text === 'Once')
      .length,
    1,
  )
  await assert.rejects(service.send(first, 'Different', 'request-1'), /already used/)
  await assert.rejects(service.send('demo-Supplier', 'Once', 'request-1'), /already used/)
  for (const token of ['x'.repeat(101), 'invalid token', '<script>'])
    await assert.rejects(service.send(first, 'Denied', token), /Invalid local/)
  await service.send(first, 'Once', 'request-2')
  assert.equal(
    (await service.load()).conversations[0].messages.filter((message) => message.text === 'Once')
      .length,
    2,
  )
})
test('A11 local demo history has a finite cap without silently deleting messages', async () => {
  const service = createAdminPrivateChatService(identity())
  await service.open(newRecipient)
  for (let index = 0; index < 200; index++)
    await service.send(newRecipient, `Local ${index}`, `id-${index}`)
  await assert.rejects(service.send(newRecipient, 'Overflow'), /200 messages/)
  assert.equal(
    (await service.load()).conversations.find((item) => item.contactId === newRecipient)?.messages
      .length,
    200,
  )
  await service.send(newRecipient, 'Local 199', 'id-199') // Retry remains idempotent even at the cap.
})
test('A11 conversation search matches username/name, derives latest ordering and does not mutate input', async () => {
  const service = createAdminPrivateChatService(identity()),
    original = await service.load()
  assert.equal(adminChatDirectory(original, ' @NIMAL ')[0].contactId, first)
  assert.equal(adminChatDirectory(original, 'warehouse')[0].contactId, 'demo-WarehouseManager')
  assert.deepEqual(adminChatDirectory(original, 'nobody'), [])
  await service.send('demo-Supplier', 'Latest local preview')
  const changed = await service.load()
  assert.equal(adminChatDirectory(changed, '')[0].contactId, 'demo-Supplier')
  assert.equal(changed.conversations[0].contactId, first)
  assert.deepEqual(original.conversations, adminChatConversations)
  assert.equal(chatTime('2026-10-21T09:18:00+05:30'), '09:18 AM')
  assert.equal(chatDate('2026-10-21T09:18:00+05:30'), '21 Oct 2026')
  assert.equal(
    contactLocation({ id: 'x', name: 'X', username: 'x', initials: 'X', role: 'Staff' }),
    'Staff',
  )
})
test('A11 snapshots, contact searches and fixtures are cloned to prevent caller state leakage', async () => {
  const service = createAdminPrivateChatService(identity()),
    snapshot = await service.load()
  snapshot.contacts[0].name = 'Leaked'
  snapshot.conversations[0].messages[0].text = 'Leaked'
  snapshot.conversations[0].unread = 99
  const contacts = await service.searchContacts('nimal')
  contacts[0].name = 'Leaked again'
  assert.deepEqual((await service.load()).contacts, adminChatContacts)
  assert.deepEqual((await service.load()).conversations, adminChatConversations)
})
test('A11 session memory survives service calls but fresh login/reload/reset discards private local edits', async () => {
  const service = createAdminPrivateChatService(identity())
  await service.open(newRecipient)
  await service.send(newRecipient, 'Only this signed-in instance')
  assert.equal((await service.load()).conversations.length, 5)
  assert.deepEqual(
    (await createAdminPrivateChatService(identity()).load()).conversations,
    adminChatConversations,
  )
  assert.deepEqual((await service.reset()).conversations, adminChatConversations)
})
test('A11 never reads or writes browser storage or sends network requests, including Purchasing state', async () => {
  const properties = ['localStorage', 'sessionStorage', 'fetch'] as const,
    saved = properties.map((key) => Object.getOwnPropertyDescriptor(globalThis, key))
  try {
    for (const key of properties)
      Object.defineProperty(globalThis, key, {
        configurable: true,
        get() {
          throw new Error(`Forbidden ${key}`)
        },
      })
    const service = createAdminPrivateChatService(identity())
    await service.load()
    await service.searchContacts('nimal')
    await service.open(first)
    await service.send(first, 'No storage')
    await service.markRead(first)
    await service.reset()
  } finally {
    properties.forEach((key, index) => {
      if (saved[index]) Object.defineProperty(globalThis, key, saved[index]!)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
})
test('A11 denies every non-Admin role and unregistered/foreign Admin identity before returning data', async () => {
  for (const account of demoUsers.filter((user) => user.role !== 'Admin'))
    for (const action of actions({
      mode: 'demo',
      user: { id: `demo-${account.role}`, username: account.username, roles: [account.role] },
    }))
      await assert.rejects(action(), /Admin access/)
  for (const user of [
    { id: 'foreign-admin', username: 'himath.kaveesha', roles: ['Admin'] },
    { id: 'demo-Admin', username: 'unknown.admin', roles: ['Admin'] },
  ])
    for (const action of actions({ mode: 'demo', user }))
      await assert.rejects(action(), /registered authenticated/)
})
test('A11 Real mode rejects all operations without demo fallback or a simulated delivery', async () => {
  for (const action of actions({
    mode: 'real',
    accessToken: 'test-only-placeholder',
    user: identity().user,
  }))
    await assert.rejects(action(), /backend is unavailable in REAL mode/)
})
test('A11 captures the authenticated identity and cannot be elevated by mutating the caller session', async () => {
  const session = identity(),
    service = createAdminPrivateChatService(session)
  session.user.id = 'other-account'
  session.user.username = 'other'
  session.user.roles.length = 0
  assert.equal((await service.load()).conversations.length, 4)
  const denied = identity()
  denied.user.roles = ['Supplier']
  const deniedService = createAdminPrivateChatService(denied)
  denied.user.roles = ['Admin']
  await assert.rejects(deniedService.load(), /Admin access/)
})
