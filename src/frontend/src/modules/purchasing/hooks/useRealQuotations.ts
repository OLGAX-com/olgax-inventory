import { useCallback, useEffect, useState } from 'react'
import type { PurchasingQuotation, PurchasingWorkspaceService } from '../types/domain'
import { PurchasingApiError } from '../services/realPurchasingService'

export type RealQuotationState =
  | { status: 'loading' }
  | { status: 'ready'; quotations: PurchasingQuotation[] }
  | { status: 'error'; unauthorized: boolean; message: string }

export function useRealQuotations(service: PurchasingWorkspaceService) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<RealQuotationState>({ status: 'loading' })

  useEffect(() => {
    let active = true
    const load = service.getQuotations
      ? service.getQuotations()
      : Promise.reject(new PurchasingApiError('The Purchasing quotation API is unavailable.', 501))

    load
      .then((quotations) => {
        if (active) setState({ status: 'ready', quotations })
      })
      .catch((error: unknown) => {
        if (!active) return
        const status = error instanceof PurchasingApiError ? error.status : 0
        const unauthorized = status === 401 || status === 403
        const message =
          status === 401
            ? 'Your session may have expired. Sign in again to view saved quotations.'
            : status === 403
              ? 'Your account is not authorized to view saved quotations.'
              : error instanceof Error
                ? error.message
                : 'Saved quotations could not be loaded.'
        setState({ status: 'error', unauthorized, message })
      })

    return () => {
      active = false
    }
  }, [service, attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }, [])

  return { state, retry }
}
