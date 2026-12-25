export type User = { id: string; username: string; roles: string[] }
export type RealSession = {
  mode: 'real'
  accessToken: string
  expiresAtUtc?: string
  user: User
  setupStep?: 'password' | 'email'
  maskedEmail?: string
}
export type DemoSession = { mode: 'demo'; user: User }
export type Session = RealSession | DemoSession
export type LoginRequest =
  | { mode: 'real'; username: string; password: string }
  | { mode: 'demo'; username: string; password: string }

export interface AuthService {
  signIn(request: LoginRequest): Promise<Session>
  restoreAdminSession(expectedUsername: string, signal: AbortSignal): Promise<RealSession | null>
  verify(session: Session): Promise<User | null>
  logout(session: Session): Promise<void>
}

export type AuthFailureKind = 'authentication' | 'authorization' | 'service'

export class AuthServiceError extends Error {
  readonly kind: AuthFailureKind

  constructor(message: string, kind: AuthFailureKind) {
    super(message)
    this.name = 'AuthServiceError'
    this.kind = kind
  }
}
