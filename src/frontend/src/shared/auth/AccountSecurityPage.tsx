import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AuthServiceError, type RealSession } from '../../services/auth'
import {
  resetSuccess,
  recoveryHelp,
  unavailableEmail,
  type createAccountSecurityService,
} from '../../services/passwordRecoveryService'
import type { DashboardTheme } from '../../layouts/DashboardLayout'
import { maxEmailLength } from './emailRules'
import { PasswordStrengthIndicator } from './PasswordStrengthIndicator'
import { OtpInput, PasswordField } from './PasswordFields'
import { passwordConfirmationError, passwordRules } from './passwordPolicy'
import '../../components/forgot-password.css'

type Props = {
  theme: DashboardTheme
  onThemeChange: (next: DashboardTheme) => void
  onBack: () => void
  service: ReturnType<typeof createAccountSecurityService>
} & (
  | { session: RealSession; onSession: (session: RealSession) => void }
  | { session?: undefined; onSession?: never }
)

type Step = 'temporaryPassword' | 'email' | 'code' | 'done'

const setupTitles: Record<Step, string> = {
  temporaryPassword: 'Change your temporary password',
  email: 'Verify your work email',
  code: 'Verify your work email',
  done: 'Password changed',
}
const recoveryTitles: Record<Step, string> = {
  ...setupTitles,
  email: 'Reset your password',
  code: 'Choose a new password',
}

function stepInstructions(step: Step, session?: RealSession) {
  if (step === 'temporaryPassword') return 'Enter your temporary password and choose a new one.'
  if (step === 'code')
    return `${session ? 'Check your registered email.' : 'If your account is eligible, check your email.'} The code expires in 10 minutes.`
  return session
    ? `Confirm the address registered by your administrator, ${session.maskedEmail}.`
    : 'Enter your registered work email address.'
}

function BrandPanel({ setup }: { setup: boolean }) {
  return (
    <aside className="aurevix-brand-panel av-recovery-brand">
      <div className="aurevix-brand-identity">
        <img className="aurevix-logo" src="/figma-assets/aurevix-logo.png" alt="" />
        <span>AUREVIX</span>
      </div>
      <div className="av-recovery-brand-content">
        <span className="av-recovery-kicker">{setup ? 'ACCOUNT SETUP' : 'ACCOUNT RECOVERY'}</span>
        <h1>{setup ? 'Secure your account.' : 'Restore your access.'}</h1>
        <p>
          {setup
            ? 'Set a personal password and verify your work email to open your workspace.'
            : 'Use your verified work email to reset your password.'}
        </p>
        <img className="av-recovery-shield" src="/figma-assets/security-illustration.svg" alt="" />
      </div>
    </aside>
  )
}

