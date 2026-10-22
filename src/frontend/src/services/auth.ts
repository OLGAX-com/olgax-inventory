export type User = { id: string; username: string; roles: string[] }
export type RealSession = { mode: 'real'; accessToken: string; user: User }
export type DemoSession = { mode: 'demo'; user: User }
export type Session = RealSession | DemoSession
export type LoginRequest =
  | { mode: 'real'; username: string; password: string }
  | { mode: 'demo'; username: string; password: string }

export interface AuthService {
  signIn(request: LoginRequest): Promise<Session>
  verify(session: Session): Promise<User | null>
}
