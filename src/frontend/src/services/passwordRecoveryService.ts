import type {
  EmailVerificationAdapter,
  EmailVerificationStatus,
} from '../modules/shared/settings/types'
import type { AppMode } from '../app/config.ts'
import { readLoginSession } from './api/authService.ts'
import { isEmailAddress, isVerificationCode } from '../shared/auth/emailRules.ts'
import { AuthServiceError, type RealSession, type Session } from './auth.ts'

export const unavailableEmail =
  'Your registered email address cannot be verified. Please contact your administrator.'
export const recoveryHelp =
  'If your email is not registered or verified, or you cannot receive a code, please contact your administrator.'
export const resetSuccess =
  'Your password has been changed successfully. You can now log in using your new password.'
/** The API allows a new code after this time. */
const resendDelaySeconds = 60
// Other server messages could show if an account exists, so they are replaced by a general text.
const safeMessages = new Set([
  unavailableEmail,
  'Current password is incorrect.',
  'The new password must be different and meet the account password requirements.',
  'The code is incorrect or has expired. Check your email or request a new code.',
  'This code has expired. Request a new code.',
  'Too many incorrect codes. Request a new code.',
  'Email delivery is temporarily unavailable.',
  'Please sign in again.',
  'This email address cannot be used. Please check it or contact your administrator.',
  'This address does not match your registered email. Check the address and try again.',
])
type PasswordPair = { newPassword: string; confirmPassword: string }
type CodeRequest = { email: string; code: string }
type Reply = Parameters<typeof readLoginSession>[0] & {
  resendCooldownSeconds?: number
  emailConfirmed?: unknown
  codePending?: unknown
  emailRegistered?: unknown
  verifiedEmail?: unknown
}

/** Checks every value, because this answer decides if the account counts as verified. */
function readEmailVerificationStatus(result: Reply): EmailVerificationStatus {
  const {
    maskedEmail,
    emailConfirmed,
    codePending,
    resendCooldownSeconds,
    emailRegistered,
    verifiedEmail,
  } = result
  const parsedVerifiedEmail =
    typeof verifiedEmail === 'string' && isEmailAddress(verifiedEmail) ? verifiedEmail : null
  if (
    (maskedEmail !== null && (typeof maskedEmail !== 'string' || !maskedEmail.includes('***@'))) ||
    typeof emailConfirmed !== 'boolean' ||
    typeof codePending !== 'boolean' ||
    typeof emailRegistered !== 'boolean' ||
    typeof resendCooldownSeconds !== 'number' ||
    !Number.isInteger(resendCooldownSeconds) ||
    resendCooldownSeconds < 0 ||
    resendCooldownSeconds > resendDelaySeconds ||
    (emailConfirmed && (!emailRegistered || parsedVerifiedEmail === null)) ||
    (!emailConfirmed && verifiedEmail !== null)
  ) {
    throw new AuthServiceError('Unable to read your verification status. Please retry.', 'service')
  }
  return {
    maskedEmail: typeof maskedEmail === 'string' ? maskedEmail : null,
    emailConfirmed,
    codePending,
    resendCooldownSeconds,
    emailRegistered,
    verifiedEmail: parsedVerifiedEmail,
  }
}

