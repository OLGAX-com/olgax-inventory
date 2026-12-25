import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import { registerSsrHooks } from './ssr-load-hook.ts'
import type { Workspace, Entry } from '../src/modules/branch/real/branchApi.ts'

const message: Entry = {
  id: 'msg',
  kind: 'Message',
  actorId: 'manager',
  recipientId: 'staff',
  productSkuId: null,
  quantity: 0,
  note: 'Staff-only message',
  status: 'Recorded',
  createdUtc: '2026-12-01T10:00:00Z',
  priority: null,
  destinationId: null,
  requestGroupId: null,
  reviewedUtc: null,
  reviewedById: null,
}
const workspace: Workspace = {
  member: {
    locationId: 'branch',
    name: 'Staff test branch',
    code: 'BR-QA',
    address: '',
    fullName: 'Staff account',
    theme: 'dark',
    notificationsReadUtc: null,
  },
  members: [
    { id: 'staff', name: 'Staff account', username: 'qa-staff', roles: ['BranchStaff'] },
    { id: 'manager', name: 'Manager account', username: 'qa-manager', roles: ['BranchManager'] },
    { id: 'other', name: 'Other member', username: 'qa-other', roles: ['BranchStaff'] },
  ],
  entries: [
    message,
    { ...message, id: 'unrelated', recipientId: 'other', note: 'Unrelated private message' },
  ],
  stocks: [],
  catalog: [],
  warehouses: [],
}
const profile = {
  firstName: 'Test',
  middleName: '',
  lastName: 'Staff',
  displayName: 'Test Staff',
  birth: '',
  nic: '',
  gender: '',
  homeTown: '',
  age: '',
  email: '',
  mobile: '',
  address: '',
  city: '',
  province: '',
  photo: '',
}

test('staff shared profile, settings and chat render role data without manager-only or demo data', async (t) => {
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const options = { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' }
  const { StaffProfileView } = await tsImport(
    '../src/modules/branch-staff/pages/Profile.tsx',
    options,
  )
  const { BranchWorkflow } = await tsImport(
    '../src/modules/branch/real/BranchWorkflow.tsx',
    options,
  )
  const { BranchChat } = await tsImport('../src/modules/branch/real/BranchChat.tsx', options)
  const { PasswordSettings } = await tsImport(
    '../src/modules/branch/real/PasswordSettings.tsx',
    options,
  )
  const fail = () => {
    throw new Error('Render must not write data')
  }
  const html = render(
    createElement(StaffProfileView, {
      profile,
      onSave: fail,
      account: { username: 'qa-staff', branch: 'Staff test branch · BR-QA' },
    }),
  )
  assert.match(html, /sp-profile-page/)
  assert.match(
    html,
    /Contact &amp; address[\s\S]*Employment &amp; Account Details[\s\S]*Save Changes/,
  )
  assert.match(html, /Staff test branch · BR-QA/)
  assert.match(html, /HR-controlled details are not available/)
  assert.doesNotMatch(html, /Monthly salary|EMP-014|LKR 75,000|Moratuwa/)
  const demo = render(
    createElement(StaffProfileView, { profile, onSave: fail, demoUsername: 'demo-staff' }),
  )
  assert.match(demo, /Fictional Demo employment details/)
  assert.match(demo, /demo-staff/)
  const panel = createElement(PasswordSettings, {
    session: {
      mode: 'real',
      user: { id: 'staff', username: 'qa-staff', roles: ['BranchStaff'] },
      accessToken: 'fixture',
    },
    manager: false,
    onExpired: fail,
  })
  const settings = render(
    createElement(BranchWorkflow, {
      data: workspace,
      page: 'settings',
      actor: 'staff',
      manager: false,
      save: fail,
      passwordPanel: panel,
    }),
  )
  assert.match(settings, /sp-settings-page[\s\S]*Staff test branch · BR-QA[\s\S]*sp-password-form/)
  assert.match(settings, /qa-staff/)
  assert.match(settings, /Not entered/)
  assert.match(settings, /One special character/)
  assert.doesNotMatch(settings, /qa-manager|Manager account/)
  const chat = render(createElement(BranchChat, { data: workspace, actor: 'staff', send: fail }))
  assert.match(chat, /sp-chat-page[\s\S]*Staff-only message/)
  assert.doesNotMatch(chat, /Unrelated private message/)
})
