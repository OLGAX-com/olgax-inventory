import type { AuthService } from '../auth.ts'
import { demoUsers } from './data/demoUsers.ts'

export const mockAuthService: AuthService = {
  async signIn(request) {
    if (request.mode !== 'demo') throw new Error('Demo login requires fictional credentials.')
    const identity = demoUsers.find(
      ({ username, password }) =>
        username === request.username.trim() && password === request.password,
    )
    if (!identity) throw new Error('Invalid demo username or password.')
    return {
      mode: 'demo',
      user: { id: `demo-${identity.role}`, username: identity.username, roles: [identity.role] },
    }
  },
  async restoreAdminSession() {
    return null
  },
  async verify(session) {
    if (session.mode !== 'demo') throw new Error('A demo session is required.')
    return session.user
  },
  async logout(session) {
    if (session.mode !== 'demo') throw new Error('A demo session is required.')
  },
}
