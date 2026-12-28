import { useState } from 'react'
import type { SaveBranchRecord, Workspace } from '../../real/branchApi'
import { ManagerDialog } from '../../real/ManagerDialog'
import { noteLimit } from '../../services/branchRules'
import { requestTime, type RequestRow } from '../../services/requests'

export function RequestStatus({ value }: { value: string }) {
  const tone =
    value === 'Rejected'
      ? 'red'
      : value === 'Pending'
        ? 'amber'
        : value === 'Approved' || value === 'Fulfilled'
          ? 'green'
          : 'blue'
  return (
    <span className="bmi-badge" data-tone={tone}>
      {value}
    </span>
  )
}

type Props = {
  row: RequestRow
  branch: Workspace['member']
  save: SaveBranchRecord
  error?: string
  onClose: () => void
}

export function RequestDetails({ row, branch, save, error, onClose }: Props) {
  const [comment, setComment] = useState('')
  const [problem, setProblem] = useState('')
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function review(status: 'Approved' | 'Rejected') {
    if (status === 'Rejected' && !comment.trim()) {
      setProblem('Enter a reason before rejecting this request.')
      return
    }
    setSending(true)
    setFailed(false)
    const saved = await save('entries/' + row.id, 'PATCH', {
      status,
      comment: comment.trim() || null,
    })
    setSending(false)
    if (saved) onClose()
    else setFailed(true)
  }

  return (
    <ManagerDialog title="Request details" onClose={onClose}>
      <div className="brq-content">
        <div className="brq-summary">
          <h3>{row.title}</h3>
          <RequestStatus value={row.status} />
        </div>
        <dl className="brq-info">
          <div>
            <dt>Request reference</dt>
            <dd>{row.id}</dd>
          </div>
          <div>
            <dt>Branch</dt>
            <dd>
              {branch.name} · {branch.code}
            </dd>
          </div>
          <div>
            <dt>
              {row.type} ·{' '}
              {row.priority === '—' ? 'Priority unavailable' : row.priority + ' priority'}
            </dt>
            <dd>
              {row.owner} · {requestTime(row.created)}
            </dd>
          </div>
          <div>
            <dt>Sent to</dt>
            <dd>
              {row.destination}
              {row.code && ' · ' + row.code}
            </dd>
          </div>
          {row.requiredOn && (
            <div>
              <dt>Required delivery</dt>
              <dd>{row.requiredOn}</dd>
            </div>
          )}
          <div>
            <dt>Last updated</dt>
            <dd>{requestTime(row.updated)}</dd>
          </div>
          <div className="brq-full">
            <dt>Reason</dt>
            <dd>{row.reason || 'No reason recorded'}</dd>
          </div>
          {row.notes && (
            <div className="brq-full">
              <dt>Additional notes</dt>
              <dd>{row.notes}</dd>
            </div>
          )}
        </dl>
        <div className="bmi-scroll" role="region" aria-label="Requested products" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>Product / SKU</th>
                <th>Requested</th>
                <th>Approved</th>
                {!row.staff && <th>Fulfilled</th>}
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {row.lines.map((line) => (
                <tr key={line.id}>
                  <td>
                    {line.name}
                    <small>{line.sku}</small>
                  </td>
                  <td>{line.requested}</td>
                  <td>{line.approved ?? '—'}</td>
                  {!row.staff && <td>{line.fulfilled}</td>}
                  <td>{line.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {row.staff && (
          <p>
            Branch approval records the decision for staff. Submit a separate warehouse request if
            stock is needed.
          </p>
        )}
        {row.staff && row.status === 'Pending' && (
          <div className="brq-review">
            <label>
              Review comment
              <textarea
                rows={3}
                maxLength={noteLimit}
                value={comment}
                placeholder="Required for rejection. Visible to the requester."
                onChange={(event) => {
                  setProblem('')
                  setComment(event.target.value)
                }}
              />
            </label>
            {(problem || failed) && (
              <p role="alert">
                {problem || error || 'Could not save the decision. Check the latest status.'}
              </p>
            )}
            <div className="brq-actions">
              <button
                type="button"
                disabled={sending}
                className="bp-secondary brq-reject"
                onClick={() => void review('Rejected')}
              >
                Reject
              </button>
              <button
                type="button"
                disabled={sending}
                className="bp-primary"
                onClick={() => void review('Approved')}
              >
                Approve
              </button>
            </div>
          </div>
        )}
        <section aria-label="Request history">
          <h4>Request history</h4>
          <ol className="brq-timeline">
            {row.history.map((step, index) => (
              <li key={step.id || 'legacy' + index}>
                <strong>
                  {step.stage} · {step.sku} · {step.quantity}{' '}
                  {step.quantity === 1 ? 'unit' : 'units'}
                </strong>
                <small>
                  {step.actor} ·{' '}
                  <time dateTime={step.occurredUtc}>{requestTime(step.occurredUtc)}</time>
                </small>
                {step.comment && !['Pending', 'Submitted'].includes(step.stage) && (
                  <p>{step.comment}</p>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </ManagerDialog>
  )
}
