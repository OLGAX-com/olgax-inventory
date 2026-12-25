import assert from 'node:assert/strict'
import test from 'node:test'
import type { RealSession } from '../src/services/auth.ts'
import { createPrivateChatService } from '../src/modules/purchasing/chat/service.ts'
import { ChatApiError } from '../src/modules/purchasing/chat/realService.ts'
import { startChatPolling } from '../src/modules/purchasing/chat/polling.ts'

const session: RealSession = {
  mode: 'real',
  accessToken: 'test-only-token',
  user: { id: 'purchaser-a', username: 'purchaser.a', roles: ['PurchasingManager'] },
}
const conversation = {
  id: '10000000-0000-0000-0000-000000000001',
  contactId: 'purchaser-b',
  username: 'purchaser.b',
  displayName: 'Purchaser B',
  role: 'PurchasingManager',
  unreadCount: 0,
  lastMessageSequence: 0,
  lastMessagePreview: null,
  lastMessageAtUtc: null,
}
const messagePage = (messages: unknown[] = [], hasMore = false) =>
  Response.json({ messages, hasMore, nextBeforeSequence: null })

test('REAL chat uses bearer API, server-authorized username search, and no browser storage', async () => {
  const calls: { url: string; init?: RequestInit }[] = []
  const service = createPrivateChatService({
    session,
    storage: () => {
      throw new Error('REAL mode must not access browser storage')
    },
    fetcher: async (input, init) => {
      calls.push({ url: String(input), init })
      if (String(input).startsWith('/api/chat/conversations')) return Response.json([])
      return Response.json({
        items: [
          {
            id: 'purchaser-b',
            username: 'purchaser.b',
            displayName: 'Purchaser B',
            role: 'WarehouseStaff',
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 1,
        hasMore: false,
      })
    },
  })
  const loaded = await service.load()
  assert.deepEqual(loaded.conversations, [])
  const contacts = await service.searchContactPage!('purchaser.b', 1, 'WarehouseStaff')
  assert.equal(contacts.items[0].id, 'purchaser-b')
  assert.equal(contacts.items[0].role, 'WarehouseStaff')
  assert.equal(calls[0].url, '/api/chat/conversations')
  assert.match(
    calls[1].url,
    /\/api\/chat\/contacts\?username=purchaser\.b&page=1&pageSize=20&role=WarehouseStaff/,
  )
  assert.equal(new Headers(calls[0].init?.headers).get('Authorization'), 'Bearer test-only-token')
})

test('REAL send retries reuse an idempotency key after persistence but failed refresh', async () => {
  let failFirstRefresh = false
  let saved = false
  const sentIds: string[] = []
  const calls: string[] = []
  const readCursors: number[] = []
  const service = createPrivateChatService({
    session,
    fetcher: async (input, init) => {
      const url = String(input)
      calls.push(url)
      if (url === '/api/chat/conversations' && init?.method === 'POST')
        return Response.json(conversation, { status: 201 })
      if (url === '/api/chat/conversations') return Response.json([conversation])
      if (url.includes('/contacts?'))
        return Response.json({
          items: [
            {
              id: conversation.contactId,
              username: conversation.username,
              displayName: conversation.displayName,
              role: 'Supplier',
            },
          ],
          page: 1,
          pageSize: 20,
          totalCount: 1,
          hasMore: false,
        })
      if (url.endsWith('/messages') && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body)) as { clientMessageId: string }
        sentIds.push(payload.clientMessageId)
        saved = true
        return Response.json(
          {
            id: 'message-1',
            sequence: 1,
            senderUserId: session.user.id,
            isMine: true,
            body: 'Saved message',
            createdAtUtc: '2026-12-15T10:00:00Z',
            clientMessageId: payload.clientMessageId,
          },
          { status: sentIds.length === 1 ? 201 : 200 },
        )
      }
      if (url.includes('/messages?')) {
        if (failFirstRefresh) {
          failFirstRefresh = false
          return Response.json({ message: 'Temporary read failure' }, { status: 503 })
        }
        return saved
          ? messagePage([
              {
                id: 'message-1',
                sequence: 1,
                isMine: true,
                body: 'Saved message',
                createdAtUtc: '2026-12-15T10:00:00Z',
                clientMessageId: sentIds.at(-1),
              },
            ])
          : messagePage()
      }
      if (url.endsWith('/read')) {
        readCursors.push(JSON.parse(String(init?.body)).throughSequence as number)
        return new Response(null, { status: 204 })
      }
      return new Response(null, { status: 204 })
    },
  })
  const contact = await service.searchContacts('purchaser.b')
  await service.open(contact[0].id)
  failFirstRefresh = true
  await assert.rejects(service.send(contact[0].id, 'Saved message'), ChatApiError)
  const result = await service.send(contact[0].id, 'Saved message')
  assert.equal(sentIds.length, 2)
  assert.equal(sentIds[0], sentIds[1])
  assert.equal(result.conversations[0].messages.length, 1)
  assert.equal(readCursors.at(-1), 1)
  assert.ok(calls.some((url) => url.includes('afterSequence=0')))
})

