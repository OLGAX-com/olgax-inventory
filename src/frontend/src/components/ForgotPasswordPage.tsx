import { useEffect, useRef, useState, type FormEvent } from 'react'
import './forgot-password.css'

type Theme = 'light' | 'dark'

type ForgotPasswordPageProps = {
  theme: Theme
  onThemeChange: (next: Theme) => void
  onBack: () => void
}

const asset = (name: string) => `/figma-assets/${name}`

export default function ForgotPasswordPage({ theme, onThemeChange, onBack }: ForgotPasswordPageProps) {
  const [email, setEmail] = useState('')
  const [showConfirmation, setShowConfirmation] = useState(false)
  const emailInputRef = useRef<HTMLInputElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => { emailInputRef.current?.focus() }, [])
  useEffect(() => {
    if (showConfirmation) closeButtonRef.current?.focus()
  }, [showConfirmation])
  useEffect(() => {
    if (!showConfirmation) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowConfirmation(false)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [showConfirmation])

  function requestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!emailInputRef.current?.checkValidity()) {
      emailInputRef.current?.reportValidity()
      return
    }
    // UI demonstration only. Never claim an email has been sent or change credentials.
    setShowConfirmation(true)
  }

  return (
    <main className={`aurevix-auth aurevix-auth--${theme} av-recovery`}>
      <aside className="aurevix-brand-panel av-recovery-brand" aria-label="AUREVIX account recovery">
        <div className="aurevix-brand-identity">
          <img className="aurevix-logo" src={asset('aurevix-logo.png')} alt="AUREVIX logo" />
          <span>AUREVIX</span>
        </div>
        <div className="av-recovery-brand-content">
          <span className="av-recovery-kicker">ACCOUNT RECOVERY</span>
          <h1>Restore your access<br />safely and securely.</h1>
          <p>A connected inventory platform for<br className="av-recovery-desktop-break" /> all your branches and warehouses.</p>
        </div>
        <img className="av-recovery-shield" src={asset('security-illustration.svg')} alt="Illustration of protected access" />
        <span className="av-recovery-caption">Secure account recovery</span>
      </aside>

      <section className="aurevix-auth-workspace av-recovery-workspace" aria-label="Reset your password">
        <div className="av-recovery-card">
          <span className="aurevix-security-badge">✦&nbsp; AUREVIX SECURE ACCESS</span>
          <h2>Reset your password</h2>
          <p className="av-recovery-subtitle">Enter your registered work email address.</p>

          <form className="av-recovery-form" onSubmit={requestReset}>
            <label htmlFor="av-recovery-email">✉&nbsp; Work email</label>
            <input
              ref={emailInputRef}
              type="email"
              id="av-recovery-email"
              name="email"
              autoComplete="email"
              placeholder="you@company.example"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              maxLength={254}
            />
            <button type="submit" className="av-recovery-primary">
              <span>Send reset link</span><span aria-hidden="true">→</span>
            </button>
          </form>

          <button type="button" className="av-recovery-back" onClick={onBack}>
            Back to sign in&nbsp; →
          </button>
          <div className="av-recovery-note">🔒&nbsp; Reset instructions are sent only to registered accounts.</div>
        </div>
        <button
          type="button"
          className="aurevix-theme-switch"
          onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}
        >
          {theme === 'light' ? '◐ Dark preview' : '☀ Light preview'}
        </button>
      </section>

      {showConfirmation && (
        <div className="av-recovery-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowConfirmation(false)
        }}>
          <div className="av-recovery-modal" role="dialog" aria-modal="true" aria-labelledby="av-recovery-dialog-title" aria-describedby="av-recovery-dialog-description">
            <div className="av-recovery-modal-head">
              <span className="av-recovery-modal-icon" aria-hidden="true">✓</span>
              <span className="av-recovery-modal-state">DEMO PREVIEW</span>
            </div>
            <h3 id="av-recovery-dialog-title">Reset request preview</h3>
            <p id="av-recovery-dialog-description">
              Your email has been entered for a password reset. This is a UI demo — no reset link was emailed and your password has not changed.
            </p>
            <button ref={closeButtonRef} type="button" className="av-recovery-primary" onClick={() => {
              setShowConfirmation(false)
              onBack()
            }}>Back to sign in</button>
          </div>
        </div>
      )}
    </main>
  )
}
