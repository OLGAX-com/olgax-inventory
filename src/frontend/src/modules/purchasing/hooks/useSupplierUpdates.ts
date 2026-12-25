import { useCallback, useEffect, useState } from 'react'
import type { Session } from '../../../services/auth'
import { supplierApi } from '../../supplier/services/supplierApi'
import type { Workspace as SupplierWorkspace } from '../../supplier/types/portal'

type LoadedUpdates = { account: Session; workspace?: SupplierWorkspace; error?: string }

export type SupplierUpdates = {
  workspace?: SupplierWorkspace
  error?: string
  isLoading: boolean
  refresh: () => void
}

/** Loads the supplier replies, shipments and invoices of the signed-in buyer. Demo mode loads nothing. */
export function useSupplierUpdates(session: Session): SupplierUpdates {
  const [updates, setUpdates] = useState<LoadedUpdates | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (session.mode !== 'real') return
    const controller = new AbortController()
    void Promise.resolve()
      .then(() => supplierApi(session, true).load(controller.signal))
      .then((workspace) => {
        if (!controller.signal.aborted) setUpdates({ account: session, workspace })
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setUpdates({ account: session, error: 'Supplier updates could not be loaded.' })
      })
    return () => controller.abort()
  }, [session, attempt])

  const refresh = useCallback(() => setAttempt((value) => value + 1), [])
  // After an account change the old result is ignored, so one buyer never sees another buyer's records.
  const current = updates?.account === session ? updates : undefined
  return {
    workspace: current?.workspace,
    error: current?.error,
    isLoading: !current,
    refresh,
  }
}
