import assert from 'node:assert/strict'
import { registerSsrHooks } from './ssr-load-hook.ts'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import type { RealSession } from '../src/services/auth.ts'
import { SessionExpired } from '../src/modules/branch/real/branchApi.ts'
import {
  employmentFields,
  getManagerEmployment,
  type ManagerEmployment,
} from '../src/modules/branch/real/managerEmployment.ts'

const session: RealSession = {
  mode: 'real',
  accessToken: 'test-session',
  user: { id: 'fixture', username: 'test', roles: ['BranchManager'] },
}
const missing: ManagerEmployment = {
  jobRole: 'BranchManager',
  warehouse: null,
  joinedDate: null,
  experienceMonths: null,
  employmentType: null,
  employeeId: null,
  monthlySalary: null,
  salaryCurrency: null,
  accountStatus: 'Active',
}

test('all eight fields have ordered labels and explicit missing values', () => {
  assert.deepEqual(
    employmentFields(missing).map(({ label, value }) => [label, value]),
    [
      ['Job role', 'Branch Manager'],
      ['Warehouse', 'Not assigned'],
      ['Joined date', 'Not provided'],
      ['Experience', 'Not provided'],
      ['Employment type', 'Not provided'],
      ['Employee ID', 'Not provided'],
      ['Monthly salary', 'Not provided'],
      ['Account status', 'Active'],
    ],
  )
})

test('dates, experience and exact decimal pay use the recorded values and currency', () => {
  const data = {
    ...missing,
    warehouse: 'Test Warehouse',
    joinedDate: '2024-02-29',
    experienceMonths: 13,
    employmentType: 'Contract',
    employeeId: 'TEST-7',
    monthlySalary: '99999999999999.99',
    salaryCurrency: 'LKR',
    accountStatus: 'Inactive',
  }
  assert.deepEqual(
    employmentFields(data).map((field) => field.value),
    [
      'Branch Manager',
      'Test Warehouse',
      '29 February 2024',
      '1 year, 1 month',
      'Contract',
      'TEST-7',
      'LKR 99,999,999,999,999.99',
      'Inactive',
    ],
  )
  const zero = employmentFields({ ...data, experienceMonths: 0, monthlySalary: '0.00' })
  assert.equal(zero.find((field) => field.label === 'Experience')?.value, '0 months')
  assert.equal(zero.find((field) => field.label === 'Monthly salary')?.value, 'LKR 0.00')
})

test('request only uses the current session, bypasses cache and supports cancellation', async (t) => {
  const { signal } = new AbortController()
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, '/api/branch/me/employment')
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer test-session')
    assert.equal(init.cache, 'no-store')
    assert.equal(init.signal, signal)
    return Response.json(missing)
  })
  assert.deepEqual(await getManagerEmployment(session, signal), missing)
})

test('expired, forbidden and unavailable responses cannot supply fallback data', async (t) => {
  const { signal } = new AbortController()
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  await assert.rejects(getManagerEmployment(session, signal), SessionExpired)
  for (const status of [403, 503]) {
    mock.mock.mockImplementation(async () => new Response(null, { status }))
    await assert.rejects(getManagerEmployment(session, signal), /could not be loaded/)
  }
})

test('manager profile places the read-only panel below contact details and preserves the other profiles', async (t) => {
  // Render the real TSX with the app's JSX settings. Node does not render stylesheets.
  const css = registerSsrHooks()
  t.after(() => css.deregister())
  const options = { parentURL: import.meta.url, tsconfig: './tsconfig.app.json' }
  const { EmploymentPanel } = await tsImport(
    '../src/modules/branch/real/ManagerEmploymentSection.tsx',
    options,
  )
  const { ProfileView } = await tsImport('../src/modules/branch/pages/ProfilePage.tsx', options)
  const { StaffProfileView } = await tsImport(
    '../src/modules/branch-staff/pages/Profile.tsx',
    options,
  )
  const render = renderToStaticMarkup
  const panel = (state: object) => createElement(EmploymentPanel, { state, onRetry: () => {} })
  const profile = {
    firstName: 'Test',
    middleName: '',
    lastName: 'User',
    displayName: 'Test User',
    dob: '',
    nic: '',
    gender: '',
    hometown: '',
    age: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    province: '',
    photo: '',
  }
  const manager = { profile, onSave: () => true, account: { username: 'test' } }
  const state = { status: 'ready', details: missing }
  const html = render(createElement(ProfileView, { ...manager, employmentSection: panel(state) }))
  assert.match(
    html,
    /Contact &amp; address[\s\S]*Employment &amp; Account Details[\s\S]*Save Changes/,
  )
  assert.match(
    html,
    /Current warehouse assignment is shown for reference\. HR-controlled fields may need approval\./,
  )
  assert.equal((html.match(/<input readOnly=""/g) ?? []).length, 8)
  assert.match(html, /Warehouse<input readOnly="" value="Not assigned"/)
  assert.match(html, /Monthly salary<input readOnly="" value="Not provided"/)
  const loaded = render(
    panel({ ...state, details: { ...missing, monthlySalary: '1234.50', salaryCurrency: 'CAD' } }),
  )
  assert.match(loaded, /Monthly salary<input readOnly="" value="CAD 1,234\.50"/)
  assert.match(render(panel({ status: 'loading' })), /role="status">Loading employment details/)
  assert.match(
    render(panel({ status: 'error' })),
    /role="alert">Employment details could not be loaded[\s\S]*Retry/,
  )
  const demo = render(createElement(ProfileView, { profile, onSave: () => true }))
  assert.match(demo, /Current branch details shown for reference/)
  assert.doesNotMatch(demo, /Current warehouse assignment/)
  const staff = render(
    createElement(StaffProfileView, {
      profile: { ...profile, birth: '', homeTown: '', mobile: '' },
      account: { username: 'staff', branch: 'Test branch' },
      onSave: () => true,
    }),
  )
  assert.doesNotMatch(staff, /Current warehouse assignment|Monthly salary/)
  assert.match(staff, /Job role<input readOnly="" value="Branch Staff"/)
})
