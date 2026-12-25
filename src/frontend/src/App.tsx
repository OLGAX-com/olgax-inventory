import { WarehouseManagerPortal } from './modules/warehouse'
import { EmailVerificationContext } from './modules/shared/settings/emailVerificationContext'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from 'react'
import './App.css'
import AccountSecurityPage from './shared/auth/AccountSecurityPage'
import { createAccountSecurityService } from './services/passwordRecoveryService'

import { appMode } from './app/config'
import { authService } from './app/services'
import { DemoBanner } from './components/DemoBanner'
import { demoPassword, demoUsers } from './services/mock/data/demoUsers'
import { AuthServiceError, type Session } from './services/auth'
import { PurchasingModule, RealPurchasingModule } from './modules/purchasing'
import { AdminDashboard } from './modules/admin'
import { BranchManagerModule } from './modules/branch'
import { BranchStaffModule } from './modules/branch-staff'
import { WarehouseStaffModule } from './modules/warehouse-staff'
import { ChatSession } from './modules/shared/chat/ChatSession'
import { SupplierModule } from './modules/supplier'
const accountSecurity = createAccountSecurityService(appMode)
const isDemo = appMode === 'demo'
type Theme = 'light' | 'dark'

const asset = (name: string) => `/figma-assets/${name}`
const dashboardNames: Record<string, string> = {
  Admin: 'Admin Dashboard',
  BranchManager: 'Branch Manager Dashboard',
  BranchStaff: 'Branch Staff Dashboard',
  WarehouseManager: 'Warehouse Manager Dashboard',
  WarehouseStaff: 'Warehouse Staff Dashboard',
  PurchasingManager: 'Purchasing Manager Dashboard',
  Supplier: 'Supplier Dashboard',
}

function hasRestorableRealSession() {
  if (typeof window === 'undefined') return false
  try {
    return [
      'aurevix-admin-user',
      'aurevix-branch-user',
      'aurevix-warehouse-user',
      'aurevix-supplier-user',
      'aurevix-purchasing-user',
    ].some((key) => Boolean(sessionStorage.getItem(key)))
  } catch {
    return false
  }
}

function SettingsAccess({
  session,
  replace,
  end,
  children,
}: {
  session: Session | null
  replace: (next: Session, expected: Session) => void
  end: (expected: Session, reason: string) => void
  children: ReactElement
}) {
  const adapter = useMemo(
    () =>
      session &&
      accountSecurity.forSettings(
        session,
        (next) => replace(next, session),
        () => end(session, 'Session expired. Please sign in again.'),
      ),
    [session, replace, end],
  )
  return (
    <EmailVerificationContext.Provider value={adapter}>
      {children}
    </EmailVerificationContext.Provider>
  )
}

