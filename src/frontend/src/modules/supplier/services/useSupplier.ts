import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealSession } from '../../../services/auth'
import type { Portal, Workspace } from '../types/portal'
import { SessionEnded, supplierApi, supplierErrorMessage } from './supplierApi'
import { useSupplierOffers } from './useSupplierOffers'

const REFRESH_INTERVAL_MS = 30_000

/**
 * Loads the supplier workspace, keeps it fresh and saves changes. The Supplier portal uses it with
 * buyer = false and the Purchasing Manager's supplier pages use it with buyer = true.
 */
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
  // Only the newest load may change the data. An older, slower answer is ignored.
  const latestLoad = useRef(0)
  const {
    portalOffers,
    reload: reloadOffers,
    cancel: cancelOffers,
  } = useSupplierOffers(api, session, buyer, onExpired)

  const fail = useCallback(
    (reason: unknown) => {
      if (reason instanceof SessionEnded) onExpired()
      else setError(supplierErrorMessage(reason))
    },
    [onExpired],
  )

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      const load = ++latestLoad.current
      const isCurrent = () => latestLoad.current === load && !signal?.aborted
      try {
        const result = await api.load(signal)
        if (!isCurrent()) return
        setData(result)
        setError('')
      } catch (reason) {
        if (isCurrent()) fail(reason)
      }
    },
    [api, fail],
  )

  useEffect(() => {
    const controller = new AbortController()
    // A microtask avoids setting state directly inside the effect.
    queueMicrotask(() => {
      if (controller.signal.aborted) return
      void reload(controller.signal)
      void reloadOffers()
    })
    const refresh = () => {
      if (!document.hidden && !pending.current) void reload(controller.signal)
    }
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS)
    window.addEventListener('focus', refresh)
    return () => {
      controller.abort()
      cancelOffers()
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [reload, reloadOffers, cancelOffers])

  const save = async (path: string, body: object) => {
    if (pending.current) return false
    pending.current = true
    // A load that started before this save would bring back the old data.
    latestLoad.current++
    setBusy(true)
    setError('')
    try {
      await api.save(path, body)
      await reload()
      return true
    } catch (reason) {
      fail(reason)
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
      const { name, phone, company, theme, notifications, version } = {
        ...data.profile,
        ...changes,
      }
      if (!(await save('profile', { name, phone, company, theme, notifications, version })))
        throw new Error('Unable to save this profile. Check the entered values and retry.')
    },
    password: async (currentPassword, newPassword) => {
      try {
        await api.password(currentPassword, newPassword)
        onPasswordChanged?.()
      } catch (reason) {
        fail(reason)
        throw reason
      }
    },
    ...portalOffers,
  }
  return { portal, error, reload: () => void reload() }
}
