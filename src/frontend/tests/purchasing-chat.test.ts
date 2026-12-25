import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createPrivateChatService,
  CHAT_STORAGE_PREFIX,
} from '../src/modules/purchasing/chat/service.ts'
import { chatContacts } from '../src/modules/purchasing/chat/fixtures.ts'
import { parsePurchasingRoute, routeHash } from '../src/modules/purchasing/utils/workspace.ts'
import type { ChatConversation } from '../src/modules/purchasing/chat/types.ts'
import type { DemoSession } from '../src/services/auth.ts'

const session: DemoSession = {
  mode: 'demo',
  user: { id: 'demo-PurchasingManager', username: 'demo.dinuki', roles: ['PurchasingManager'] },
}
function memory() {
  const values = new Map<string, string>([
    ['another-module', 'preserve'],
    ['aurevix.purchasing.demo.v1', 'preserve-drafts'],
  ])
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    removeItem: (key: string) => {
      values.delete(key)
    },
  }
}
test('P09 route coexists with unified Settings and P11 delivery tracking', () => {
  assert.deepEqual(parsePurchasingRoute(routeHash({ screen: 'P09' })), { screen: 'P09' })
  assert.equal(parsePurchasingRoute('#/purchasing/P10').screen, 'P10Settings')
  assert.deepEqual(parsePurchasingRoute('#/purchasing/P10Settings?section=security'), {
    screen: 'P10Settings',
    section: 'security',
  })
  assert.equal(parsePurchasingRoute('#/purchasing/P11').screen, 'P11')
  assert.equal(parsePurchasingRoute('#/purchasing/P12').screen, 'P01')
})
test('authorized username lookup, self exclusion and idempotent one-to-one creation', async () => {
  const storage = memory(),
    service = createPrivateChatService({ session, storage: () => storage })
  assert.equal((await service.load()).conversations.length, 4)
  assert.equal((await service.searchContacts(' @AMAYA '))[0].username, 'amaya.senadheera')
  assert.deepEqual(await service.searchContacts('not-an-authorized-user'), [])
  await assert.rejects(service.open('unknown'), /not available/)
  const first = await service.open('p09-tharushi'),
    second = await service.open('p09-tharushi')
  assert.equal(first.conversations.length, 5)
  assert.equal(second.conversations.length, 5)
  assert.deepEqual(second.conversations.at(-1)?.messages, [])
  const self = createPrivateChatService({
    session: { ...session, user: { ...session.user, username: chatContacts[0].username } },
    storage: () => memory(),
  })
  assert.deepEqual(await self.searchContacts(chatContacts[0].username), [])
})
test('send saves only local outgoing messages; unread state and content survive reload', async () => {
  const storage = memory(),
    service = createPrivateChatService({ session, storage: () => storage })
  assert.equal((await service.load()).conversations[0].unread, 2)
  await service.markRead('p09-amaya')
  const saved = await service.send('p09-amaya', '  Fictional browser-only message  ')
  const message = saved.conversations[0].messages.at(-1)!
  assert.equal(message.text, 'Fictional browser-only message')
  assert.equal(message.origin, 'local-only')
  assert.equal(message.sender, 'self')
  assert.equal(saved.conversations[0].unread, 0)
  const restored = await createPrivateChatService({ session, storage: () => storage }).load()
  assert.equal(restored.storageWarning, null)
  assert.deepEqual(restored.conversations, saved.conversations)
  saved.contacts.length = 0
  assert.equal((await service.load()).contacts.length, 5)
  await assert.rejects(service.send('p09-amaya', '   '), /1–2,000/)
  await assert.rejects(service.send('p09-amaya', 'a'.repeat(2001)), /1–2,000/)
  await assert.rejects(service.send('unknown', 'No'), /not available/)
  await assert.rejects(service.send('p09-tharushi', 'Not opened'), /Open this conversation/)
})
test('chat persistence is scoped to identity and reset preserves Purchasing and other modules', async () => {
  const storage = memory(),
    service = createPrivateChatService({ session, storage: () => storage })
  await service.send('p09-amaya', 'Only account one')
  const other = createPrivateChatService({
    session: { ...session, user: { ...session.user, id: 'other-buyer' } },
    storage: () => storage,
  })
  assert.equal((await other.load()).conversations[0].messages.length, 5)
  await other.send('p09-amaya', 'Only account two')
  await service.reset()
  assert.equal(
    (await createPrivateChatService({ session, storage: () => storage }).load()).conversations[0]
      .messages.length,
    5,
  )
  assert.equal((await other.load()).conversations[0].messages.length, 6)
  assert.equal(storage.getItem('another-module'), 'preserve')
  assert.equal(storage.getItem('aurevix.purchasing.demo.v1'), 'preserve-drafts')
})
test('corrupt/foreign/invented incoming storage is ignored and never silently overwritten', async () => {
  for (const change of [
    (saved: Record<string, unknown>) => {
      saved.version = 2
    },
    (saved: Record<string, unknown>) => {
      saved.owner = 'another-user'
    },
  ]) {
    const storage = memory(),
      service = createPrivateChatService({ session, storage: () => storage })
    await service.send('p09-amaya', 'Test')
    const key = [...storage.values.keys()].find((key) => key.startsWith(CHAT_STORAGE_PREFIX))!,
      saved = JSON.parse(storage.getItem(key)!)
    change(saved)
    const raw = JSON.stringify(saved)
    storage.setItem(key, raw)
    const restored = createPrivateChatService({ session, storage: () => storage })
    assert.ok((await restored.load()).storageWarning)
    await restored.send('p09-amaya', 'In memory')
    assert.equal(storage.getItem(key), raw)
    await restored.reset()
    assert.equal(storage.getItem(key), null)
  }
  const storage = memory(),
    service = createPrivateChatService({ session, storage: () => storage })
  await service.send('p09-amaya', 'Local message')
  const key = [...storage.values.keys()].find((key) => key.startsWith(CHAT_STORAGE_PREFIX))!,
    saved = JSON.parse(storage.getItem(key)!)
  saved.conversations[0].messages.at(-1).sender = 'contact'
  storage.setItem(key, JSON.stringify(saved))
  assert.ok(
    (await createPrivateChatService({ session, storage: () => storage }).load()).storageWarning,
  )
})
test('storage failures keep memory usable and disclose persistence/reset failures', async () => {
  const storage = memory()
  storage.setItem = () => {
    throw new Error('quota')
  }
  const service = createPrivateChatService({ session, storage: () => storage })
  assert.match((await service.send('p09-amaya', 'Retained')).storageWarning!, /could not save/)
  assert.equal((await service.load()).conversations[0].messages.at(-1)?.text, 'Retained')
  storage.removeItem = () => {
    throw new Error('denied')
  }
  assert.match((await service.reset()).storageWarning!, /could not be cleared/)
  const unavailable = createPrivateChatService({
    session,
    storage: () => {
      throw new Error('blocked')
    },
  })
  assert.ok((await unavailable.send('p09-amaya', 'Memory only')).storageWarning)
})
test('DEMO has zero network requests; every REAL operation rejects without fake success', async () => {
  const original = globalThis.fetch
  globalThis.fetch = () => {
    throw new Error('Unexpected network')
  }
  try {
    const demo = createPrivateChatService({ session, storage: () => memory() })
    await demo.load()
    await demo.searchContacts('amaya')
    await demo.open('p09-amaya')
    await demo.send('p09-amaya', 'Not delivered')
    const real = createPrivateChatService({
      session: { ...session, mode: 'real', accessToken: 'synthetic-test-only' },
    })
    await assert.rejects(real.load(), /backend is unavailable/)
    await assert.rejects(real.searchContacts('a'), /backend is unavailable/)
    await assert.rejects(real.open('a'), /authorized contact/)
    await assert.rejects(real.send('a', 'text'), /Open the conversation/)
    await assert.rejects(real.markRead('a'), /Open the conversation/)
    await assert.rejects(real.reset(), /available only for fictional demo/)
  } finally {
    globalThis.fetch = original
  }
})
test('conversation limits reject extra messages without making the saved data unrestorable', async () => {
  const storage = memory(),
    service = createPrivateChatService({ session, storage: () => storage })
  for (let i = 0; i < 195; i++) await service.send('p09-amaya', `Local ${i}`)
  await assert.rejects(service.send('p09-amaya', 'Over limit'), /200 messages/)
  const restored = await createPrivateChatService({ session, storage: () => storage }).load()
  assert.equal(restored.storageWarning, null)
  assert.equal(restored.conversations[0].messages.length, 200)
})
test('restoration rejects invalid contacts, duplicate records, unread counts and timestamps', async () => {
  const storage = memory(),
    service = createPrivateChatService({ session, storage: () => storage })
  await service.send('p09-amaya', 'Local')
  const key = [...storage.values.keys()].find((key) => key.startsWith(CHAT_STORAGE_PREFIX))!
  const raw = storage.getItem(key)!
  const mutations: ((value: { conversations: ChatConversation[] }) => void)[] = [
    (value) => {
      value.conversations[0].contactId = 'not-allowed'
    },
    (value) => {
      value.conversations.push(value.conversations[0])
    },
    (value) => {
      value.conversations[0].messages.push(value.conversations[0].messages[0])
    },
    (value) => {
      value.conversations[0].unread = -1
    },
    (value) => {
      value.conversations[0].unread = 999
    },
    (value) => {
      value.conversations[0].messages.at(-1)!.at = '2026-02-30T09:00:00Z'
    },
  ]
  for (const mutate of mutations) {
    const saved = JSON.parse(raw)
    mutate(saved)
    const broken = JSON.stringify(saved)
    storage.setItem(key, broken)
    assert.ok(
      (await createPrivateChatService({ session, storage: () => storage }).load()).storageWarning,
    )
    assert.equal(storage.getItem(key), broken)
  }
})