test('an empty API 404 identifies the missing chat endpoint while a 403 explains authorization', async () => {
  for (const [status, message] of [
    [404, /GET \/api\/chat\/conversations/],
    [403, /not authorized/],
  ] as const) {
    const service = createPrivateChatService({
      session,
      fetcher: async () => new Response(null, { status }),
    })
    await assert.rejects(
      service.load(),
      (error: unknown) =>
        error instanceof ChatApiError && error.status === status && message.test(error.message),
    )
  }
})

test('401 notifies the existing reauthentication flow and never falls back to demo', async () => {
  let expired = 0
  const service = createPrivateChatService({
    session,
    onSessionExpired: () => {
      expired++
    },
    fetcher: async () => new Response(null, { status: 401 }),
  })
  await assert.rejects(
    service.load(),
    (error: unknown) => error instanceof ChatApiError && error.status === 401,
  )
  assert.equal(expired, 1)
})

test('navigation refresh reads summaries only and quiet open chats skip message polling', async () => {
  const requests: string[] = []
  const service = createPrivateChatService({
    session,
    fetcher: async (input) => {
      const url = String(input)
      requests.push(url)
      if (url.endsWith('/read')) return new Response(null, { status: 204 })
      if (url.includes('/messages?')) return messagePage()
      return Response.json([{ ...conversation, unreadCount: 0, lastMessageSequence: 0 }])
    },
  })
  await service.load()
  requests.length = 0
  await service.refresh!('')
  await service.refresh!(conversation.contactId)
  assert.deepEqual(requests, ['/api/chat/conversations', '/api/chat/conversations'])
})

test('chat polling pauses while hidden, runs once when visible, and stops cleanly', async () => {
  const queued: { callback: () => void; delay: number; cancelled: boolean }[] = []
  let visible = false
  let visibilityListener = () => {}
  let calls = 0
  let resolvePoll: (() => void) | undefined
  const stop = startChatPolling(
    () =>
      new Promise<void>((resolve) => {
        calls++
        resolvePoll = resolve
      }),
    {
      isVisible: () => visible,
      subscribeVisibility: (listener) => {
        visibilityListener = listener
        return () => {
          visibilityListener = () => {}
        }
      },
      onError: () => assert.fail('unexpected polling error'),
      schedule: (callback, delay) => {
        const item = { callback, delay, cancelled: false }
        queued.push(item)
        return item as unknown as ReturnType<typeof setTimeout>
      },
      cancel: (timer) => {
        ;(timer as unknown as { cancelled: boolean }).cancelled = true
      },
    },
  )
  assert.equal(queued[0].delay, 5000)
  queued.shift()!.callback()
  await Promise.resolve()
  assert.equal(calls, 0)
  visible = true
  visibilityListener()
  await Promise.resolve()
  assert.equal(calls, 1)
  visibilityListener()
  assert.equal(calls, 1)
  resolvePoll!()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(queued.at(-1)?.delay, 5000)
  stop()
  assert.equal(queued.at(-1)?.cancelled, true)
})

test('directory queries the server again for a newly created user and supports @ and one-character searches', async () => {
  let created = false
  const queries: string[] = []
  const service = createPrivateChatService({
    session,
    fetcher: async (input) => {
      const url = new URL(String(input), 'http://localhost')
      queries.push(url.searchParams.get('username') ?? '')
      const items = created
        ? [
            {
              id: 'new.user',
              username: 'new.user',
              displayName: 'New User',
              role: 'WarehouseStaff',
              setupPending: true,
            },
          ]
        : []
      return Response.json({
        items,
        page: 1,
        pageSize: 20,
        totalCount: items.length,
        hasMore: false,
      })
    },
  })
  assert.equal((await service.searchContacts(' @n ')).length, 0)
  created = true
  assert.equal((await service.searchContacts(' @n '))[0].setupPending, true)
  assert.equal((await service.searchContacts('@NEW.USER'))[0].id, 'new.user')
  assert.deepEqual(queries, ['n', 'n', 'NEW.USER'])
})