function App() {
  const [theme, setTheme] = useState<Theme>('light')
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [verification, setVerification] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [authInitialization, setAuthInitialization] = useState<'loading' | 'ready'>(() =>
    isDemo || !hasRestorableRealSession() ? 'ready' : 'loading',
  )
  const sessionRef = useRef<Session | null>(null)
  const logoutStarted = useRef(false)
  const loginStarted = useRef(false)

  // A tab stores only the username. The short-lived credential stays in an HttpOnly cookie.
  useEffect(() => {
    if (isDemo) return
    let expectedAdmin: string | null
    let expectedBranch: string | null
    let expectedWarehouse: string | null
    let expectedSupplier: string | null
    let expectedPurchasing: string | null
    try {
      expectedAdmin = sessionStorage.getItem('aurevix-admin-user')
      expectedBranch = sessionStorage.getItem('aurevix-branch-user')
      expectedSupplier = sessionStorage.getItem('aurevix-supplier-user')
      expectedWarehouse = sessionStorage.getItem('aurevix-warehouse-user')
      expectedPurchasing = sessionStorage.getItem('aurevix-purchasing-user')
    } catch {
      return
    }
    const target = expectedAdmin
      ? { kind: 'admin' as const, expected: expectedAdmin, key: 'aurevix-admin-user' }
      : expectedBranch
        ? {
            kind: 'other' as const,
            expected: expectedBranch,
            url: '/api/auth/branch-session',
            key: 'aurevix-branch-user',
          }
        : expectedWarehouse
          ? {
              kind: 'other' as const,
              expected: expectedWarehouse,
              url: '/api/auth/warehouse-session',
              key: 'aurevix-warehouse-user',
            }
          : expectedSupplier
            ? {
                kind: 'other' as const,
                expected: expectedSupplier,
                url: '/api/auth/supplier-session',
                key: 'aurevix-supplier-user',
              }
            : expectedPurchasing
              ? {
                  kind: 'other' as const,
                  expected: expectedPurchasing,
                  url: '/api/auth/purchasing-session',
                  key: 'aurevix-purchasing-user',
                }
              : null
    if (!target) {
      return
    }
    const controller = new AbortController()
    let active = true
    void (async () => {
      try {
        if (target.kind === 'admin') {
          const restored = await authService.restoreAdminSession(target.expected, controller.signal)
          if (!active || controller.signal.aborted || loginStarted.current || sessionRef.current)
            return
          if (!restored) {
            sessionStorage.removeItem(target.key)
            setNotice('Your Admin session expired. Please sign in again.')
            return
          }
          sessionRef.current = restored
          setSession(restored)
          return
        }
        // Another website cannot send this header, so it cannot use the saved cookie.
        const response = await fetch(target.url, {
          method: 'POST',
          headers: { 'X-Aurevix-Restore': '1' },
          signal: controller.signal,
        })
        if (!active || controller.signal.aborted || loginStarted.current || sessionRef.current)
          return
        if (!response.ok) {
          if (response.status === 401) {
            sessionStorage.removeItem(target.key)
            setNotice('Your session expired. Please sign in again.')
          } else setNotice('Unable to restore your session right now. Please sign in again.')
          return
        }
        const reply = await response.json()
        // Another tab may have changed the cookie to a different account. That account is not opened here.
        if (
          !active ||
          controller.signal.aborted ||
          loginStarted.current ||
          sessionRef.current ||
          reply.user?.username !== target.expected ||
          !reply.accessToken
        )
          return
        const restored: Session = {
          mode: 'real',
          accessToken: reply.accessToken,
          expiresAtUtc: reply.expiresAtUtc,
          user: reply.user,
        }
        sessionRef.current = restored
        setSession(restored)
      } catch (error) {
        if (!active || controller.signal.aborted) return
        if (
          target.kind === 'admin' &&
          error instanceof AuthServiceError &&
          error.kind !== 'service'
        ) {
          sessionStorage.removeItem(target.key)
        }
        setNotice(
          error instanceof Error
            ? error.message
            : 'Unable to restore your session. Please sign in again.',
        )
      } finally {
        if (active) setAuthInitialization('ready')
      }
    })()
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  const acceptSession = useCallback((nextSession: Session, expectedSession?: Session) => {
    // A late verification response must never restore a logged-out or different account.
    if (expectedSession && sessionRef.current !== expectedSession) return
    logoutStarted.current = false
    try {
      const role =
        nextSession.mode === 'real' && !nextSession.setupStep && nextSession.user.roles.length === 1
          ? nextSession.user.roles[0]
          : undefined
      if (
        nextSession.mode === 'real' &&
        !nextSession.setupStep &&
        nextSession.user.roles.includes('Admin')
      )
        sessionStorage.setItem('aurevix-admin-user', nextSession.user.username)
      else sessionStorage.removeItem('aurevix-admin-user')
      if (role === 'Supplier')
        sessionStorage.setItem('aurevix-supplier-user', nextSession.user.username)
      else sessionStorage.removeItem('aurevix-supplier-user')
      if (role === 'PurchasingManager')
        sessionStorage.setItem('aurevix-purchasing-user', nextSession.user.username)
      else sessionStorage.removeItem('aurevix-purchasing-user')
      if (role && ['BranchStaff', 'BranchManager'].includes(role)) {
        sessionStorage.setItem('aurevix-branch-user', nextSession.user.username)
        sessionStorage.removeItem('aurevix-warehouse-user')
      } else if (role && ['WarehouseStaff', 'WarehouseManager'].includes(role)) {
        sessionStorage.setItem('aurevix-warehouse-user', nextSession.user.username)
        sessionStorage.removeItem('aurevix-branch-user')
      } else {
        sessionStorage.removeItem('aurevix-branch-user')
        sessionStorage.removeItem('aurevix-warehouse-user')
      }
    } catch {
      /* Storage is optional. */
    }
    setPassword('')
    setShowPassword(false)
    sessionRef.current = nextSession
    setSession(nextSession)
  }, [])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading || loginStarted.current) return
    loginStarted.current = true
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const nextSession = await authService.signIn(
        isDemo ? { mode: 'demo', username, password } : { mode: 'real', username, password },
      )
      acceptSession(nextSession)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed. Please try again.')
    } finally {
      loginStarted.current = false
      setLoading(false)
    }
  }

  const verifyAccess = useCallback(async () => {
    if (!session) return
    try {
      const user = await authService.verify(session)
      if (sessionRef.current !== session) return
      if (!user) {
        sessionRef.current = null
        setSession(null)
        setVerification('')
        setError('Session expired. Please sign in again.')
        return
      }
      setVerification(
        `${session.mode === 'demo' ? 'Simulated session' : 'Verified'}: ${user.username} (${user.roles.join(', ')})`,
      )
    } catch (err) {
      if (sessionRef.current !== session) return
      if (err instanceof AuthServiceError && err.kind !== 'service') {
        sessionRef.current = null
        setSession(null)
        setVerification('')
        setError(err.message)
        return
      }
      setVerification('Could not reach the API.')
    }
  }, [session])

  async function signOut() {
    if (!session || sessionRef.current !== session || logoutStarted.current) return
    try {
      sessionStorage.removeItem('aurevix-branch-user')
      sessionStorage.removeItem('aurevix-warehouse-user')
      sessionStorage.removeItem('aurevix-supplier-user')
      sessionStorage.removeItem('aurevix-purchasing-user')
      sessionStorage.removeItem('aurevix-admin-user')
    } catch {
      /* Storage is optional. */
    }
    logoutStarted.current = true
    const currentSession = session
    sessionRef.current = null
    setSession(null)
    setVerification('')
    setError('')
    setNotice('')
    try {
      await authService.logout(currentSession)
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'The local session ended, but the server could not confirm revocation.',
      )
    }
  }

  const endSessionLocally = useCallback((expectedSession: Session, reason = '') => {
    if (sessionRef.current !== expectedSession) return
    try {
      sessionStorage.removeItem('aurevix-branch-user')
      sessionStorage.removeItem('aurevix-warehouse-user')
      sessionStorage.removeItem('aurevix-supplier-user')
      sessionStorage.removeItem('aurevix-purchasing-user')
      sessionStorage.removeItem('aurevix-admin-user')
    } catch {
      /* Storage is optional. */
    }
    sessionRef.current = null
    setSession(null)
    if (location.hash.startsWith('#/admin/'))
      history.replaceState(null, '', location.pathname + location.search)
    setVerification('')
    setError(reason)
    setNotice('')
    logoutStarted.current = false
  }, [])

  useEffect(() => {
    if (!session || session.mode !== 'real') return
    let checking = false
    const expiresAtMs = session.expiresAtUtc ? Date.parse(session.expiresAtUtc) : Number.NaN
    const expiryTimer = Number.isFinite(expiresAtMs)
      ? window.setTimeout(
          () => {
            void verifyAccess()
          },
          Math.max(0, expiresAtMs - Date.now()),
        )
      : undefined
    const revalidate = () => {
      if (session.setupStep || document.visibilityState !== 'visible' || checking) return
      checking = true
      void verifyAccess().finally(() => {
        checking = false
      })
    }
    window.addEventListener('focus', revalidate)
    document.addEventListener('visibilitychange', revalidate)
    return () => {
      window.clearTimeout(expiryTimer)
      window.removeEventListener('focus', revalidate)
      document.removeEventListener('visibilitychange', revalidate)
    }
  }, [session, verifyAccess])

  const withChat = (dashboard: ReactElement) =>
    session?.mode === 'real' ? <ChatSession session={session}>{dashboard}</ChatSession> : dashboard

  const withSettings = (dashboard: ReactElement) =>
    withChat(
      <SettingsAccess session={session} replace={acceptSession} end={endSessionLocally}>
        {dashboard}
      </SettingsAccess>,
    )

  if (authInitialization === 'loading') {
    return (
      <main className={`aurevix-auth aurevix-auth--${theme}`} aria-busy="true">
        <div className="aurevix-session-restore">
          <p role="status">Restoring your secure session…</p>
        </div>
      </main>
    )
  }

  if (session?.mode === 'real' && session.setupStep) {
    return (
      <AccountSecurityPage
        key={session.setupStep}
        theme={theme}
        onThemeChange={setTheme}
        service={accountSecurity}
        session={session}
        onBack={() => void signOut()}
        onSession={(next) => acceptSession(next, session)}
      />
    )
  }

  if (!session && forgotPasswordOpen) {
    return (
      <AccountSecurityPage
        service={accountSecurity}
        theme={theme}
        onThemeChange={setTheme}
        onBack={() => setForgotPasswordOpen(false)}
      />
    )
  }

  if (session?.mode === 'demo' && session.user.roles.includes('PurchasingManager')) {
    return (
      <PurchasingModule
        session={session}
        theme={theme}
        onThemeChange={setTheme}
        onLogout={() => {
          void signOut()
        }}
      />
    )
  }

  if (session && session.user.roles.includes('Admin')) {
    return withSettings(
      <AdminDashboard
        session={session}
        theme={theme}
        onThemeChange={setTheme}
        onLogout={() => {
          void signOut()
        }}
        onSessionEnded={endSessionLocally}
      />,
    )
  }

  if (session?.mode === 'real' && session.user.roles.includes('PurchasingManager')) {
    return withSettings(
      <RealPurchasingModule
        session={session}
        theme={theme}
        onThemeChange={setTheme}
        onLogout={() => {
          void signOut()
        }}
        onExpired={() => {
          endSessionLocally(session)
          setNotice('Your session expired. Please sign in again.')
        }}
        onPasswordChanged={() => {
          endSessionLocally(session)
          setNotice('Password changed. Sign in with your new password.')
        }}
      />,
    )
  }

  if (session && session.user.roles.includes('BranchManager')) {
    return withSettings(
      <BranchManagerModule
        session={session}
        theme={theme}
        onThemeChange={setTheme}
        onLogout={() => void signOut()}
        onExpired={() => endSessionLocally(session)}
        onPasswordChanged={() => {
          endSessionLocally(session)
          setNotice('Password changed. Sign in with your new password.')
        }}
      />,
    )
  }
  if (session && session.user.roles.includes('BranchStaff')) {
    return withSettings(
      <BranchStaffModule
        session={session}
        theme={theme}
        onThemeChange={setTheme}
        onLogout={() => void signOut()}
        onExpired={() => endSessionLocally(session)}
        onPasswordChanged={() => {
          endSessionLocally(session)
          setNotice('Password changed. Sign in with your new password.')
        }}
      />,
    )
  }

  // Warehouse Staff operates in both demo and real PostgreSQL modes.
  if (session && session.user.roles.includes('WarehouseStaff')) {
    return withSettings(
      <WarehouseStaffModule
        key={session.user.id}
        session={session}
        theme={theme}
        onThemeChange={setTheme}
        onLogout={() => {
          void signOut()
        }}
        onExpired={() => endSessionLocally(session, 'Session expired. Please sign in again.')}
        onPasswordChanged={() => {
          endSessionLocally(session)
          setNotice('Password changed. Sign in with your new password.')
        }}
      />,
    )
  }

  if (session?.mode === 'real' && session.user.roles.includes('Supplier')) {
    return withSettings(
      <SupplierModule
        key={session.user.id}
        session={session}
        theme={theme}
        onThemeChange={setTheme}
        onLogout={() => void signOut()}
        onExpired={() => endSessionLocally(session, 'Session expired. Please sign in again.')}
        onPasswordChanged={() => {
          endSessionLocally(session)
          setNotice('Password changed. Sign in with your new password.')
        }}
      />,
    )
  }
  if (session?.mode === 'demo' && session.user.roles.includes('Supplier')) {
    return (
      <SupplierModule
        session={session}
        theme={theme}
        onThemeChange={setTheme}
        onLogout={() => {
          void signOut()
        }}
      />
    )
  }

  // Warehouse Manager Portal operates in both demo and real PostgreSQL modes.
  if (session !== null && session.user.roles.includes('WarehouseManager')) {
    return withSettings(
      <WarehouseManagerPortal
        key={session.user.id}
        session={session}
        theme={theme}
        onThemeChange={setTheme}
        onLogout={() => {
          void signOut()
        }}
        onExpired={() => endSessionLocally(session, 'Session expired. Please sign in again.')}
        onPasswordChanged={() => {
          endSessionLocally(session)
          setNotice('Password changed. Sign in with your new password.')
        }}
      />,
    )
  }

  if (session) {
    const dashboardName =
      session.user.roles.map((role) => dashboardNames[role]).find(Boolean) || 'Dashboard'

    return (
      <main className="aurevix-dashboard">
        {isDemo && <DemoBanner />}
        <header className="aurevix-dashboard-header">
          <strong>AUREVIX</strong>
          <button
            type="button"
            onClick={() => {
              void signOut()
            }}
          >
            Logout
          </button>
        </header>
        <section className="aurevix-dashboard-content">
          <p className="aurevix-success">{isDemo ? 'Demo role selected' : 'Login Successful'}</p>
          <h1>{dashboardName}</h1>
          <p>
            Welcome back, <strong>{session.user.username}</strong>!
          </p>
          <div className="aurevix-profile-card">
            <h2>Your Account</h2>
            <p>Username: {session.user.username}</p>
            <p>Roles: {session.user.roles.join(', ')}</p>
            <button type="button" onClick={verifyAccess}>
              {isDemo ? 'View demo session' : 'Verify API Access'}
            </button>
            {verification && <p role="status">{verification}</p>}
          </div>
          <p className="aurevix-demo-note">Dashboard modules will be added next.</p>
        </section>
      </main>
    )
  }

  return (
    <main className={`aurevix-auth aurevix-auth--${theme}`}>
      <aside className="aurevix-brand-panel" aria-label="AUREVIX introduction">
        <div className="aurevix-brand-identity">
          <img className="aurevix-logo" src={asset('aurevix-logo.png')} alt="AUREVIX logo" />
          <span>AUREVIX</span>
        </div>

        <div className="aurevix-brand-copy">
          <h1>
            One connected view
            <br />
            across every branch.
          </h1>
          <p>
            Inventory, purchasing, suppliers and
            <br className="wide-only" /> warehouse operations working together.
          </p>
        </div>

        <img
          className="aurevix-shield-art"
          src={asset('security-illustration.svg')}
          alt="Protected workspace illustration"
        />

        <div className="aurevix-feature-area">
          <div className="aurevix-feature-caption">Protected workspace</div>
          <div className="aurevix-feature-list">
            <div className="aurevix-feature">
              <img
                src={asset(theme === 'dark' ? 'login-dark-package.svg' : 'package.svg')}
                alt=""
                aria-hidden="true"
              />
              <span>Central product catalog</span>
            </div>
            <div className="aurevix-feature">
              <img
                src={asset(theme === 'dark' ? 'login-dark-building.svg' : 'building.svg')}
                alt=""
                aria-hidden="true"
              />
              <span>Multi-branch visibility</span>
            </div>
            <div className="aurevix-feature">
              <img
                src={asset(theme === 'dark' ? 'login-dark-shield.svg' : 'shield.svg')}
                alt=""
                aria-hidden="true"
              />
              <span>Role-based access</span>
            </div>
          </div>
        </div>
      </aside>

      <section className="aurevix-auth-workspace" aria-label="Sign in">
        {isDemo && (
          <aside className="aurevix-login-demo-info" aria-label="Demo authentication notice">
            <strong>Demo Mode</strong> - simulated authentication, not a security mechanism.
            <details>
              <summary>Fictional demo accounts</summary>
              <div className="aurevix-demo-popover">
                <p>
                  Public demo password: <code>{demoPassword}</code>. Never use it for a real
                  account.
                </p>
                <ul>
                  {demoUsers.map(({ role, label, username }) => (
                    <li key={role}>
                      <code>{username}</code> — {label}
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          </aside>
        )}
        <div className="aurevix-auth-card">
          <span className="aurevix-security-badge">
            <span className="aurevix-desktop-badge">{'\u2726'} AUREVIX </span>SECURE ACCESS
          </span>
          <h2>Welcome back</h2>
          <p className="aurevix-auth-subtitle">Sign in securely to your AUREVIX workspace</p>

          <form className="aurevix-auth-form" onSubmit={signIn}>
            <div className="aurevix-form-field">
              <label htmlFor="username">
                <img
                  src={asset(theme === 'dark' ? 'login-dark-user.svg' : 'login-user.svg')}
                  alt=""
                  aria-hidden="true"
                />
                Username
              </label>
              <input
                id="username"
                type="text"
                autoComplete="username"
                placeholder="Enter your username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="aurevix-form-field aurevix-password-field">
              <label htmlFor="password">
                <img
                  src={asset(theme === 'dark' ? 'login-dark-lock.svg' : 'login-lock.svg')}
                  alt=""
                  aria-hidden="true"
                />
                Password
              </label>
              <div className="aurevix-password-box">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  disabled={loading}
                />
                <button
                  type="button"
                  className="aurevix-reveal-password"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  <img src={asset('login-eye.svg')} alt="" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="aurevix-form-links">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setPassword('')
                  setError('')
                  setForgotPasswordOpen(true)
                }}
              >
                Forgot Password?
              </button>
            </div>

            {error && (
              <p className="aurevix-form-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="aurevix-form-notice" role="status">
                {notice}
              </p>
            )}

            <button className="aurevix-signin-button" type="submit" disabled={loading}>
              <span>{loading ? 'Signing in...' : 'Sign in'}</span>
              <img
                src={asset(theme === 'dark' ? 'login-dark-arrow.svg' : 'arrow.svg')}
                alt=""
                aria-hidden="true"
              />
            </button>
          </form>

          <p className="aurevix-trust-note">
            <span className="aurevix-desktop-trust">
              {'\uD83D\uDD12'} Protected sign-in for authorized team members.
            </span>
            <span className="aurevix-mobile-trust">Use an authorized AUREVIX account</span>
          </p>
        </div>

        <aside className="aurevix-mobile-safety">
          <h2>
            <img src={asset('login-mobile-shield.svg')} alt="" />
            Account security
          </h2>
          <p>Password policies and access restrictions</p>
          <p>Protect your account with a strong password.</p>
        </aside>
        <p className="aurevix-auth-footer">AUREVIX {'\u00b7'} Secure administration workspace</p>
        <button
          className="aurevix-theme-switch"
          type="button"
          onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
        >
          {theme === 'light' ? '◐ Dark preview' : '☀ Light preview'}
        </button>
      </section>
    </main>
  )
}

export default App
