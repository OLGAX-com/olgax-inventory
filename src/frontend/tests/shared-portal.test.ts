import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerSsrHooks } from './ssr-load-hook.ts'
import { tsImport } from 'tsx/esm/api'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('shared chat renders only supplied authorized contacts and message history', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { ChatPage } = await tsImport('../src/modules/shared/chat/ChatPage.tsx', {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })
  const contact = {
    id: 'staff-1',
    name: 'Branch Staff',
    username: 'staff.one',
    role: 'Branch Staff',
    initials: 'BS',
  }
  const markup = renderToStaticMarkup(
    createElement(ChatPage, {
      conversations: [
        {
          ...contact,
          messages: [{ id: 'message-1', from: 'them', text: 'Count completed', time: '10:30' }],
          unread: 2,
        },
      ],
      contacts: [contact],
      service: { sendMessage: async () => true, addContact: () => undefined },
      branchName: 'Test Branch',
    }),
  )
  assert.match(markup, /Branch Staff/)
  assert.match(markup, /Count completed/)
  assert.match(markup, /2 unread messages/)
  assert.doesNotMatch(markup, /Admin|Supplier/)
  assert.match(markup, /Search conversations/)
  assert.match(markup, /Type a message/)
})

test('shared chat exposes loading and unavailable states without demo fallback', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { ChatPage } = await tsImport('../src/modules/shared/chat/ChatPage.tsx', {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })
  const base = { conversations: [], contacts: [], service: { sendMessage: async () => true } }
  const loading = renderToStaticMarkup(createElement(ChatPage, { ...base, loading: true }))
  const unavailable = renderToStaticMarkup(
    createElement(ChatPage, { ...base, error: 'Chat service unavailable.' }),
  )
  assert.match(loading, /Loading conversations/)
  assert.match(unavailable, /Chat service unavailable/)
  assert.doesNotMatch(unavailable, /demo|sample/i)
})

test('shared profile renders configured editable and protected employment sections', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { ProfilePage } = await tsImport('../src/modules/shared/profile/ProfilePage.tsx', {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })
  const html = renderToStaticMarkup(
    createElement(ProfilePage, {
      adapter: {
        state: 'ready',
        account: {
          name: 'Test Manager',
          username: 'manager',
          role: 'Branch Manager',
          status: 'Active',
        },
        sections: [
          {
            id: 'personal',
            title: 'Personal information',
            fields: [{ key: 'name', label: 'Full name', value: 'Test Manager', required: true }],
          },
          {
            id: 'employment',
            title: 'Employment & Account Details',
            fields: [
              { key: 'salary', label: 'Monthly salary', value: 'Unavailable', readOnly: true },
            ],
          },
        ],
        onSave: async () => undefined,
      },
    }),
  )
  assert.match(html, /Test Manager/)
  assert.match(html, /Save Changes/)
  assert.match(html, /Monthly salary/)
  assert.match(html, /readOnly/)
})

test('shared settings makes unsupported password changes explicit', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { SettingsPage } = await tsImport('../src/modules/shared/settings/SettingsPage.tsx', {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })
  const html = renderToStaticMarkup(
    createElement(SettingsPage, {
      adapter: {
        account: [{ key: 'username', label: 'Username', value: 'buyer', readOnly: true }],
        password: { supported: false, unavailableMessage: 'No password service is configured.' },
      },
    }),
  )
  assert.match(html, /Account information/)
  assert.match(html, /Change password/)
  assert.match(html, /No password service is configured/)
  assert.doesNotMatch(html, /Update password/)
})

test('shared settings reuses the appearance selector for every configured theme', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const { SettingsPage } = await tsImport('../src/modules/shared/settings/SettingsPage.tsx', {
    parentURL: import.meta.url,
    tsconfig: './tsconfig.app.json',
  })
  const html = renderToStaticMarkup(
    createElement(SettingsPage, {
      adapter: {
        account: [],
        theme: {
          value: 'system',
          options: ['light', 'dark', 'system'],
          supported: true,
          onChange: () => undefined,
        },
      },
    }),
  )
  assert.match(html, /sp-settings-themes/)
  assert.match(html, />System</)
  assert.match(html, /aria-pressed="true"/)
  assert.match(html, /Follow device preference/)
})

test('unsupported profile photo editing and unavailable chat actions fail closed', async (t) => {
  const hooks = registerSsrHooks()
  t.after(() => hooks.deregister())
  const options = { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' }
  const { ProfilePage } = await tsImport('../src/modules/shared/profile/ProfilePage.tsx', options)
  const { ChatPage } = await tsImport('../src/modules/shared/chat/ChatPage.tsx', options)
  const profile = renderToStaticMarkup(
    createElement(ProfilePage, {
      adapter: {
        state: 'ready',
        account: { name: 'Supplier example', role: 'Supplier' },
        sections: [],
        avatarEditable: false,
        onSave: async () => undefined,
      },
    }),
  )
  assert.doesNotMatch(profile, /Upload photo|type="file"/)
  const contact = {
    id: 'old',
    name: 'Stale contact',
    username: 'old',
    role: 'Staff',
    initials: 'SC',
  }
  const chat = renderToStaticMarkup(
    createElement(ChatPage, {
      conversations: [
        {
          ...contact,
          messages: [
            { id: 'old-message', from: 'them', text: 'Stale private message', time: '10:00' },
          ],
        },
      ],
      contacts: [contact],
      error: 'Service unavailable.',
      service: { sendMessage: async () => false, addContact: () => undefined },
    }),
  )
  assert.match(chat, /Service unavailable/)
  assert.doesNotMatch(chat, /Stale private message|Stale contact|New Private Chat|Type a message/)
})