/**
 * One page for two flows. With a session it finishes the setup of a new account: temporary
 * password, then email. Without a session it resets a forgotten password with an email code.
 */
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
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [lastAddress, setLastAddress] = useState('')
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)

  let step: Step = codeSent ? 'code' : 'email'
  if (session?.setupStep === 'password') step = 'temporaryPassword'
  if (success) step = 'done'
  const needsPassword = step === 'temporaryPassword' || (step === 'code' && !session)
  const coolingDown = seconds > 0 && lastAddress === email.trim().toLowerCase()
  const emailMissing = session?.setupStep === 'email' && !session.maskedEmail
  const title = (session ? setupTitles : recoveryTitles)[step]

  useEffect(() => {
    heading.current?.focus()
  }, [step])
  useEffect(() => {
    if (seconds === 0) return
    const timer = window.setTimeout(() => setSeconds(seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [seconds])

  const passwordProblem = () => {
    const problem = passwordConfirmationError(newPassword, confirmPassword)
    if (problem) return problem
    if (step === 'temporaryPassword' && currentPassword === newPassword)
      return 'Choose a different password.'
    if (!passwordRules.every((rule) => rule.test(newPassword)))
      return 'Meet all five password requirements.'
    return ''
  }

  const clearNewPassword = () => {
    setNewPassword('')
    setConfirmPassword('')
    setCode('')
  }

  /** Runs one request at a time and shows its error. */
  const run = async (request: () => Promise<void>) => {
    if (pending.current) return
    pending.current = true
    setError('')
    setBusy(true)
    try {
      await request()
    } catch (reason) {
      setError(
        reason instanceof AuthServiceError
          ? reason.message
          : 'Unable to complete this step. Please try again.',
      )
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const sendCode = () => {
    if (coolingDown) return
    const address = email.trim()
    void run(async () => {
      setSeconds(await service.request(address, session))
      setLastAddress(address.toLowerCase())
      setCode('')
      setCodeSent(true)
    })
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (step === 'email') return sendCode()
    const problem = needsPassword ? passwordProblem() : ''
    if (problem) return setError(problem)
    void run(async () => {
      const address = email.trim()
      if (session && step === 'temporaryPassword') {
        onSession(
          await service.changeTemporary(session, { currentPassword, newPassword, confirmPassword }),
        )
      } else if (session) {
        onSession(await service.verify(session, { email: address, code }))
      } else {
        await service.reset({ email: address, code, newPassword, confirmPassword })
        clearNewPassword()
        setEmail('')
        setSuccess(true)
      }
    })
  }

  const submitLabel = () => {
    if (busy) return 'Please wait…'
    if (step === 'temporaryPassword') return 'Change password and continue'
    if (step === 'code') return session ? 'Verify email' : 'Reset password'
    return coolingDown ? `Resend in ${seconds}s` : 'Send verification code'
  }

  const form = (
    <>
      <p className="av-recovery-subtitle" role="status">
        {stepInstructions(step, session)}
      </p>
      {!session && <p className="av-email-help">{recoveryHelp}</p>}
      <form className="av-recovery-form" onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy}>
          {step === 'temporaryPassword' && (
            <PasswordField
              current
              label="Current temporary password"
              value={currentPassword}
              onChange={setCurrentPassword}
            />
          )}
          {step === 'email' && (
            <div>
              <label htmlFor="registered-email">Registered email address</label>
              <input
                id="registered-email"
                type="email"
                autoComplete="email"
                required
                maxLength={maxEmailLength}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
          )}
          {step === 'code' && (
            <>
              <OtpInput value={code} onChange={setCode} />
              <div className="av-code-actions">
                <button type="button" disabled={coolingDown} onClick={sendCode}>
                  {seconds ? `Resend in ${seconds}s` : 'Resend code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCodeSent(false)
                    setError('')
                    clearNewPassword()
                  }}
                >
                  Re-enter email
                </button>
              </div>
            </>
          )}
          {session && step === 'email' && (
            <small className="av-email-help">
              If you cannot access this address, contact your administrator.
            </small>
          )}
          {needsPassword && (
            <>
              <PasswordField label="New password" value={newPassword} onChange={setNewPassword} />
              <PasswordStrengthIndicator value={newPassword} />
              <PasswordField
                label="Confirm new password"
                value={confirmPassword}
                onChange={setConfirmPassword}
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
            disabled={busy || (step === 'email' && coolingDown)}
          >
            {submitLabel()}
          </button>
          {step === 'email' && (
            <div className="av-code-actions">
              <button
                type="button"
                onClick={(event) => {
                  if (!event.currentTarget.form?.reportValidity()) return
                  setError('')
                  if (!coolingDown) setSeconds(0)
                  setCodeSent(true)
                }}
              >
                I already have a code
              </button>
            </div>
          )}
        </fieldset>
      </form>
    </>
  )

  const content = () => {
    if (service.mode === 'demo')
      return (
        <p className="av-recovery-subtitle">
          Password recovery is unavailable in Demo mode. No real email or password is changed.
        </p>
      )
    if (step === 'done')
      return (
        <p role="status" className="av-recovery-subtitle">
          {resetSuccess}
        </p>
      )
    return emailMissing ? <p role="alert">{unavailableEmail}</p> : form
  }

  return (
    <main className={`aurevix-auth aurevix-auth--${theme} av-recovery av-account-security`}>
      <BrandPanel setup={Boolean(session)} />
      <section className="aurevix-auth-workspace av-recovery-workspace">
        <div className="av-recovery-card">
          <div className="av-security-toolbar">
            <span className="aurevix-security-badge">
              {session ? `STEP ${step === 'temporaryPassword' ? 1 : 2} OF 2` : 'ACCOUNT RECOVERY'}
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
          {content()}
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
