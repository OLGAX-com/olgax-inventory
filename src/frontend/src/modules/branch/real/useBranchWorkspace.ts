import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealSession } from '../../../services/auth'
import {
  branchApi,
  BranchAccessDenied,
  SessionExpired,
  type LoadProducts,
  type WarehouseProducts,
  type SaveBranchRecord,
  type Workspace,
} from './branchApi'

/** Loads the branch data, saves changes and keeps the messages that the page shows. */
export function useBranchWorkspace(
  session: RealSession,
  onThemeChange: (theme: 'light' | 'dark') => void,
  onExpired: () => void,
  watchRequests = false,
) {
  const [data, setData] = useState<Workspace>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  // Only the answer of the newest request is used. Slower old answers are ignored.
  const requestNumber = useRef(0)
  const ignoreOpenRequests = useCallback(() => {
    requestNumber.current++
  }, [])
  const expired = useRef(onExpired)
  useEffect(() => {
    expired.current = onExpired
  }, [onExpired])

  const report = useCallback((reason: unknown) => {
    if (reason instanceof SessionExpired) expired.current()
    else setError(reason instanceof Error ? reason.message : 'Connection failed.')
  }, [])

  const refresh = useCallback(
    async (background = false) => {
      const request = ++requestNumber.current
      try {
        const workspace = await branchApi(session, 'workspace')
        if (request !== requestNumber.current) return
        if (!workspace) throw new Error('Branch data unavailable.')
        setData(workspace)
        setError('')
        onThemeChange(workspace.member.theme)
      } catch (reason) {
        if (request !== requestNumber.current) return
        if (!background || reason instanceof BranchAccessDenied || reason instanceof SessionExpired)
          setData(undefined)
        report(reason)
      }
    },
    [session, onThemeChange, report],
  )

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) return refresh()
    })
    return () => {
      active = false
      ignoreOpenRequests()
    }
  }, [refresh, ignoreOpenRequests])

  // Keep staff decisions and warehouse progress current while this page is visible.
  useEffect(() => {
    if (!watchRequests) return
    let updating = false
    const sync = async () => {
      if (document.hidden || saving.current || updating) return
      updating = true
      try {
        await refresh(true)
      } finally {
        updating = false
      }
    }
    void sync()
    const timer = window.setInterval(sync, 30000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [watchRequests, refresh])

  const save: SaveBranchRecord = async (path, method, body, onReceipt) => {
    // A state value would be too late to stop a fast double click.
    if (saving.current) return false
    saving.current = true
    ignoreOpenRequests()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await branchApi(session, path, method, body, onReceipt)
      setNotice('Saved.')
      await refresh(watchRequests)
      return true
    } catch (reason) {
      if (reason instanceof BranchAccessDenied) setData(undefined)
      report(reason)
      return false
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  const clearMessages = () => {
    setError('')
    setNotice('')
  }

  const loadProducts: LoadProducts = async (signal) => {
    try {
      const result = await branchApi<WarehouseProducts>(
        session,
        'warehouse-products',
        'GET',
        undefined,
        undefined,
        signal,
      )
      if (!result || !Array.isArray(result.products) || !result.warehouse?.id)
        throw new Error('Warehouse inventory unavailable.')
      return result
    } catch (reason) {
      if (!signal.aborted && reason instanceof SessionExpired) expired.current()
      if (!signal.aborted && reason instanceof BranchAccessDenied) report(reason)
      throw reason
    }
  }

  return { data, error, notice, busy, refresh, save, loadProducts, clearMessages }
}
