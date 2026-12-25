import { useCallback, useEffect, useRef, useState } from 'react'
import { AuthServiceError, type LoginRequest, type Session } from '../services/auth'
import { appMode } from './config'
import { forgetUser, readSavedUser, rememberUser, restoreSavedUser } from './savedSession'
import { authService } from './services'

export type SessionEndReason = 'expired' | 'passwordChanged'

const sessionExpired = 'Session expired. Please sign in again.'
const logoutNotConfirmed = 'The local session ended, but the server could not confirm revocation.'

/** Owns the signed-in session: login, restore after a reload, expiry checks and logout. */
export function useSession() {
  const [session, setSession] = useState<Session | null>(null)
  const [restoring, setRestoring] = useState(() => appMode === 'real' && readSavedUser() !== null)
  const [signingIn, setSigningIn] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [verification, setVerification] = useState('')
  // Late API answers compare this value with their own session before they change anything.
  const sessionRef = useRef<Session | null>(null)
  const loginStarted = useRef(false)

  const showSession = useCallback((next: Session | null) => {
    sessionRef.current = next
    setSession(next)
  }, [])

  useEffect(() => {
    const saved = appMode === 'real' ? readSavedUser() : null
    if (!saved) return
    const controller = new AbortController()
    void restoreSavedUser(saved, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setRestoring(false)
      if (loginStarted.current || sessionRef.current) return
      if (result.expired) forgetUser()
      if (result.notice) setNotice(result.notice)
      if (result.session) showSession(result.session)
    })
    return () => controller.abort()
  }, [showSession])

  const acceptSession = useCallback(
    (nextSession: Session, expectedSession?: Session) => {
      // A late verification response must never restore a logged-out or different account.
      if (expectedSession && sessionRef.current !== expectedSession) return
      rememberUser(nextSession)
      showSession(nextSession)
    },
    [showSession],
  )

  async function signIn(username: string, password: string) {
    if (loginStarted.current) return
    loginStarted.current = true
    setSigningIn(true)
    setError('')
    setNotice('')
    try {
      const request: LoginRequest = { mode: appMode, username, password }
      acceptSession(await authService.signIn(request))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed. Please try again.')
    } finally {
      loginStarted.current = false
      setSigningIn(false)
    }
  }

  /** Ends the session in this browser only. The API has already ended it. */
  const endSession = useCallback(
    (expectedSession: Session, reason: SessionEndReason) => {
      if (sessionRef.current !== expectedSession) return
      forgetUser()
      showSession(null)
      if (location.hash.startsWith('#/admin/'))
        history.replaceState(null, '', location.pathname + location.search)
      setVerification('')
      setError(reason === 'expired' ? sessionExpired : '')
      setNotice(
        reason === 'passwordChanged' ? 'Password changed. Sign in with your new password.' : '',
      )
    },
    [showSession],
  )

  const verifyAccess = useCallback(async () => {
    if (!session) return
    const reject = (message: string) => {
      showSession(null)
      setVerification('')
      setError(message)
    }
    try {
      const user = await authService.verify(session)
      if (sessionRef.current !== session) return
      if (user) setVerification(`Verified: ${user.username} (${user.roles.join(', ')})`)
      else reject(sessionExpired)
    } catch (err) {
      if (sessionRef.current !== session) return
      if (err instanceof AuthServiceError && err.kind !== 'service') reject(err.message)
      else setVerification('Could not reach the API.')
    }
  }, [session, showSession])

  async function signOut() {
    // The second click of a double click finds no session here.
    if (!session || sessionRef.current !== session) return
    forgetUser()
    showSession(null)
    setVerification('')
    setError('')
    setNotice('')
    try {
      await authService.logout(session)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : logoutNotConfirmed)
    }
  }

  // Check the session when it expires and when the user comes back to the tab.
  useEffect(() => {
    if (!session || session.mode !== 'real') return
    let checking = false
    const expiresAtMs = session.expiresAtUtc ? Date.parse(session.expiresAtUtc) : Number.NaN
    const expiryTimer = Number.isFinite(expiresAtMs)
      ? window.setTimeout(() => void verifyAccess(), Math.max(0, expiresAtMs - Date.now()))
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

  return {
    session,
    restoring,
    signingIn,
    error,
    notice,
    verification,
    clearError: () => setError(''),
    signIn,
    signOut,
    acceptSession,
    endSession,
    verifyAccess,
  }
}
