import { createContext, useContext, useEffect, useState } from 'react'
import { AuthServiceError, type RealSession, type User } from '../../../services/auth'
import type { SharedSettingField, SharedSettingsAdapter } from './types'

type Account = User & { fullName: string; email: string }
type Access = { session: RealSession; expire: () => void }
export const SettingsAccess = createContext<Access | null>(null)

export async function loadSettingsAccount(
  session: RealSession,
  signal: AbortSignal,
): Promise<Account> {
  if (!session.accessToken || session.setupStep || session.mode !== 'real')
    throw new AuthServiceError('Sign in to load your account.', 'authentication')
  const response = await fetch('/api/auth/me/settings', {
    cache: 'no-store',
    signal,
    headers: { Authorization: 'Bearer ' + session.accessToken },
  })
  if (response.status === 401 || response.status === 403)
    throw new AuthServiceError('Your session has expired.', 'authentication')
  if (!response.ok) throw new Error('Could not load your account.')
  const result: Account | null = await response.json()
  const { id, username, roles } = session.user
  if (
    !result ||
    result.id !== id ||
    result.username !== username ||
    !Array.isArray(result.roles) ||
    result.roles.length !== roles.length ||
    !roles.every((role) => result.roles.includes(role)) ||
    typeof result.email !== 'string' ||
    typeof result.fullName !== 'string'
  )
    throw new Error('The profile does not match your signed-in account.')
  return result
}

// The profile adapters own edits and drafts. Identity always comes from the current session.
export function settingsFields(
  adapter: SharedSettingsAdapter,
  account: Account,
): SharedSettingField[] {
  const name = adapter.account.find((field) => field.key === 'name' || field.key === 'fullName')
  const role = account.roles.map((value) => value.replace(/([a-z])([A-Z])/g, '$1 $2')).join(', ')
  return [
    {
      ...name,
      key: name?.key ?? 'name',
      label: 'Full name',
      value: name && adapter.onChangeAccount ? name.value : account.fullName || name?.value || '',
      readOnly: !name || !!name.readOnly || !adapter.onSaveAccount,
    },
    { key: 'username', label: 'Username', value: account.username, readOnly: true },
    { key: 'email', label: 'Email address', value: account.email, readOnly: true, type: 'email' },
    { key: 'role', label: 'Account role', value: role, readOnly: true },
    ...adapter.account.filter(
      (field) => !['name', 'fullName', 'username', 'email', 'role'].includes(field.key),
    ),
  ]
}

export function useSettingsAccount() {
  const access = useContext(SettingsAccess)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    session: RealSession
    attempt: number
    account?: Account
  }>()
  const session = access?.session
  const expire = access?.expire
  useEffect(() => {
    if (!session) return
    const controller = new AbortController()
    const { signal } = controller
    loadSettingsAccount(session, signal)
      .then((account) => {
        if (!signal.aborted) setResult({ session, attempt, account })
      })
      .catch((error) => {
        if (signal.aborted) return
        if (error instanceof AuthServiceError && error.kind === 'authentication') expire?.()
        else setResult({ session, attempt })
      })
    return () => controller.abort()
  }, [session, expire, attempt])
  const current =
    result && result.session === session && result.attempt === attempt ? result : undefined
  return {
    real: Boolean(session),
    loading: Boolean(session && !current),
    failed: Boolean(current && !current.account),
    account: current?.account,
    retry: () => setAttempt((value) => value + 1),
    update: (changes: Partial<Pick<Account, 'fullName' | 'email'>>) => {
      setResult((prev) =>
        prev?.account && prev.session === session
          ? { ...prev, account: { ...prev.account, ...changes } }
          : prev,
      )
    },
  }
}
