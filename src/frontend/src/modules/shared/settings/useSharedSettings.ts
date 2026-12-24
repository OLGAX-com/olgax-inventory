import { createContext, useContext, useEffect, useState } from 'react'
import { AuthServiceError } from '../../../services/auth'
import type { SettingsAccount } from './account'

type Access = { id: string; load: (signal: AbortSignal) => Promise<SettingsAccount> }
export const SettingsAccountContext = createContext<Access | null>(null)

export function useSharedSettings() {
  const access = useContext(SettingsAccountContext)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ access: Access; account: SettingsAccount | null; error?: string }>()
  useEffect(() => {
    if (!access) return
    const controller = new AbortController()
    access.load(controller.signal).then(account => {
      if (!controller.signal.aborted) setResult({ access, account })
    }).catch(reason => {
      if (!controller.signal.aborted) setResult({
        access, account: null,
        error: reason instanceof AuthServiceError && reason.kind === 'service' ? reason.message : undefined,
      })
    })
    return () => controller.abort()
  }, [access, attempt])

  const current = result?.access === access ? result : undefined
  return {
    id: access?.id,
    account: access ? current?.account : null,
    ...(current?.error && { accountError: current.error }),
    retry() { setResult(undefined); setAttempt(n => n + 1) },
    saved(fullName: string) {
      setResult(current => current?.access === access && current?.account
        ? { ...current, account: { ...current.account, fullName } } : current)
    },
  }
}
