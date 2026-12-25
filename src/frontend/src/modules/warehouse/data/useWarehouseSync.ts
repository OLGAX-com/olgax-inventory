import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealSession } from '../../../services/auth'
import { warehouseService as api, WarehouseApiError } from '../../../services/api/warehouseService'
import type { WarehouseFullWorkspaceApi } from '../../../services/api/warehouseApiTypes'

const REFRESH_INTERVAL_MS = 15_000

function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Unable to reach the warehouse. Check your connection.'
}

/**
 * Loads the warehouse workspace, refreshes it on a timer and runs one save at a time.
 * Warehouse Manager and Warehouse Staff use the same workspace endpoint.
 */
export function useWarehouseSync({
  session,
  role,
  onExpired,
  onThemeSync,
}: {
  session: RealSession
  role: 'WarehouseManager' | 'WarehouseStaff'
  onExpired?: () => void
  onThemeSync: (theme: 'light' | 'dark') => void
}) {
  const token = session.accessToken
  const username = session.user.username
  const [workspace, setWorkspace] = useState<WarehouseFullWorkspaceApi | null>(null)
  const [syncError, setSyncError] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const mounted = useRef(false)
  const activeRead = useRef<AbortController | null>(null)

  const report = useCallback(
    (reason: unknown) => {
      if (reason instanceof WarehouseApiError && reason.status === 401) onExpired?.()
      return message(reason)
    },
    [onExpired],
  )

  const reload = useCallback(
    async (saved = false) => {
      activeRead.current?.abort()
      const controller = new AbortController()
      activeRead.current = controller
      try {
        const next = await api.getFullWorkspace(token, controller.signal)
        if (controller.signal.aborted) return
        if (next.profile?.username !== username || next.profile.role !== role || !next.overview)
          throw new Error('The warehouse profile does not match the signed-in account.')
        setWorkspace(next)
        setSyncError('')
        const theme = next.profile.themePreference
        if (theme === 'dark' || theme === 'light') onThemeSync(theme)
      } catch (reason) {
        if (!controller.signal.aborted)
          setSyncError((saved ? 'Saved. Refresh failed. ' : '') + report(reason))
      } finally {
        if (activeRead.current === controller) activeRead.current = null
      }
    },
    [token, username, role, onThemeSync, report],
  )

  useEffect(() => {
    mounted.current = true
    const initial = window.setTimeout(() => void reload(), 0)
    const timer = window.setInterval(() => {
      if (!document.hidden && !busy.current && !activeRead.current) void reload()
    }, REFRESH_INTERVAL_MS)
    return () => {
      mounted.current = false
      window.clearTimeout(initial)
      window.clearInterval(timer)
      activeRead.current?.abort()
    }
  }, [reload])

  /** Runs one change and then reloads. A saved change is never sent again if the reload fails. */
  const save = useCallback(
    async (work: () => Promise<unknown>) => {
      if (busy.current) throw new Error('Another warehouse change is still saving.')
      if (syncError) throw new Error('Refresh the workspace before making another change.')
      busy.current = true
      activeRead.current?.abort()
      setPending(true)
      setError('')
      try {
        await work()
        if (mounted.current) await reload(true)
      } catch (reason) {
        // After leaving the page a late 401 must not end a newer session.
        const detail = mounted.current ? report(reason) : message(reason)
        if (mounted.current) setError(detail)
        throw new Error(detail, { cause: reason })
      } finally {
        busy.current = false
        if (mounted.current) setPending(false)
      }
    },
    [reload, report, syncError],
  )

  /** Same as save, but answers true or false because the error is already shown on the page. */
  const command = useCallback(
    async (work: () => Promise<unknown>) => {
      try {
        await save(work)
        return true
      } catch {
        return false
      }
    },
    [save],
  )

  return {
    workspace,
    syncError,
    error,
    pending,
    clearError: () => setError(''),
    reload,
    report,
    save,
    command,
  }
}
