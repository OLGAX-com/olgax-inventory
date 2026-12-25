import { useCallback, useRef, useState } from 'react'
import type { PurchasingQuotationHistory, PurchasingWorkspaceService } from '../types/domain'

type HistoryState = {
  history: PurchasingQuotationHistory[] | null
  error: string
  loading: boolean
}
const closed: HistoryState = { history: null, error: '', loading: false }

/** Loads the revisions of one quotation. An answer for a quotation that is no longer open is ignored. */
export function useQuotationHistory(service: PurchasingWorkspaceService) {
  const [state, setState] = useState(closed)
  // Changes with every open and close, so it also resets the revision chosen for comparison.
  const [attempt, setAttempt] = useState(0)
  const latestAttempt = useRef(0)

  const startAttempt = useCallback((next: HistoryState) => {
    latestAttempt.current += 1
    setAttempt(latestAttempt.current)
    setState(next)
    return latestAttempt.current
  }, [])

  const close = useCallback(() => {
    startAttempt(closed)
  }, [startAttempt])

  const open = async (quotationId: string) => {
    const current = startAttempt({ ...closed, loading: true })
    let result: HistoryState
    try {
      if (!service.getQuotationHistory) throw new Error('Quotation record history is unavailable.')
      result = { ...closed, history: await service.getQuotationHistory(quotationId) }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Quotation history could not be loaded.'
      result = { ...closed, error: message }
    }
    if (latestAttempt.current === current) setState(result)
  }

  return { ...state, attempt, open, close }
}
