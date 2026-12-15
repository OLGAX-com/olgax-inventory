import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealSession } from '../../../services/auth'
import type { Portal, Workspace } from '../types/portal'
import { SessionEnded, supplierApi } from './supplierApi'

export function useSupplier(
  session: RealSession,
  buyer: boolean,
  onExpired: () => void,
  onPasswordChanged?: () => void,
) {
  const api = useMemo(() => supplierApi(session, buyer), [session, buyer])
  const [data, setData] = useState<Workspace | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const sequence = useRef(0)
  const failure = useCallback(
    (reason: unknown) => {
      if (reason instanceof SessionEnded) onExpired()
      else
        setError(
          reason instanceof Error && !(reason instanceof TypeError)
            ? reason.message
            : 'Cannot reach the server. Please retry.',
        )
    },
    [onExpired],
  )
  const reload = useCallback(
    async (signal?: AbortSignal) => {
      const token = ++sequence.current
      try {
        const result = await api.load(signal)
        if (sequence.current === token && !signal?.aborted) {
          setData(result)
          setError('')
        }
      } catch (reason) {
        if (sequence.current === token && !signal?.aborted) failure(reason)
      }
    },
    [api, failure],
  )
  useEffect(() => {
    const ctrl = new AbortController()
    queueMicrotask(() => {
      if (!ctrl.signal.aborted) void reload(ctrl.signal)
    })
    const refresh = () => {
      if (!document.hidden && !pending.current) void reload(ctrl.signal)
    }
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => {
      ctrl.abort()
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [reload])

  const save = async (path: string, body: object) => {
    if (pending.current) return false
    pending.current = true
    sequence.current++
    setBusy(true)
    setError('')
    try {
      await api.save(path, body)
      await reload()
      return true
    } catch (reason) {
      failure(reason)
      return false
    } finally {
      setBusy(false)
      pending.current = false
    }
  }
  const portal: Portal | null = data && {
    data,
    error,
    busy,
    save,
    reload: () => void reload(),
    profile: async (changes) => {
      const { name, phone, company, theme, notifications, version } = { ...data.profile, ...changes }
      if (!(await save('profile', { name, phone, company, theme, notifications, version })))
        throw new Error('Unable to save this profile. Check the entered values and retry.')
    },
    password: async (current, next) => {
      try {
        await api.password(current, next)
        onPasswordChanged?.()
      } catch (reason) {
        failure(reason)
        throw reason
      }
    },
  }
  return { portal, error, reload: () => void reload() }
}
