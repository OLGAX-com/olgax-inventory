import { useState } from 'react'
import { DefinitionList, Panel } from '../components/WorkspaceUI'
import type { PurchasingQuotation, PurchasingQuotationHistory } from '../types/domain'
import { pairQuotationLines } from '../utils/quotationForm'
import { dateLabel } from '../utils/workspace'

/** Shows every saved revision and compares one of them with the current record. */
export function QuotationHistory({
  quotation,
  history,
  error,
  loading,
  onRetry,
}: {
  quotation: PurchasingQuotation
  /** Null until the user opens the history. */
  history: PurchasingQuotationHistory[] | null
  error: string
  loading: boolean
  onRetry: () => void
}) {
  const [comparedNumber, setComparedNumber] = useState<number | null>(null)
  const comparedRevision = history?.find((item) => item.revision === comparedNumber)
  return (
    <Panel
      title="Quotation record history"
      subtitle="Each entry is an immutable snapshot of the Purchasing record after a successful save. It does not assert a Supplier-issued revision."
    >
      {loading && <p role="status">Loading saved record history…</p>}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}
      {history === null && !error && (
        <p className="p01-muted">Choose View record history to load saved versions.</p>
      )}
      {history && history.length === 0 && (
        <p className="p01-empty" role="status">
          No record history is available.
        </p>
      )}
      {history && history.length > 0 && (
        <ol className="p-revision-timeline">
          {history.map((item) => (
            <li key={item.revision}>
              <h3>Record revision {item.revision}</h3>
              <p>
                <strong>{item.changedByUsername}</strong> ·{' '}
                {new Date(item.changedAtUtc).toISOString()} UTC
              </p>
              <p>
                {item.supplierNameSnapshot} · {item.currencyCode} · {item.lines.length} product
                lines · quote dated {dateLabel(item.quotationDate)}
              </p>
              <button
                type="button"
                onClick={() => setComparedNumber(item.revision)}
                disabled={item.revision === quotation.revision}
              >
                Compare with current record
              </button>
            </li>
          ))}
        </ol>
      )}
      {comparedRevision && <RevisionComparison revision={comparedRevision} current={quotation} />}
    </Panel>
  )
}

function RevisionComparison({
  revision,
  current,
}: {
  revision: PurchasingQuotationHistory
  current: PurchasingQuotation
}) {
  const pairs = pairQuotationLines(revision.lines, current.lines)
  return (
    <>
      <h3>
        Revision {revision.revision} compared with current revision {current.revision}
      </h3>
      <DefinitionList
        items={[
          [
            'Supplier snapshot',
            `${revision.supplierNameSnapshot} (${revision.supplierExternalId})`,
          ],
          [
            'Current supplier snapshot',
            `${current.supplierNameSnapshot} (${current.supplierExternalId})`,
          ],
          [
            'Quotation date',
            `${dateLabel(revision.quotationDate)} → ${dateLabel(current.quotationDate)}`,
          ],
          ['Currency', `${revision.currencyCode} → ${current.currencyCode}`],
          ['Product line count', `${revision.lines.length} → ${current.lines.length}`],
        ]}
      />
      <div className="p-table-wrap">
        <table className="p-table">
          <caption className="p01-sr-only">Historical and current quotation line values</caption>
          <thead>
            <tr>
              <th scope="col">Product / unit</th>
              <th scope="col">Historical quantity</th>
              <th scope="col">Current quantity</th>
              <th scope="col">Historical unit price</th>
              <th scope="col">Current unit price</th>
              <th scope="col">Historical availability</th>
              <th scope="col">Current availability</th>
            </tr>
          </thead>
          <tbody>
            {pairs.map(({ key, unit, oldLine, currentLine }) => (
              <tr key={key}>
                <th scope="row">
                  {oldLine?.productNameSnapshot ?? currentLine?.productNameSnapshot} · {unit}
                </th>
                <td>{oldLine?.quotedQuantity ?? 'Not present'}</td>
                <td>{currentLine?.quotedQuantity ?? 'Not present'}</td>
                <td>{oldLine ? `${revision.currencyCode} ${oldLine.unitPrice}` : 'Not present'}</td>
                <td>
                  {currentLine ? `${current.currencyCode} ${currentLine.unitPrice}` : 'Not present'}
                </td>
                <td>{oldLine?.availableQuantity ?? 'Not stated'}</td>
                <td>{currentLine?.availableQuantity ?? 'Not stated'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="p-caution">
        Recorded values are shown as entered. Currency and unit differences are not converted or
        ranked.
      </p>
    </>
  )
}
