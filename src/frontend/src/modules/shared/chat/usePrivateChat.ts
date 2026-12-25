import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { errorText } from '../../../utils/errorText'
import { pageVisibility, startChatPolling } from '../../purchasing/chat/polling'
import type { ChatSnapshot, PrivateChatService } from '../../purchasing/chat/types'
import { ChatSessionContext } from './chatSessionContext'

type ChatState = {
  snapshot: ChatSnapshot | null
  loading: boolean
  error: string
  activeContactId: string
}

const loadingState: ChatState = { snapshot: null, loading: true, error: '', activeContactId: '' }

/**
 * Loads the chat, checks for new messages and runs the actions of the user.
 * An action always wins: a check that was running at the same time is cancelled or ignored.
 */
export function usePrivateChat(service: PrivateChatService, polling: boolean) {
  const portal = useContext(ChatSessionContext)
  const publish = portal?.publish
  const registerPoll = portal?.register
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(loadingState)
  const [pollingWarning, setPollingWarning] = useState('')
  const { snapshot, loading, error, activeContactId } = state

  const actionPending = useRef(false)
  const actionVersion = useRef(0)
  const pollRequest = useRef<AbortController | null>(null)

  // Another service means another account, so its messages must disappear at once.
  const [loaded, setLoaded] = useState({ service, attempt })
  if (loaded.service !== service || loaded.attempt !== attempt) {
    setLoaded({ service, attempt })
    setState(loadingState)
  }

  useEffect(
    () => () => {
      actionVersion.current++
      actionPending.current = false
      pollRequest.current?.abort()
    },
    [service],
  )

  useEffect(() => {
    const controller = new AbortController()
    service
      .load(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        publish?.(data)
        setState({
          snapshot: data,
          loading: false,
          error: '',
          activeContactId: data.selectedContactId ?? data.conversations[0]?.contactId ?? '',
        })
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setState({
            ...loadingState,
            loading: false,
            error: errorText(reason, 'Private Chat is unavailable.'),
          })
      })
    return () => controller.abort()
  }, [service, attempt, publish])

  const showSnapshot = useCallback(
    (next: ChatSnapshot, contactId?: string) => {
      publish?.(next)
      setState((current) => ({
        ...current,
        snapshot: next,
        error: '',
        activeContactId: contactId ?? current.activeContactId,
      }))
      setPollingWarning('')
    },
    [publish],
  )

  useEffect(() => {
    const { refresh } = service
    if (!polling || !refresh) return

    const poll = async (signal: AbortSignal) => {
      if (loading || error || actionPending.current) return
      const version = actionVersion.current
      const controller = new AbortController()
      const abort = () => controller.abort()
      pollRequest.current = controller
      if (signal.aborted) abort()
      else signal.addEventListener('abort', abort, { once: true })
      const isCurrent = () => !controller.signal.aborted && version === actionVersion.current
      try {
        let next = await refresh(activeContactId, controller.signal)
        let contactId = next.conversations.some((item) => item.contactId === activeContactId)
          ? activeContactId
          : ''
        const firstContactId = next.conversations[0]?.contactId
        // The first message of a new user opens its conversation.
        if (!activeContactId && firstContactId && isCurrent()) {
          next = await service.open(firstContactId, controller.signal)
          contactId = firstContactId
        }
        if (isCurrent()) showSnapshot(next, contactId)
      } catch (reason) {
        if (!isCurrent()) return
        setPollingWarning(errorText(reason, 'Messages could not refresh.'))
        // The polling timer waits longer after a failure.
        throw reason
      } finally {
        signal.removeEventListener('abort', abort)
        if (pollRequest.current === controller) pollRequest.current = null
      }
    }

    // Inside a portal the unread counter already polls. Both share one timer.
    const stop = registerPoll
      ? registerPoll(poll)
      : startChatPolling(poll, { ...pageVisibility, onError: () => undefined })
    return () => {
      pollRequest.current?.abort()
      stop()
    }
  }, [activeContactId, service, polling, loading, error, registerPoll, showSnapshot])

  /** Runs one action at a time. The contact becomes the open conversation when it succeeds. */
  const runAction = async (action: () => Promise<ChatSnapshot>, contactId?: string) => {
    if (actionPending.current) throw new Error('Wait for the current chat action to finish.')
    actionPending.current = true
    const version = ++actionVersion.current
    pollRequest.current?.abort()
    try {
      const next = await action()
      if (version === actionVersion.current) showSnapshot(next, contactId)
    } finally {
      if (version === actionVersion.current) actionPending.current = false
    }
  }

  const resetDemo = async () => {
    try {
      showSnapshot(await service.reset())
    } catch (reason) {
      const message = errorText(reason, 'Could not reset chat.')
      setState((current) => ({ ...current, error: message }))
    }
  }

  return {
    snapshot,
    loading,
    error,
    activeContactId,
    pollingWarning,
    retry: () => setAttempt((value) => value + 1),
    runAction,
    resetDemo,
  }
}
