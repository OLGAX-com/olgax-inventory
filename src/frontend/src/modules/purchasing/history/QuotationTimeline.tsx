import { Panel } from '../components/WorkspaceUI'
import { quotationAccessMessage } from '../hooks/useRealQuotations'
import type { PurchasingQuotationHistory } from '../types/domain'
import { dateLabel, utcLabel } from '../utils/workspace'
import { RevisionComparison } from './RevisionComparison'
import { QuotationSnapshot } from './RevisionSnapshots'
import type { Revisions } from './useRevisions'

export function QuotationTimeline({ history }: { history: Revisions<PurchasingQuotationHistory> }) {
  const { revisions, state } = history
  return (
    <Panel
      title="Quotation revision timeline"
      subtitle="History snapshots are immutable records returned by the Purchasing quotation history API."
    >
      {state === 'loading' && <p role="status">Loading quotation revisions…</p>}
      {state === 'error' && (
        <div role="alert">
          <p>
            {quotationAccessMessage(
              history.error,
              'quotation history',
              'Quotation revision history could not be loaded. No demo history was substituted.',
            )}
          </p>
          <button type="button" onClick={() => void history.load(history.recordId)}>
            Retry history request
          </button>
        </div>
      )}
      {state === 'ready' && revisions.length === 0 && (
        <p className="p01-empty" role="status">
          The API returned no saved quotation revisions.
        </p>
      )}
      {state === 'ready' && revisions.length > 0 && (
        <>
          <ol className="p-revision-timeline">
            {revisions.map((revision) => (
              <li key={`${history.recordId}-${revision.revision}`}>
                <h3>Revision {revision.revision}</h3>
                <p>
                  <strong>{revision.changedByUsername}</strong> | {utcLabel(revision.changedAtUtc)}
                </p>
                <p>
                  {revision.supplierNameSnapshot} · {revision.currencyCode} ·{' '}
                  {revision.lines.length} lines · dated {dateLabel(revision.quotationDate)}
                </p>
                <button type="button" onClick={() => history.inspect(revision)}>
                  Inspect snapshot
                </button>
              </li>
            ))}
          </ol>
          <RevisionComparison
            title="Compare quotation revisions"
            label="Compare quotation revisions"
            history={history}
            renderSnapshot={(revision) => <QuotationSnapshot revision={revision} />}
          />
        </>
      )}
    </Panel>
  )
}
