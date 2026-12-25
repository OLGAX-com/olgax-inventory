import { useEffect, useState } from 'react'
import { kpiDateRangeError } from './kpiCalculator'
import { fetchRealKpiDashboard } from './kpiService'
import type { KpiDashboardResponse, KpiDateFilter } from './kpiTypes'

/** Loads the KPI dashboard from the API. Demo mode passes enabled = false and gets no data. */
export function useRealKpiDashboard({
  enabled,
  authToken,
  filter,
  onExpired,
}: {
  enabled: boolean
  authToken?: string
  filter: KpiDateFilter
  onExpired?: () => void
}) {
  const [data, setData] = useState<KpiDashboardResponse | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [loadedKey, setLoadedKey] = useState('')

  // The last result stays on screen while the dates are wrong, so the user can correct them.
  const rangeError = kpiDateRangeError(filter)
  const requestKey = `${retry}|${filter.preset}|${filter.warehouseId}|${filter.customFrom}|${filter.customTo}`
  const loading = enabled && !rangeError && loadedKey !== requestKey

  useEffect(() => {
    if (!enabled || rangeError) return
    let cancelled = false
    fetchRealKpiDashboard(authToken || '', filter, () => {
      if (!cancelled) onExpired?.()
    })
      .then((dashboard) => {
        if (cancelled) return
        if (dashboard.mode !== 'real') throw new Error('Unexpected KPI data source.')
        setData(dashboard)
        setError('')
        setLoadedKey(requestKey)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setError(reason instanceof Error ? reason.message : 'Unable to load the warehouse KPIs.')
        setLoadedKey(requestKey)
      })
    return () => {
      cancelled = true
    }
  }, [enabled, rangeError, authToken, filter, requestKey, onExpired])

  return { data, error, loading, rangeError, reload: () => setRetry((count) => count + 1) }
}
