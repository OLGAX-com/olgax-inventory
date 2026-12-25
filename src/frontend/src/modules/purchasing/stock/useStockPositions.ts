import { useCallback, useEffect, useState } from 'react'
import { PurchasingApiError } from '../services/realPurchasingService'
import {
  classifyStockPositionFailure,
  type RealStockPositionReader,
  type StockPositionLoadFailure,
} from '../services/realStockPositionService'
import type { PurchasingStockPosition } from '../types/domain'

export type StockLoadState =
  | { status: 'loading' }
  | StockPositionLoadFailure
  | { status: 'ready'; positions: PurchasingStockPosition[] }

const unavailableMessage =
  'Warehouse stock levels are unavailable to Purchasing. Contact your warehouse manager for current quantities.'

export function useStockPositions(service: RealStockPositionReader) {
  const [state, setState] = useState<StockLoadState>(() =>
    service.getStockPositions
      ? { status: 'loading' }
      : { status: 'unavailable', message: unavailableMessage },
  )
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    if (!service.getStockPositions)
      return () => {
        active = false
      }
    service
      .getStockPositions()
      .then((positions) => {
        // Another request on this page may already have found that the session expired.
        if (active)
          setState((current) =>
            current.status === 'unauthorized' ? current : { status: 'ready', positions },
          )
      })
      .catch((error: unknown) => {
        if (active) setState(classifyStockPositionFailure(error))
      })
    return () => {
      active = false
    }
  }, [service, attempt])

  const reload = () => {
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }

  /** An expired session needs a new sign-in, so the whole page shows that message. */
  const showExpiredSession = useCallback((error: unknown): boolean => {
    if (!(error instanceof PurchasingApiError && error.status === 401)) return false
    setState(classifyStockPositionFailure(error))
    return true
  }, [])

  return { state, reload, showExpiredSession }
}
