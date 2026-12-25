import test from 'node:test'
import assert from 'node:assert/strict'
import { AuthServiceError, type RealSession } from '../src/services/auth.ts'
import { createAccountSecurityService } from '../src/services/passwordRecoveryService.ts'
import { validatePasswordChange } from '../src/modules/shared/settings/passwordValidation.ts'

const session: RealSession = {
  mode: 'real',
  accessToken: 'synthetic-test-only-token',
  user: { id: 'purchasing-user', username: 'purchasing-manager', roles: ['PurchasingManager'] },
}

test('shared account security changes the authenticated user password with no target user or confirmation field', async () => {
  const original = globalThis.fetch
  let request: { url: string; init?: RequestInit } | undefined
  globalThis.fetch = async (input, init) => {
    request = { url: String(input), init }
    return new Response(null, { status: 204 })
  }
  try {
    await createAccountSecurityService('real').changePassword(
      session,
      'current-test-value',
      'new-test-value',
    )
    assert.equal(request?.url, '/api/auth/change-password')
    assert.equal(request?.init?.method, 'POST')
    assert.equal(
      (request?.init?.headers as Record<string, string>).Authorization,
      `Bearer ${session.accessToken}`,
    )
    assert.deepEqual(JSON.parse(String(request?.init?.body)), {
      currentPassword: 'current-test-value',
      newPassword: 'new-test-value',
    })
    assert.equal(request?.init?.cache, 'no-store')
  } finally {
    globalThis.fetch = original
  }
})

test('Demo mode refuses password changes without making a request', async () => {
  const original = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    return new Response(null, { status: 204 })
  }
  try {
    await assert.rejects(
      createAccountSecurityService('demo').changePassword(session, 'old', 'new'),
      AuthServiceError,
    )
    assert.equal(calls, 0)
  } finally {
    globalThis.fetch = original
  }
})

test('password API errors map to safe, distinct user messages', async () => {
  const original = globalThis.fetch
  try {
    for (const [status, body, message, kind] of [
      [
        400,
        { message: 'Current password is incorrect.' },
        'Current password is incorrect.',
        'service',
      ],
      [
        400,
        {
          message: 'The new password must be different and meet the account password requirements.',
        },
        'The new password must be different and meet the account password requirements.',
        'service',
      ],
      [401, null, 'Your session has expired. Sign in again.', 'authentication'],
      [403, null, 'You do not have permission to change this account password.', 'authorization'],
      [429, null, 'Too many password-change attempts. Wait and try again.', 'service'],
      [
        500,
        { detail: 'internal database failure' },
        'Password could not be changed because the service is unavailable. Retry later.',
        'service',
      ],
    ] as const) {
      globalThis.fetch = async () => new Response(body ? JSON.stringify(body) : null, { status })
      await assert.rejects(
        createAccountSecurityService('real').changePassword(session, 'current', 'new'),
        (error: unknown) =>
          error instanceof AuthServiceError && error.kind === kind && error.message === message,
      )
    }

    globalThis.fetch = async () => {
      throw new Error('synthetic network detail')
    }
    await assert.rejects(
      createAccountSecurityService('real').changePassword(session, 'current', 'new'),
      (error: unknown) =>
        error instanceof AuthServiceError && !error.message.includes('synthetic network detail'),
    )
  } finally {
    globalThis.fetch = original
  }
})

test('shared password form validation enforces Identity rules, rejects reuse and checks confirmation', () => {
  assert.deepEqual(validatePasswordChange('', 'StrongAa1!', 'StrongAa1!'), {
    field: 'current',
    message: 'Enter your current password.',
  })
  assert.deepEqual(validatePasswordChange('old-pass', 'weak', 'weak'), {
    field: 'new',
    message: 'New password does not meet all listed requirements.',
  })
  assert.deepEqual(validatePasswordChange('SameAa1!', 'SameAa1!', 'SameAa1!'), {
    field: 'new',
    message: 'Choose a password different from your current password.',
  })
  assert.deepEqual(validatePasswordChange('OldAa1!', 'NewAa12!', ''), {
    field: 'confirm',
    message: 'Confirm your new password.',
  })
  assert.deepEqual(validatePasswordChange('OldAa1!', 'NewAa12!', 'OtherAa12!'), {
    field: 'confirm',
    message: 'The new passwords do not match.',
  })
  assert.equal(validatePasswordChange('OldAa1!', 'NewAa12!', 'NewAa12!'), null)
})

test('an underscore counts as a special character, as in the server rule', () => {
  assert.equal(validatePasswordChange('OldAa1!', 'Passw0rd_', 'Passw0rd_'), null)
})
