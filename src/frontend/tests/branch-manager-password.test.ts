import assert from 'node:assert/strict'
import { registerSsrHooks } from './ssr-load-hook.ts'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { tsImport } from 'tsx/esm/api'
import type { RealSession } from '../src/services/auth.ts'
import {
  branchManagerPasswordRules,
  branchManagerPasswordStrength,
  passwordConfirmationError,
} from '../src/modules/branch/real/passwordPolicy.ts'

const session: RealSession = {
  mode: 'real',
  accessToken: 'manager-session',
  user: { id: 'manager-id', username: 'manager', roles: ['BranchManager'] },
}

const css = registerSsrHooks()

const { PasswordSettings } = await tsImport('../src/modules/branch/real/PasswordSettings.tsx', {
  parentURL: import.meta.url,
  tsconfig: './tsconfig.app.json',
})
css.deregister()

test('Branch Manager form renders each password field, visibility control and policy requirement', () => {
  const html = renderToStaticMarkup(
    createElement(PasswordSettings, {
      session,
      manager: true,
      onExpired: () => {},
      onPasswordChanged: () => {},
    }),
  )
  assert.match(html, /Change password/)
  assert.match(html, /sp-password-form/)
  assert.match(html, /name="current"/)
  assert.match(html, /name="new"/)
  assert.match(html, /name="confirm"/)
  assert.match(html, /Show current password/)
  assert.match(html, /Show new password/)
  assert.match(html, /Show confirm new password/)
  assert.match(html, /Password strength/)
  for (const rule of branchManagerPasswordRules) assert.match(html, new RegExp(rule.label))
  assert.match(html, /Update password/)
  assert.match(html, /Changing your password signs out active sessions/)
})

test('password requirement and strength indicators match the configured Identity policy', () => {
  for (const rule of branchManagerPasswordRules) assert.equal(rule.test('Aa9!abcd'), true, rule.id)
  assert.equal(
    branchManagerPasswordRules
      .find((rule: { id: string; test: (value: string) => boolean }) => rule.id === 'length')
      ?.test('Aa9!abc'),
    false,
  )
  assert.deepEqual(branchManagerPasswordStrength(''), { score: 0, label: 'Not entered' })
  assert.deepEqual(branchManagerPasswordStrength('abcdefg'), { score: 1, label: 'Weak' })
  assert.deepEqual(branchManagerPasswordStrength('Aa9!abcd'), { score: 5, label: 'Strong' })
})

test('password confirmation rejects mismatches before the form can submit', () => {
  assert.equal(
    passwordConfirmationError('NewPassword456!', 'NewPassword456'),
    'The new passwords do not match.',
  )
  assert.equal(passwordConfirmationError('NewPassword456!', 'NewPassword456!'), '')
})

test('Branch Staff uses the shared password presentation with its own injected auth endpoint', () => {
  const html = renderToStaticMarkup(
    createElement(PasswordSettings, {
      session: { ...session, user: { ...session.user, roles: ['BranchStaff'] } },
      manager: false,
      onExpired: () => {},
    }),
  )
  assert.match(html, /sp-password-form/)
  assert.match(html, /Password strength/)
  assert.match(html, /Update password/)
  assert.match(html, /Changing your password signs out active sessions/)
})
