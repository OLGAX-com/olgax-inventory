export type ChatPollingOptions = {
  isVisible: () => boolean
  subscribeVisibility: (listener: () => void) => () => void
  onError: (error: unknown) => void
  schedule?: (callback: () => void, delay: number) => ReturnType<typeof setTimeout>
  cancel?: (timer: ReturnType<typeof setTimeout>) => void
  initialDelay?: number
  maximumDelay?: number
}

export function startChatPolling(
  poll: (signal: AbortSignal) => Promise<void>,
  options: ChatPollingOptions,
): () => void {
  const schedule = options.schedule ?? ((callback, delay) => setTimeout(callback, delay))
  const cancel = options.cancel ?? ((timer) => clearTimeout(timer))
  const initialDelay = options.initialDelay ?? 5000
  const maximumDelay = options.maximumDelay ?? 30000
  let delay = initialDelay
  let timer: ReturnType<typeof setTimeout> | undefined
  let activeRequest: AbortController | undefined
  let inFlight = false
  let stopped = false

  const queue = () => {
    if (!stopped)
      timer = schedule(() => {
        void run()
      }, delay)
  }
  const run = async () => {
    if (stopped || inFlight) return
    if (!options.isVisible()) {
      queue()
      return
    }
    inFlight = true
    activeRequest = new AbortController()
    try {
      await poll(activeRequest.signal)
      delay = initialDelay
    } catch (error) {
      if (!activeRequest.signal.aborted) {
        options.onError(error)
        delay = Math.min(Math.max(initialDelay, delay * 2), maximumDelay)
      }
    } finally {
      activeRequest = undefined
      inFlight = false
      queue()
    }
  }
  const visibilityChanged = () => {
    if (stopped) return
    if (!options.isVisible()) {
      activeRequest?.abort()
      return
    }
    if (timer !== undefined) cancel(timer)
    timer = undefined
    delay = 0
    void run()
  }
  const unsubscribe = options.subscribeVisibility(visibilityChanged)
  queue()

  return () => {
    stopped = true
    if (timer !== undefined) cancel(timer)
    activeRequest?.abort()
    unsubscribe()
  }
}

/** Polling pauses while the browser tab is hidden and starts again when the user returns. */
export const pageVisibility: Pick<ChatPollingOptions, 'isVisible' | 'subscribeVisibility'> = {
  isVisible: () => !document.hidden,
  subscribeVisibility: (listener) => {
    document.addEventListener('visibilitychange', listener)
    return () => document.removeEventListener('visibilitychange', listener)
  },
}
