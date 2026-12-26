import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AuthServiceError } from '../../../services/auth'
import { OtpInput } from '../../../shared/auth/PasswordFields'
import { isEmailAddress, isVerificationCode, maxEmailLength } from '../../../shared/auth/emailRules'
import type { EmailVerificationAdapter, EmailVerificationStatus } from './types'

type Action = 'sending' | 'verifying'
type SecurityViewProps = {
  registeredEmail?: string
  status: EmailVerificationStatus | null
  action: Action | null
  code: string
  email: string
  error: string
  onCode: (code: string) => void
  onEmail: (email: string) => void
  onSend: () => void
  onVerify: (event: FormEvent) => void
  onRetry: () => void
}

function failure(reason: unknown) {
  return reason instanceof AuthServiceError
    ? reason.message
    : 'Email verification is unavailable. Please try again.'
}

function canUseEmail(status: EmailVerificationStatus, email: string) {
  return (status.emailRegistered && !email.trim()) || isEmailAddress(email)
}

function instructions(status: EmailVerificationStatus, action: Action | null) {
  if (action === 'sending') return 'Sending your verification code…'
  if (action === 'verifying') return 'Verifying your code…'
  if (status.codePending)
    return 'Code sent. Enter the six digits from your email within 10 minutes. Only the latest code works.'
  if (status.emailRegistered)
    return 'We’ll send the code only to your registered email. You can leave the confirmation field blank.'
  return 'No email is registered. Enter a work email you can access. We’ll register it only after you verify the code.'
}

function addressTitle({ emailConfirmed, emailRegistered }: EmailVerificationStatus) {
  if (!emailRegistered) return 'Email to verify'
  return emailConfirmed ? 'Verified work email' : 'Registered email'
}

function emailLabel({ emailRegistered, codePending }: EmailVerificationStatus) {
  if (emailRegistered) return 'Confirm registered email (optional)'
  return codePending ? 'Re-enter email address to continue' : 'Work email address'
}

function sendLabel({ resendCooldownSeconds, codePending }: EmailVerificationStatus) {
  if (resendCooldownSeconds > 0) return `Resend Verification Code in ${resendCooldownSeconds}s`
  return codePending ? 'Resend Verification Code' : 'Send Verification Code'
}

export function EmailVerificationContent({
  registeredEmail,
  status,
  action,
  code,
  email,
  error,
  onCode,
  onEmail,
  onSend,
  onVerify,
  onRetry,
}: SecurityViewProps) {
  const busy = action !== null
  const cooldown = status?.resendCooldownSeconds ?? 0
  const verified = status?.emailRegistered === true && status.emailConfirmed
  const needsEmail = status?.emailRegistered === false
  const emailValid = status && canUseEmail(status, email)

  return (
    <section className="sp-settings-section sp-email-security" aria-labelledby="sp-email-heading">
      <header>
        <div>
          <h2 id="sp-email-heading">Email &amp; Security</h2>
          <p>Use your verified work email to recover your password.</p>
        </div>
        {status && (
          <span role="status" className={`sp-email-badge${verified ? ' is-verified' : ''}`}>
            <span aria-hidden="true">{verified ? '✓' : '○'}</span>
            {verified ? 'Email Verified' : 'Not verified'}
          </span>
        )}
      </header>
      {!status && !error && <p role="status">Loading email verification status…</p>}
      {status && (
        <div className="sp-email-address">
          <span>{addressTitle(status)}</span>
          <strong>
            {verified
              ? (status.verifiedEmail ?? status.maskedEmail)
              : (status.emailRegistered && registeredEmail) || status.maskedEmail || 'Not provided'}
          </strong>
        </div>
      )}
      {verified && (
        <p className="sp-email-note">You can now use Forgot Password on the sign-in page.</p>
      )}
      {status && !verified && (
        <>
          {(needsEmail || !status.codePending) && (
            <label className="sp-email-entry">
              <span>{emailLabel(status)}</span>
              <input
                type="email"
                autoComplete={needsEmail ? 'email' : 'off'}
                inputMode="email"
                maxLength={maxEmailLength}
                required={needsEmail}
                value={email}
                onChange={(event) => onEmail(event.target.value)}
                placeholder={
                  needsEmail && !status.codePending
                    ? 'name@example.com'
                    : 'Enter the same email address'
                }
                aria-invalid={!!email && !emailValid}
                aria-describedby="sp-email-instructions"
                disabled={busy}
              />
            </label>
          )}
          <p id="sp-email-instructions" className="sp-email-note" role="status">
            {email && !emailValid
              ? 'Enter a valid email address, such as name@example.com.'
              : instructions(status, action)}
          </p>
          <form className="sp-email-actions" onSubmit={onVerify} aria-busy={busy}>
            {status.codePending && (
              <>
                <fieldset disabled={busy}>
                  <OtpInput value={code} onChange={onCode} />
                </fieldset>
                <button
                  type="submit"
                  className="sp-button-primary"
                  disabled={busy || !isVerificationCode(code) || !emailValid}
                >
                  {action === 'verifying' ? 'Verifying…' : 'Verify Email'}
                </button>
              </>
            )}
            <button
              type="button"
              className={status.codePending ? 'sp-button-secondary' : 'sp-button-primary'}
              disabled={busy || cooldown > 0 || !emailValid}
              onClick={onSend}
            >
              {action === 'sending' ? 'Sending…' : sendLabel(status)}
            </button>
          </form>
        </>
      )}
      {error && (
        <div className="sp-email-error">
          <p className="sp-profile-error" role="alert">
            {error}
          </p>
          <button type="button" className="sp-button-secondary" onClick={onRetry} disabled={busy}>
            {status ? 'Refresh status' : 'Retry'}
          </button>
        </div>
      )}
    </section>
  )
}

