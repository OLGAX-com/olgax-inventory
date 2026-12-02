import { useEffect, useRef, useState, type FormEvent } from 'react'
import { appMode } from '../app/config'
import { passwordRecoveryService } from '../services/passwordRecoveryService'
import './forgot-password.css'

type Theme = 'light' | 'dark'
type Step = 'email' | 'verify' | 'password' | 'success'

export default function ForgotPasswordPage({ theme, onThemeChange, onBack }: { theme: Theme; onThemeChange: (next: Theme) => void; onBack: () => void }) {
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [challengeId, setChallengeId] = useState('')
  const [code, setCode] = useState('')
  const [resetTicket, setResetTicket] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [resendSeconds, setResendSeconds] = useState(0)
  const [expirySeconds, setExpirySeconds] = useState(300)
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => { emailRef.current?.focus() }, [step])
  useEffect(() => {
    if (resendSeconds === 0) return
    const timer = window.setInterval(() => setResendSeconds(value => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [resendSeconds])
  useEffect(() => {
    if (step !== 'verify' || expirySeconds === 0) return
    const timer = window.setInterval(() => setExpirySeconds(value => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [step, expirySeconds])

  async function requestCode(event: FormEvent) {
    event.preventDefault(); setError(''); setLoading(true)
    if (appMode === 'demo') { setError('Password recovery is unavailable in Demo mode. No real email or password is changed.'); setLoading(false); return }
    try {
      const result = await passwordRecoveryService.request(email)
      setChallengeId(result.challengeId ?? '')
      setResendSeconds(result.resendCooldownSeconds)
      setExpirySeconds(300)
      setStep('verify')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to send a verification code.') }
    finally { setLoading(false) }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault(); setError(''); setLoading(true)
    try {
      const result = await passwordRecoveryService.verify(challengeId, code)
      setResetTicket(result.resetTicket); setCode(''); setPassword(''); setConfirmPassword(''); setStep('password')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The verification code was rejected.') }
    finally { setLoading(false) }
  }

  async function resetPassword(event: FormEvent) {
    event.preventDefault(); setError('')
    if (password !== confirmPassword) { setError('The two passwords do not match.'); return }
    setLoading(true)
    try { await passwordRecoveryService.reset(resetTicket, password, confirmPassword); setResetTicket(''); setPassword(''); setConfirmPassword(''); setStep('success') }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Password reset could not be completed.') }
    finally { setLoading(false) }
  }

  return <main className={`aurevix-auth aurevix-auth--${theme} av-recovery`}>
    <aside className="aurevix-brand-panel av-recovery-brand"><div className="aurevix-brand-identity"><img className="aurevix-logo" src="/figma-assets/aurevix-logo.png" alt="AUREVIX logo" /><span>AUREVIX</span></div><div className="av-recovery-brand-content"><span className="av-recovery-kicker">ACCOUNT RECOVERY</span><h1>Restore your access<br />safely and securely.</h1><p>Secure password recovery for<br />AUREVIX work accounts.</p></div></aside>
    <section className="aurevix-auth-workspace av-recovery-workspace"><div className="av-recovery-card">
      <span className="aurevix-security-badge">✦ AUREVIX SECURE ACCESS</span>
      {step === 'email' && <><h2>Reset your password</h2><p className="av-recovery-subtitle">Enter your registered work email address.</p>
        <form className="av-recovery-form" onSubmit={requestCode}><label htmlFor="av-recovery-email">✉ Work email</label><input ref={emailRef} type="email" id="av-recovery-email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} placeholder="you@company.example" />{error && <p role="alert">{error}</p>}<button type="submit" className="av-recovery-primary" disabled={loading}>{loading ? 'Sending…' : 'Send Verification Code'} <span aria-hidden="true">→</span></button></form></>}
      {step === 'verify' && <><h2>Enter verification code</h2><p className="av-recovery-subtitle">Code expires in {Math.floor(expirySeconds / 60)}:{String(expirySeconds % 60).padStart(2, '0')}.</p>
        <form className="av-recovery-form" onSubmit={verifyCode}><label htmlFor="av-recovery-code">6-digit code</label><input ref={emailRef} id="av-recovery-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))} autoComplete="one-time-code" required />{error && <p role="alert">{error}</p>}<button type="submit" className="av-recovery-primary" disabled={loading || code.length !== 6}>{loading ? 'Verifying…' : 'Verify Code'} →</button></form>
        <button type="button" className="av-recovery-back" disabled={resendSeconds > 0 || loading} onClick={event => { void requestCode(event as unknown as FormEvent) }}>{resendSeconds > 0 ? `Resend available in ${resendSeconds}s` : 'Resend verification code'}</button></>}
      {step === 'password' && <><h2>Create new password</h2><p className="av-recovery-subtitle">Use at least 8 characters with upper and lowercase letters, a number, and a symbol.</p>
        <form className="av-recovery-form" onSubmit={resetPassword}><label htmlFor="av-new-password">New password</label><input id="av-new-password" type="password" autoComplete="new-password" minLength={8} maxLength={1024} value={password} onChange={event => setPassword(event.target.value)} required /><label htmlFor="av-confirm-password">Confirm password</label><input id="av-confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={1024} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required />{error && <p role="alert">{error}</p>}<button type="submit" className="av-recovery-primary" disabled={loading}>{loading ? 'Updating…' : 'Reset Password'} →</button></form></>}
      {step === 'success' && <><h2>Password updated</h2><p className="av-recovery-subtitle">Your password was changed and previous sessions were revoked.</p><button type="button" className="av-recovery-primary" onClick={onBack}>Return to sign in →</button></>}
      <button type="button" className="av-recovery-back" onClick={() => { setResetTicket(''); setPassword(''); setCode(''); setEmail(''); onBack() }}>Back to sign in →</button>
    </div><button type="button" className="aurevix-theme-switch" onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '◐ Dark preview' : '☀ Light preview'}</button></section>
  </main>
}
