import { useEffect, useState } from 'react'
import { Panel } from '../components/WorkspaceUI'
import type { PurchaseOrderRevision, PurchasingWorkspaceService } from '../types/domain'

type HistoryState = { status: 'loading' | 'ready' | 'error'; revisions: PurchaseOrderRevision[] }

/** Read-only list of every saved version of one draft. The server never changes an old revision. */
export function DraftRevisionHistory({
  orderId,
  service,
}: {
  orderId: string
  service: PurchasingWorkspaceService
}) {
  const [state, setState] = useState<HistoryState>({ status: 'loading', revisions: [] })
  const [attempt, setAttempt] = useState(0)
  const { revisions } = state

  useEffect(() => {
    let active = true
    const load = async () => {
      let next: HistoryState = { status: 'error', revisions: [] }
      try {
        if (service.getRevisionHistory)
          next = { status: 'ready', revisions: await service.getRevisionHistory(orderId) }
      } catch {
        // The page shows the error state with a Retry button.
      }
      if (active) setState(next)
    }
    void load()
    return () => {
      active = false
    }
  }, [orderId, service, attempt])

  const retry = () => {
    setState({ status: 'loading', revisions: [] })
    setAttempt((value) => value + 1)
  }

  return (
    <Panel
      title="Revision history"
      subtitle="Each recorded Draft revision is read-only and tied to the authenticated user who saved it."
    >
      {state.status === 'loading' && <p role="status">Loading revision history…</p>}
      {state.status === 'error' && (
        <div role="alert">
          <p>Revision history could not be loaded. No demo history was used.</p>
          <button type="button" onClick={retry}>
            Retry
          </button>
        </div>
      )}
      {state.status === 'ready' && revisions.length === 0 && (
        <p className="p01-empty" role="status">
          No revisions are available. Existing revisions from before history tracking are not
          reconstructed.
        </p>
      )}
      {revisions.length > 0 && (
        <ol className="p-revision-timeline">
          {revisions.map((revision) => (
            <li key={revision.id}>
              <h3>Revision {revision.revision}</h3>
              <p>
                <strong>{revision.changedByUsername}</strong> ·{' '}
                {utcTimestamp(revision.changedAtUtc)}
              </p>
              <ul>
                {revision.changes.map((change) => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
              <p>
                {revision.supplierName} → {revision.warehouseName}; {revision.lines.length} saved
                line(s).
              </p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}

function utcTimestamp(value: string): string {
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.valueOf()) ? 'Invalid timestamp' : `${timestamp.toISOString()} UTC`
}