/** Loads the verification state of the signed-in user and sends or checks the email code. */
export function EmailVerificationPanel({
  adapter,
  registeredEmail,
  onVerified,
}: {
  adapter: EmailVerificationAdapter
  registeredEmail?: string
  onVerified?: (address: string) => void
}) {
  const [status, setStatus] = useState<EmailVerificationStatus | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [action, setAction] = useState<Action | null>(null)
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const pending = useRef(false)
  const verified = status?.emailRegistered === true && status.emailConfirmed

  useEffect(() => {
    if (verified) return
    const controller = new AbortController()
    adapter
      .status(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setStatus(result)
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(failure(reason))
      })
    return () => controller.abort()
  }, [adapter, attempt, verified])

  const seconds = status?.resendCooldownSeconds ?? 0
  useEffect(() => {
    if (seconds <= 0) return
    const timer = window.setTimeout(() => {
      setStatus((current) =>
        current && current.resendCooldownSeconds === seconds
          ? { ...current, resendCooldownSeconds: seconds - 1 }
          : current,
      )
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [seconds])

  async function perform(next: Action) {
    if (pending.current || !status || verified) return
    if (!canUseEmail(status, email)) return
    if (next === 'sending' && seconds > 0) return
    if (next === 'verifying' && (!status.codePending || !isVerificationCode(code))) return

    const address = email.trim() || undefined
    pending.current = true
    setError('')
    setAction(next)
    try {
      if (next === 'sending') {
        const result = await adapter.send(address)
        if (status.emailRegistered) setEmail('')
        setStatus({
          ...status,
          maskedEmail: result.maskedEmail,
          codePending: true,
          resendCooldownSeconds: result.resendCooldownSeconds,
        })
      } else {
        const nextStatus = await adapter.verify(code, address)
        setStatus(nextStatus)
        if (nextStatus.emailRegistered && nextStatus.emailConfirmed && nextStatus.verifiedEmail)
          onVerified?.(nextStatus.verifiedEmail)
        setEmail('')
      }
      setCode('')
    } catch (reason) {
      setError(failure(reason))
      // Restore the server's cooldown and invalidate any previous code after a failed resend.
      if (next === 'sending' && reason instanceof AuthServiceError && reason.kind === 'service') {
        setCode('')
        setAttempt((previous) => previous + 1)
      }
    } finally {
      pending.current = false
      setAction(null)
    }
  }

  return (
    <EmailVerificationContent
      registeredEmail={registeredEmail}
      status={status}
      code={code}
      email={email}
      action={action}
      error={error}
      onCode={(value) => {
        setCode(value)
        setError('')
      }}
      onEmail={(value) => {
        setEmail(value)
        setError('')
        setCode('')
      }}
      onSend={() => void perform('sending')}
      onVerify={(event) => {
        event.preventDefault()
        void perform('verifying')
      }}
      onRetry={() => {
        setStatus(null)
        setError('')
        setCode('')
        setAttempt((previous) => previous + 1)
      }}
    />
  )
}
