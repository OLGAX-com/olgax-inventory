import { AuthServiceError, type AuthService, type RealSession, type User } from '../auth.ts'

type LoginReply = {
  accessToken?: string
  expiresAtUtc?: string
  message?: string
  setupStep?: unknown
  maskedEmail?: unknown
  user?: unknown
}

function isUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false
  const user = value as Partial<User>
  return (
    typeof user.id === 'string' &&
    typeof user.username === 'string' &&
    Array.isArray(user.roles) &&
    user.roles.every((role) => typeof role === 'string')
  )
}

async function checkAdminAccess(accessToken: string) {
  let response: Response
  try {
    response = await fetch('/api/admin/access', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  } catch {
    throw new AuthServiceError('Unable to verify Admin access. Please try again.', 'service')
  }
  if (response.status === 401)
    throw new AuthServiceError(
      'Your session is no longer valid. Please sign in again.',
      'authentication',
    )
  if (response.status === 403)
    throw new AuthServiceError('This account does not have Admin access.', 'authorization')
  if (response.status !== 204)
    throw new AuthServiceError('Unable to verify Admin access. Please try again.', 'service')
}

async function readCurrentUser(accessToken: string): Promise<User> {
  let response: Response
  try {
    response = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  } catch {
    throw new AuthServiceError(
      'Unable to verify your login right now. Please try again.',
      'service',
    )
  }
  if (response.status === 401)
    throw new AuthServiceError(
      'Your session is no longer valid. Please sign in again.',
      'authentication',
    )
  if (!response.ok)
    throw new AuthServiceError(
      'Unable to verify your login right now. Please try again.',
      'service',
    )
  const user: unknown = await response.json().catch(() => null)
  if (!isUser(user))
    throw new AuthServiceError('The identity response was invalid. Please try again.', 'service')
  return user
}

export async function readLoginSession(reply: LoginReply): Promise<RealSession> {
  if (!reply.accessToken)
    throw new AuthServiceError('The login response did not contain an access token.', 'service')
  if (!reply.expiresAtUtc || !Number.isFinite(Date.parse(reply.expiresAtUtc))) {
    throw new AuthServiceError(
      'The login response did not contain a valid session expiration.',
      'service',
    )
  }

  if (reply.setupStep != null) {
    if (
      (reply.setupStep !== 'password' && reply.setupStep !== 'email') ||
      !isUser(reply.user) ||
      reply.user.roles.length
    ) {
      throw new AuthServiceError('Invalid setup session. Please sign in again.', 'service')
    }
    return {
      mode: 'real',
      accessToken: reply.accessToken,
      expiresAtUtc: reply.expiresAtUtc,
      user: reply.user,
      setupStep: reply.setupStep,
      maskedEmail: typeof reply.maskedEmail === 'string' ? reply.maskedEmail : undefined,
    }
  }
  const user = await readCurrentUser(reply.accessToken)
  if (user.roles.includes('Admin')) await checkAdminAccess(reply.accessToken)
  return { mode: 'real', accessToken: reply.accessToken, expiresAtUtc: reply.expiresAtUtc, user }
}

export const realAuthService: AuthService = {
  async signIn(request) {
    if (request.mode !== 'real') throw new Error('Real login requires credentials.')
    let response: Response
    try {
      response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: request.username.trim(), password: request.password }),
      })
    } catch {
      throw new AuthServiceError(
        'Unable to reach the sign-in service. Please try again.',
        'service',
      )
    }
    const reply: LoginReply = await response.json().catch(() => ({}))
    if (!response.ok) {
      const message =
        response.status === 401
          ? 'Invalid username or password.'
          : response.status === 429
            ? 'Too many login attempts. Please wait and try again.'
            : 'Unable to complete sign in. Please try again.'
      throw new AuthServiceError(message, response.status === 401 ? 'authentication' : 'service')
    }
    return readLoginSession(reply)
  },
  async restoreAdminSession(expectedUsername, signal) {
    let response: Response
    try {
      response = await fetch('/api/auth/admin-session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-Aurevix-Restore': '1' },
        signal,
      })
    } catch (error) {
      if (signal.aborted) throw error
      throw new AuthServiceError(
        'Unable to restore your session right now. Please sign in again.',
        'service',
      )
    }
    if (response.status === 401) return null
    if (response.status === 403)
      throw new AuthServiceError('This account does not have Admin access.', 'authorization')
    if (!response.ok)
      throw new AuthServiceError(
        'Unable to restore your session right now. Please sign in again.',
        'service',
      )

    const reply: LoginReply = await response.json().catch(() => ({}))
    const session = await readLoginSession(reply)
    if (session.user.username !== expectedUsername || !session.user.roles.includes('Admin')) {
      throw new AuthServiceError(
        'The restored identity does not match the active Admin account.',
        'authorization',
      )
    }
    return session
  },
  async verify(session) {
    if (session.mode !== 'real') throw new Error('A real session is required.')
    let user: User
    try {
      user = await readCurrentUser(session.accessToken)
    } catch (error) {
      if (error instanceof AuthServiceError && error.kind === 'authentication') return null
      throw error
    }
    if (session.user.roles.includes('Admin') && !user.roles.includes('Admin')) {
      throw new AuthServiceError(
        'Admin access for this account has changed. Please sign in again.',
        'authorization',
      )
    }
    if (user.roles.includes('Admin')) await checkAdminAccess(session.accessToken)
    return user
  },
  async logout(session) {
    if (session.mode !== 'real') return
    let response: Response
    try {
      response = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
      })
    } catch {
      throw new AuthServiceError(
        'The local session ended, but the server could not confirm revocation.',
        'service',
      )
    }
    if (response.status === 401)
      throw new AuthServiceError(
        'The local session ended, but the server could not confirm revocation.',
        'authentication',
      )
    if (!response.ok)
      throw new AuthServiceError(
        'The local session ended, but the server could not confirm revocation.',
        'service',
      )
  },
}
