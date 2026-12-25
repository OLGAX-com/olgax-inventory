import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AuthServiceError, type RealSession } from '../../services/auth'
import {
  resetSuccess,
  recoveryHelp,
  unavailableEmail,
  type createAccountSecurityService,
} from '../../services/passwordRecoveryService'
import { PasswordStrengthIndicator } from './PasswordStrengthIndicator'
import { OtpInput, PasswordField } from './PasswordFields'
import { passwordConfirmationError, passwordRules } from './passwordPolicy'
import '../../components/forgot-password.css'

type Theme = 'light' | 'dark'
type Props = {
  theme: Theme
  onThemeChange: (next: Theme) => void
  onBack: () => void
  service: ReturnType<typeof createAccountSecurityService>
} & (
  | { session: RealSession; onSession: (session: RealSession) => void }
  | { session?: undefined; onSession?: never }
)

export default function AccountSecurityPage({
  theme,
  onThemeChange,
  onBack,
  service,
  session,
  onSession,
}: Props) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [currentPassword, setCurrent] = useState('')
  const [newPassword, setPassword] = useState('')
  const [confirmPassword, setConfirm] = useState('')
  const [sent, setSent] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [lastAddress, setLastAddress] = useState('')
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const temporary = session?.setupStep === 'password'
  const needsPassword = temporary || (sent && !session)
  const coolingDown = seconds > 0 && lastAddress === email.trim().toLowerCase()
  const unavailable = session?.setupStep === 'email' && !session.maskedEmail
  const title = success
    ? 'Password changed'
    : temporary
      ? 'Change your temporary password'
      : session
        ? 'Verify your work email'
        : sent
          ? 'Choose a new password'
          : 'Reset your password'

  useEffect(() => {
    heading.current?.focus()
  }, [title, sent])
  useEffect(() => {
    if (seconds === 0) return
    const timer = window.setTimeout(() => setSeconds(seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [seconds])

  async function submit(event: FormEvent, resend = false) {
    event.preventDefault()
    if (pending.current || ((!sent || resend) && coolingDown)) return
    setError('')
    if (needsPassword && !resend) {
      const problem = passwordConfirmationError(newPassword, confirmPassword)
      if (problem) return setError(problem)
      if (temporary && currentPassword === newPassword)
        return setError('Choose a different password.')
      if (!passwordRules.every((rule) => rule.test(newPassword)))
        return setError('Meet all five password requirements.')
    }
    pending.current = true
    setBusy(true)
    try {
      const address = email.trim()
      if (session && temporary) {
        onSession(
          await service.changeTemporary(session, { currentPassword, newPassword, confirmPassword }),
        )
      } else if (!sent || resend) {
        setSeconds(await service.request(address, session))
        setLastAddress(address.toLowerCase())
        setCode('')
        setSent(true)
      } else if (session) {
        onSession(await service.verify(session, { email: address, code }))
      } else {
        await service.reset({ email: address, code, newPassword, confirmPassword })
        setPassword('')
        setConfirm('')
        setCode('')
        setEmail('')
        setSuccess(true)
      }
    } catch (cause) {
      setError(
        cause instanceof AuthServiceError
          ? cause.message
          : 'Unable to complete this step. Please try again.',
      )
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <main className={`aurevix-auth aurevix-auth--${theme} av-recovery av-account-security`}>
      <aside className="aurevix-brand-panel av-recovery-brand">
        <div className="aurevix-brand-identity">
          <img className="aurevix-logo" src="/figma-assets/aurevix-logo.png" alt="" />
          <span>AUREVIX</span>
        </div>
        <div className="av-recovery-brand-content">
          <span className="av-recovery-kicker">
            {session ? 'ACCOUNT SETUP' : 'ACCOUNT RECOVERY'}
          </span>
          <h1>{session ? 'Secure your account.' : 'Restore your access.'}</h1>
          <p>
            {session
              ? 'Set a personal password and verify your work email to open your workspace.'
              : 'Use your verified work email to reset your password.'}
          </p>
          <img
            className="av-recovery-shield"
            src="/figma-assets/security-illustration.svg"
            alt=""
          />
        </div>
      </aside>
      <section className="aurevix-auth-workspace av-recovery-workspace">
        <div className="av-recovery-card">
          <div className="av-security-toolbar">
            <span className="aurevix-security-badge">
              {session ? `STEP ${temporary ? 1 : 2} OF 2` : 'ACCOUNT RECOVERY'}
            </span>
            <button
              type="button"
              onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}
            >
              {theme === 'light' ? 'Dark' : 'Light'} mode
            </button>
          </div>
          <h2 ref={heading} tabIndex={-1}>
            {title}
          </h2>
          {service.mode === 'demo' ? (
            <p className="av-recovery-subtitle">
              Password recovery is unavailable in Demo mode. No real email or password is changed.
            </p>
          ) : success ? (
            <p role="status" className="av-recovery-subtitle">
              {resetSuccess}
            </p>
          ) : unavailable ? (
            <p role="alert">{unavailableEmail}</p>
          ) : (
            <>
              <p className="av-recovery-subtitle" role="status">
                {temporary
                  ? 'Enter your temporary password and choose a new one.'
                  : sent
                    ? `${session ? 'Check your registered email.' : 'If your account is eligible, check your email.'} The code expires in 10 minutes.`
                    : session
                      ? `Confirm the address registered by your administrator, ${session.maskedEmail}.`
                      : 'Enter your registered work email address.'}
              </p>
              {!session && <p className="av-email-help">{recoveryHelp}</p>}
              <form className="av-recovery-form" onSubmit={submit} aria-busy={busy}>
                <fieldset disabled={busy}>
                  {temporary ? (
                    <PasswordField
                      current
                      label="Current temporary password"
                      value={currentPassword}
                      onChange={setCurrent}
                    />
                  ) : !sent ? (
                    <div>
                      <label htmlFor="registered-email">Registered email address</label>
                      <input
                        id="registered-email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    </div>
                  ) : (
                    <>
                      <OtpInput value={code} onChange={setCode} />
                      <div className="av-code-actions">
                        <button
                          type="button"
                          disabled={coolingDown}
                          onClick={(event) => void submit(event, true)}
                        >
                          {seconds ? `Resend in ${seconds}s` : 'Resend code'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSent(false)
                            setCode('')
                            setError('')
                            setPassword('')
                            setConfirm('')
                          }}
                        >
                          Re-enter email
                        </button>
                      </div>
                    </>
                  )}
                  {session && !temporary && !sent && (
                    <small className="av-email-help">
                      If you cannot access this address, contact your administrator.
                    </small>
                  )}
                  {needsPassword && (
                    <>
                      <PasswordField
                        label="New password"
                        value={newPassword}
                        onChange={setPassword}
                      />
                      <PasswordStrengthIndicator value={newPassword} />
                      <PasswordField
                        label="Confirm new password"
                        value={confirmPassword}
                        onChange={setConfirm}
                      />
                    </>
                  )}
                  {error && (
                    <p className="aurevix-form-error" role="alert">
                      {error}
                    </p>
                  )}
                  <button
                    className="av-recovery-primary"
                    type="submit"
                    disabled={busy || (!sent && coolingDown)}
                  >
                    {busy
                      ? 'Please wait…'
                      : temporary
                        ? 'Change password and continue'
                        : !sent
                          ? coolingDown
                            ? `Resend in ${seconds}s`
                            : 'Send verification code'
                          : session
                            ? 'Verify email'
                            : 'Reset password'}
                  </button>
                  {!temporary && !sent && (
                    <div className="av-code-actions">
                      <button
                        type="button"
                        onClick={(event) => {
                          if (!event.currentTarget.form?.reportValidity()) return
                          setError('')
                          if (!coolingDown) setSeconds(0)
                          setSent(true)
                        }}
                      >
                        I already have a code
                      </button>
                    </div>
                  )}
                </fieldset>
              </form>
            </>
          )}
          <button
            type="button"
            disabled={busy}
            className={success ? 'av-recovery-primary' : 'av-recovery-back'}
            onClick={onBack}
          >
            {session ? 'Sign out' : 'Back to login'}
          </button>
        </div>
      </section>
    </main>
  )
}
