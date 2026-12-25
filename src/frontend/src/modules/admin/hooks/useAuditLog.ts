import { useEffect, useMemo, useState } from 'react'
import { AuthServiceError } from '../../../services/auth'
import type {
  AuditViewState,
  RealAuditDetails,
  RealAuditPage,
  RealAuditService,
} from '../types/auditTypes'

/** Waits until the user stops typing before the search is sent. */
const searchDelayMs = 200

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Audit records could not be loaded. Retry.'

/** Loads one page of the audit history. The answer of an older request is never shown. */
export function useAuditPage(service: RealAuditService, view: AuditViewState) {
  const { filters, page, asOfUtc } = view
  const [attempt, setAttempt] = useState(0)
  const request = useMemo(
    () => ({ service, attempt, filters, page, asOfUtc }),
    [service, attempt, filters, page, asOfUtc],
  )
  const [result, setResult] = useState<{
    request: typeof request
    page?: RealAuditPage
    error?: string
  }>()

  useEffect(() => {
    const controller = new AbortController()
    const show = (answer: { page?: RealAuditPage; error?: string }) => {
      if (!controller.signal.aborted) setResult({ request, ...answer })
    }
    const timer = window.setTimeout(() => {
      request.service
        .list({ ...request, selectedId: null }, controller.signal)
        .then((loaded) => show({ page: loaded }))
        .catch((error: unknown) => show({ error: messageOf(error) }))
    }, searchDelayMs)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [request])

  const current = result?.request === request ? result : undefined
  return {
    loading: !current,
    page: current?.page,
    error: current?.error,
    retry: () => setAttempt((value) => value + 1),
  }
}

/** Loads the details of the selected event again whenever the list or the selection changes. */
export function useAuditDetails(
  service: RealAuditService,
  page: RealAuditPage | undefined,
  eventId: string | undefined,
) {
  const [attempt, setAttempt] = useState(0)
  const request = useMemo(
    () => (page && eventId ? { service, attempt, page, eventId } : null),
    [service, attempt, page, eventId],
  )
  const [result, setResult] = useState<{
    request: typeof request
    details?: RealAuditDetails
    error?: string
    accessLost?: boolean
  }>()

  useEffect(() => {
    if (!request) return
    const controller = new AbortController()
    request.service
      .get(request.eventId, controller.signal)
      .then((details) => {
        if (!controller.signal.aborted) setResult({ request, details })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const accessLost = error instanceof AuthServiceError
        setResult({ request, error: messageOf(error), accessLost })
      })
    return () => controller.abort()
  }, [request])

  const current = request && result?.request === request ? result : undefined
  return {
    loading: !!request && !current,
    details: current?.details,
    error: current?.error,
    /** The session or the Admin role was refused, so the list must not stay visible either. */
    accessLost: current?.accessLost ?? false,
    retry: () => setAttempt((value) => value + 1),
  }
}