export function createAccountSecurityService(mode: AppMode) {
  async function requestJson(
    path: string,
    body: object | undefined,
    session?: RealSession,
    signal?: AbortSignal,
  ): Promise<Reply> {
    if (mode !== 'real') throw new Error('Account security is unavailable in Demo mode.')
    const headers = new Headers()
    if (body) headers.set('Content-Type', 'application/json')
    if (session) headers.set('Authorization', `Bearer ${session.accessToken}`)
    let response: Response
    try {
      response = await fetch(`/api/auth/${path}`, {
        method: body ? 'POST' : 'GET',
        headers,
        body: JSON.stringify(body),
        cache: 'no-store',
        signal,
      })
    } catch {
      throw new AuthServiceError(
        'Unable to reach the service. Check your connection and try again.',
        'service',
      )
    }
    if (response.status === 401 || response.status === 403)
      throw new AuthServiceError('Session expired. Please sign in again.', 'authentication')
    if (response.status === 429)
      throw new AuthServiceError('Too many requests. Please wait and try again.', 'service')
    const reply = (await response.json().catch(() => null)) as Reply | null
    if (!response.ok || !reply) {
      throw new AuthServiceError(
        reply?.message && safeMessages.has(reply.message)
          ? reply.message
          : 'Unable to complete this step. Check your details and try again.',
        'service',
      )
    }
    return reply
  }

  return {
    mode,
    async changePassword(
      session: RealSession,
      currentPassword: string,
      newPassword: string,
    ): Promise<void> {
      if (mode !== 'real' || session.mode !== 'real' || session.setupStep || !session.accessToken)
        throw new AuthServiceError(
          'Sign in with a complete account session to change your password.',
          'authentication',
        )

      let response: Response
      try {
        response = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.accessToken}`,
          },
          body: JSON.stringify({ currentPassword, newPassword }),
          cache: 'no-store',
        })
      } catch {
        throw new AuthServiceError(
          'Password could not be changed because the service is unavailable. Retry later.',
          'service',
        )
      }

      if (response.status === 401)
        throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
      if (response.status === 403)
        throw new AuthServiceError(
          'You do not have permission to change this account password.',
          'authorization',
        )
      if (response.status === 429)
        throw new AuthServiceError(
          'Too many password-change attempts. Wait and try again.',
          'service',
        )
      if (response.status === 400) {
        const reply: unknown = await response.json().catch(() => null)
        const message =
          reply &&
          typeof reply === 'object' &&
          'message' in reply &&
          typeof reply.message === 'string' &&
          (safeMessages.has(reply.message) ||
            reply.message === 'The new password does not meet the account password requirements.')
            ? reply.message
            : 'The password could not be changed. Check the current password and password requirements.'
        throw new AuthServiceError(message, 'service')
      }
      if (response.status !== 204)
        throw new AuthServiceError(
          'Password could not be changed because the service is unavailable. Retry later.',
          'service',
        )
    },
    forSettings(
      session: Session | null,
      replace: (next: RealSession) => void,
      expire: () => void,
    ): EmailVerificationAdapter | null {
      if (mode !== 'real' || session?.mode !== 'real' || session.setupStep || !session.accessToken)
        return null
      const path = 'email-verification/me'
      async function authorized<T>(operation: () => Promise<T>): Promise<T> {
        try {
          return await operation()
        } catch (error) {
          if (error instanceof AuthServiceError && error.kind !== 'service') expire()
          throw error
        }
      }
      return {
        accountId: session.user.id,
        status: (signal) =>
          authorized(async () => {
            const result = await requestJson(path, undefined, session, signal)
            return readEmailVerificationStatus(result)
          }),
        send: (email) =>
          authorized(async () => {
            const body = email === undefined ? {} : { email: email.trim() }
            const reply = await requestJson(path + '/send', body, session)
            if (
              reply.resendCooldownSeconds !== resendDelaySeconds ||
              typeof reply.maskedEmail !== 'string' ||
              !reply.maskedEmail.includes('***@')
            ) {
              throw new AuthServiceError('Unable to confirm delivery. Check your inbox.', 'service')
            }
            return {
              maskedEmail: reply.maskedEmail,
              resendCooldownSeconds: reply.resendCooldownSeconds,
            }
          }),
        verify: (code, email) =>
          authorized(async () => {
            if (!isVerificationCode(code))
              throw new AuthServiceError('Enter all six digits.', 'service')
            const body = email === undefined ? { code } : { code, email: email.trim() }
            const next = await readLoginSession(await requestJson(path + '/verify', body, session))
            if (next.setupStep || next.user.id !== session.user.id)
              throw new AuthServiceError('Please sign in again.', 'authentication')
            replace(next)
            return readEmailVerificationStatus(await requestJson(path, undefined, next))
          }),
      }
    },
    async changeTemporary(session: RealSession, body: PasswordPair & { currentPassword: string }) {
      const next = await readLoginSession(await requestJson('setup/password', body, session))
      if (next.setupStep !== 'email' || next.user.id !== session.user.id)
        throw new AuthServiceError('Please sign in again.', 'authentication')
      return next
    },
    async request(email: string, session?: RealSession) {
      const reply = await requestJson(
        session ? 'email-verification/send' : 'forgot-password/request',
        { email },
        session,
      )
      if (reply.resendCooldownSeconds !== resendDelaySeconds)
        throw new AuthServiceError('Unable to request a code.', 'service')
      return reply.resendCooldownSeconds
    },
    async verify(session: RealSession, body: CodeRequest) {
      const next = await readLoginSession(
        await requestJson('email-verification/verify', body, session),
      )
      if (next.setupStep || next.user.id !== session.user.id)
        throw new AuthServiceError('Please sign in again.', 'authentication')
      return next
    },
    async reset(body: CodeRequest & PasswordPair) {
      const reply = await requestJson('forgot-password/reset', body)
      if (reply.message !== resetSuccess)
        throw new AuthServiceError('Unable to confirm password reset.', 'service')
    },
  }
}
