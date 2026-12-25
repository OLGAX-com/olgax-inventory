import { useState, type FormEvent } from 'react'
import { demoPassword, demoUsers } from '../services/mock/data/demoUsers'
import type { DashboardTheme } from '../layouts/DashboardLayout'
import { appMode } from './config'

const isDemo = appMode === 'demo'
const asset = (name: string) => `/figma-assets/${name}`

const brandFeatures = [
  { icon: 'package', text: 'Central product catalog' },
  { icon: 'building', text: 'Multi-branch visibility' },
  { icon: 'shield', text: 'Role-based access' },
]

type LoginPageProps = {
  theme: DashboardTheme
  onThemeChange: (theme: DashboardTheme) => void
  username: string
  onUsernameChange: (username: string) => void
  signingIn: boolean
  error: string
  notice: string
  onSignIn: (username: string, password: string) => Promise<void>
  onForgotPassword: () => void
}

function ThemedIcon({
  theme,
  light,
  dark,
}: {
  theme: DashboardTheme
  light: string
  dark: string
}) {
  return <img src={asset(theme === 'dark' ? dark : light)} alt="" aria-hidden="true" />
}

function BrandPanel({ theme }: { theme: DashboardTheme }) {
  return (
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
          {brandFeatures.map(({ icon, text }) => (
            <div key={icon} className="aurevix-feature">
              <ThemedIcon theme={theme} light={`${icon}.svg`} dark={`login-dark-${icon}.svg`} />
              <span>{text}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  )
}

/** Lists the public sample accounts. It is shown only in Demo mode. */
function DemoAccounts() {
  return (
    <aside className="aurevix-login-demo-info" aria-label="Demo authentication notice">
      <strong>Demo Mode</strong> - simulated authentication, not a security mechanism.
      <details>
        <summary>Fictional demo accounts</summary>
        <div className="aurevix-demo-popover">
          <p>
            Public demo password: <code>{demoPassword}</code>. Never use it for a real account.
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
  )
}

export function LoginPage({
  theme,
  onThemeChange,
  username,
  onUsernameChange,
  signingIn,
  error,
  notice,
  onSignIn,
  onForgotPassword,
}: LoginPageProps) {
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void onSignIn(username, password)
  }

  return (
    <main className={`aurevix-auth aurevix-auth--${theme}`}>
      <BrandPanel theme={theme} />

      <section className="aurevix-auth-workspace" aria-label="Sign in">
        {isDemo && <DemoAccounts />}
        <div className="aurevix-auth-card">
          <span className="aurevix-security-badge">
            <span className="aurevix-desktop-badge">{'\u2726'} AUREVIX </span>SECURE ACCESS
          </span>
          <h2>Welcome back</h2>
          <p className="aurevix-auth-subtitle">Sign in securely to your AUREVIX workspace</p>

          <form className="aurevix-auth-form" onSubmit={submit}>
            <div className="aurevix-form-field">
              <label htmlFor="username">
                <ThemedIcon theme={theme} light="login-user.svg" dark="login-dark-user.svg" />
                Username
              </label>
              <input
                id="username"
                type="text"
                autoComplete="username"
                placeholder="Enter your username"
                value={username}
                onChange={(event) => onUsernameChange(event.target.value)}
                required
                disabled={signingIn}
              />
            </div>

            <div className="aurevix-form-field aurevix-password-field">
              <label htmlFor="password">
                <ThemedIcon theme={theme} light="login-lock.svg" dark="login-dark-lock.svg" />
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
                  disabled={signingIn}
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
              <button type="button" disabled={signingIn} onClick={onForgotPassword}>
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

            <button className="aurevix-signin-button" type="submit" disabled={signingIn}>
              <span>{signingIn ? 'Signing in...' : 'Sign in'}</span>
              <ThemedIcon theme={theme} light="arrow.svg" dark="login-dark-arrow.svg" />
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
          onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}
        >
          {theme === 'light' ? '◐ Dark preview' : '☀ Light preview'}
        </button>
      </section>
    </main>
  )
}
