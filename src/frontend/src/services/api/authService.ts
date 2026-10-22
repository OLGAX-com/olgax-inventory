import type { AuthService, User } from '../auth.ts'

type LoginReply = { accessToken?: string; message?: string }

export const realAuthService: AuthService = {
  async signIn(request) {
    if (request.mode !== 'real') throw new Error('Real login requires credentials.')
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: request.username.trim(), password: request.password }),
    })
    const reply: LoginReply = await response.json()
    if (!response.ok) throw new Error(reply.message || 'Invalid username or password.')
    if (!reply.accessToken) throw new Error('The login response did not contain an access token.')

    // Preserve protected profile verification before displaying the dashboard.
    const profileResponse = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${reply.accessToken}` },
    })
    if (!profileResponse.ok) throw new Error('Could not verify the login session.')
    const user: User = await profileResponse.json()
    return { mode: 'real', accessToken: reply.accessToken, user }
  },
  async verify(session) {
    if (session.mode !== 'real') throw new Error('A real session is required.')
    const response = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    })
    if (response.status === 401) return null
    if (!response.ok) throw new Error('Unable to verify access.')
    return await response.json() as User
  },
}
