import { Panel } from '../components/WorkspaceUI'
import type { PurchaseOrderRevision } from '../types/domain'
import { utcLabel } from '../utils/workspace'
import { RevisionComparison } from './RevisionComparison'
import { DraftSnapshot } from './RevisionSnapshots'
import type { Revisions } from './useRevisions'

export function DraftTimeline({
  title,
  history,
}: {
  title: string
  history: Revisions<PurchaseOrderRevision>
}) {
  const { revisions, state } = history
  return (
    <Panel
      title={title}
      subtitle="Each snapshot records the state saved by its authenticated user at the displayed UTC timestamp."
    >
      {state === 'idle' && <p>Choose "View revisions" for this Draft to load its saved history.</p>}
      {state === 'loading' && <p role="status">Loading revision history…</p>}
      {state === 'error' && (
        <div role="alert">
          <p>Revision history could not be loaded. No sample history was substituted.</p>
          <button type="button" onClick={() => void history.load(history.recordId)}>
            Retry
          </button>
        </div>
      )}
      {state === 'ready' && revisions.length === 0 && (
        <p className="p01-empty" role="status">
          No revisions were recorded for this Draft. Existing records are not backfilled with
          invented actor or change data.
        </p>
      )}
      {state === 'ready' && revisions.length > 0 && (
        <>
          <ol className="p-revision-timeline">
            {revisions.map((revision) => (
              <li key={revision.id}>
                <h3>Revision {revision.revision}</h3>
                <p>
                  <strong>{revision.changedByUsername}</strong> | {utcLabel(revision.changedAtUtc)}
                </p>
                <ul>
                  {revision.changes.map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
                <button type="button" onClick={() => history.inspect(revision)}>
                  Inspect snapshot
                </button>
              </li>
            ))}
          </ol>
          <RevisionComparison
            title="Compare revisions"
            label="Compare Draft revisions"
            history={history}
            renderSnapshot={(revision) => <DraftSnapshot revision={revision} />}
          />
        </>
      )}
    </Panel>
  )
}
