import { useState, type FormEvent } from 'react'
import './App.css'

type User = { id: string; username: string; roles: string[] }
type LoginReply = { accessToken?: string; message?: string }
type Session = { accessToken: string; user: User }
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

function App() {
  const [theme, setTheme] = useState<Theme>('light')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [verification, setVerification] = useState('')
  const [session, setSession] = useState<Session | null>(null)

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      })
      const reply: LoginReply = await response.json()
      if (!response.ok) {
        setError(reply.message || 'Invalid username or password.')
        return
      }
      if (!reply.accessToken) throw new Error('The login response did not contain an access token.')

      // Verify the JWT with the protected API before showing a dashboard.
      const profileResponse = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${reply.accessToken}` },
      })
      if (!profileResponse.ok) throw new Error('Could not verify the login session.')
      const user: User = await profileResponse.json()
      setPassword('')
      setSession({ accessToken: reply.accessToken, user })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function verifyAccess() {
    if (!session) return
    try {
      const response = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      })
      if (response.status === 401) {
        setSession(null)
        setVerification('')
        setError('Session expired. Please sign in again.')
        return
      }
      if (!response.ok) throw new Error('Unable to verify access.')
      const user: User = await response.json()
      setVerification(`Verified: ${user.username} (${user.roles.join(', ')})`)
    } catch {
      setVerification('Could not reach the API.')
    }
  }

  if (session) {
    const dashboardName = session.user.roles
      .map((role) => dashboardNames[role])
      .find(Boolean) || 'Dashboard'

    return (
      <main className="aurevix-dashboard">
        <header className="aurevix-dashboard-header">
          <strong>AUREVIX</strong>
          <button type="button" onClick={() => {
            setSession(null)
            setVerification('')
            setError('')
          }}>Logout</button>
        </header>
        <section className="aurevix-dashboard-content">
          <p className="aurevix-success">Login Successful</p>
          <h1>{dashboardName}</h1>
          <p>Welcome back, <strong>{session.user.username}</strong>!</p>
          <div className="aurevix-profile-card">
            <h2>Your Account</h2>
            <p>Username: {session.user.username}</p>
            <p>Roles: {session.user.roles.join(', ')}</p>
            <button type="button" onClick={verifyAccess}>Verify API Access</button>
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
          <h1>One connected view<br />across every branch.</h1>
          <p>Inventory, purchasing, suppliers and<br className="wide-only" /> warehouse operations working together.</p>
        </div>

        <img className="aurevix-shield-art" src={asset('security-illustration.svg')} alt="Protected workspace illustration" />

        <div className="aurevix-feature-area">
          <div className="aurevix-feature-caption">Protected workspace</div>
          <div className="aurevix-feature-list">
            <div className="aurevix-feature">
              <img src={asset('package.svg')} alt="" aria-hidden="true" />
              <span>Central product catalog</span>
            </div>
            <div className="aurevix-feature">
              <img src={asset('building.svg')} alt="" aria-hidden="true" />
              <span>Multi-branch visibility</span>
            </div>
            <div className="aurevix-feature">
              <img src={asset('shield.svg')} alt="" aria-hidden="true" />
              <span>Role-based access</span>
            </div>
          </div>
        </div>
      </aside>

      <section className="aurevix-auth-workspace" aria-label="Sign in">
        <div className="aurevix-auth-card">
          <span className="aurevix-security-badge">✦ &nbsp; AUREVIX SECURE ACCESS</span>
          <h2>Welcome back</h2>
          <p className="aurevix-auth-subtitle">Sign in securely to your AUREVIX workspace</p>

          <form className="aurevix-auth-form" onSubmit={signIn}>
            <div className="aurevix-form-field">
              <label htmlFor="username">
                <img src={asset('user.svg')} alt="" aria-hidden="true" />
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
                <img src={asset('lock.svg')} alt="" aria-hidden="true" />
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
                  <img src={asset('eye.svg')} alt="" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="aurevix-form-links">
              <button type="button" onClick={() => {
                setError('')
                setNotice('Password reset is not yet available. Please contact your system administrator.')
              }}>Forgot password?</button>
            </div>

            {error && <p className="aurevix-form-error" role="alert">{error}</p>}
            {notice && <p className="aurevix-form-notice" role="status">{notice}</p>}

            <button className="aurevix-signin-button" type="submit" disabled={loading}>
              <span>{loading ? 'Signing in…' : 'Sign in'}</span>
              <img src={asset('arrow.svg')} alt="" aria-hidden="true" />
            </button>
          </form>

          <p className="aurevix-trust-note">🔒 &nbsp; Protected sign-in for authorized team members.</p>
        </div>

        <p className="aurevix-auth-footer">AUREVIX · Secure administration workspace</p>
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