test('initial history and selected recipient remain consistent when the server reorders the inbox', async () => {
  const second = {
    ...conversation,
    id: '20000000-0000-0000-0000-000000000002',
    contactId: 'supplier-b',
    username: 'supplier.b',
    displayName: 'Supplier B',
    role: 'Supplier',
  }
  let summaries = 0
  const service = createPrivateChatService({
    session,
    fetcher: async (input) => {
      const url = String(input)
      if (url.endsWith('/read')) return new Response(null, { status: 204 })
      if (url.includes('/messages?')) {
        assert.ok(url.includes(conversation.id))
        return messagePage([
          {
            id: 'first-chat-message',
            sequence: 1,
            isMine: false,
            body: 'Correct recipient history',
            createdAtUtc: '2026-12-15T10:00:00Z',
            clientMessageId: 'key',
          },
        ])
      }
      return Response.json(++summaries === 1 ? [conversation, second] : [second, conversation])
    },
  })
  const snapshot = await service.load()
  assert.equal(snapshot.conversations[0].contactId, second.contactId)
  assert.equal(snapshot.selectedContactId, conversation.contactId)
  assert.equal(
    snapshot.conversations.find((item) => item.contactId === snapshot.selectedContactId)
      ?.messages[0].text,
    'Correct recipient history',
  )
})

test('clear chat removes cached history, keeps new messages, and respects clear in another session', async () => {
  let cleared = 0
  let newest = 2
  let failClear = false
  const requests: string[] = []
  const messages = [1, 2, 3, 4].map((sequence) => ({
    id: 'm' + sequence,
    sequence,
    isMine: false,
    body: 'message ' + sequence,
    createdAtUtc: '2026-12-15T10:00:00Z',
    clientMessageId: 'test-' + sequence,
  }))
  const service = createPrivateChatService({
    session,
    fetcher: async (input, init) => {
      const url = String(input)
      requests.push(url)
      if (url.endsWith('/clear')) {
        assert.equal(init?.method, 'POST')
        assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-only-token')
        if (failClear) return Response.json({ message: 'Clear failed' }, { status: 503 })
        cleared = newest
        return Response.json({ clearedThroughSequence: cleared })
      }
      if (url.endsWith('/read')) return new Response(null, { status: 204 })
      if (url.includes('/messages?')) {
        const params = new URL(url, 'http://localhost').searchParams
        const after = Number(params.get('afterSequence') ?? 0)
        const before = Number(params.get('beforeSequence') ?? 100)
        return Response.json({
          messages: messages.filter(
            (m) =>
              m.sequence > Math.max(after, cleared) && m.sequence < before && m.sequence <= newest,
          ),
          hasMore: false,
          nextBeforeSequence: null,
          clearedThroughSequence: cleared,
        })
      }
      return Response.json([
        {
          ...conversation,
          lastMessageSequence: newest,
          lastMessagePreview: newest > cleared ? 'message ' + newest : null,
          clearedThroughSequence: cleared,
        },
      ])
    },
  })
  assert.equal((await service.load()).conversations[0].messages.length, 2)
  failClear = true
  await assert.rejects(service.clear!(conversation.contactId), /Clear failed/)
  assert.equal((await service.refresh!(conversation.contactId)).conversations[0].messages.length, 2)
  failClear = false
  const empty = await service.clear!(conversation.contactId)
  assert.deepEqual(empty.conversations[0].messages, [])
  assert.equal(empty.conversations[0].preview, null)
  assert.equal(empty.conversations[0].hasOlderMessages, false)
  newest = 3
  assert.deepEqual(
    (await service.refresh!(conversation.contactId)).conversations[0].messages.map((m) => m.text),
    ['message 3'],
  )
  assert.ok(requests.some((url) => url.includes('afterSequence=2')))
  cleared = 3 // clear from a second browser/device
  assert.deepEqual((await service.refresh!(conversation.contactId)).conversations[0].messages, [])
  newest = 4
  assert.deepEqual(
    (await service.refresh!(conversation.contactId)).conversations[0].messages.map((m) => m.text),
    ['message 4'],
  )
})
