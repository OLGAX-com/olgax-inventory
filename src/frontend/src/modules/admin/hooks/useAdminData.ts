import { useCallback, useEffect, useRef, useState } from 'react'

export type LoadState<T> =
  { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: T }

/**
 * Loads the data of one page. "load" must be a stable function, for example a service method.
 * reload never throws: after a save, a failed reload shows the page error and not a form error.
 */
export function useAdminData<T>(
  load: (signal?: AbortSignal) => Promise<T>,
  fallbackMessage: string,
) {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' })
  // Only the answer of the newest request is used.
  const requestNumber = useRef(0)

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      const request = ++requestNumber.current
      let next: LoadState<T>
      try {
        next = { status: 'ready', data: await load(signal) }
      } catch (error) {
        next = {
          status: 'error',
          message: error instanceof Error ? error.message : fallbackMessage,
        }
      }
      if (request !== requestNumber.current || signal?.aborted) return null
      setState(next)
      return next.status === 'ready' ? next.data : null
    },
    [load, fallbackMessage],
  )

  useEffect(() => {
    const controller = new AbortController()
    void Promise.resolve().then(() => reload(controller.signal))
    return () => controller.abort()
  }, [reload])

  const retry = () => {
    setState({ status: 'loading' })
    void reload()
  }
  /** Shows data that a save already returned, without another request. */
  const setData = (data: T) => setState({ status: 'ready', data })
  return { state, data: state.status === 'ready' ? state.data : null, reload, retry, setData }
}
