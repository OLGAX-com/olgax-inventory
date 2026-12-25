import { useCallback, useRef, useState } from 'react'

export type RevisionState = 'idle' | 'loading' | 'ready' | 'error'

/**
 * Loads the saved revisions of one record and remembers which two are compared. Draft orders and
 * quotations both use it. `loadRevisions` must be stable (useCallback).
 */
export function useRevisions<Revision extends { revision: number }>(
  loadRevisions: (recordId: string) => Promise<Revision[]>,
  initialRecordId = '',
) {
  const [recordId, setRecordId] = useState(initialRecordId)
  const [revisions, setRevisions] = useState<Revision[]>([])
  const [state, setState] = useState<RevisionState>('idle')
  const [error, setError] = useState<unknown>(null)
  const [olderNumber, setOlderNumber] = useState('')
  const [newerNumber, setNewerNumber] = useState('')
  const latestRequest = useRef(0)

  const load = useCallback(
    async (id: string) => {
      // A slow answer for a record that is no longer selected must not replace the new one.
      const request = ++latestRequest.current
      setRecordId(id)
      setRevisions([])
      setState('loading')
      try {
        const result = await loadRevisions(id)
        if (request !== latestRequest.current) return
        setRevisions(result)
        setOlderNumber(String(result.at(-2)?.revision ?? ''))
        setNewerNumber(String(result.at(-1)?.revision ?? ''))
        setState('ready')
      } catch (failure) {
        if (request !== latestRequest.current) return
        setError(failure)
        setState('error')
      }
    },
    [loadRevisions],
  )

  /** Compares the chosen revision with the latest one. */
  const inspect = (revision: Revision) => {
    setOlderNumber(String(revision.revision))
    if (revisions.length > 1) setNewerNumber(String(revisions[revisions.length - 1].revision))
  }

  return {
    recordId,
    revisions,
    state,
    error,
    olderNumber,
    newerNumber,
    setOlderNumber,
    setNewerNumber,
    load,
    inspect,
  }
}

export type Revisions<Revision extends { revision: number }> = ReturnType<
  typeof useRevisions<Revision>
>
