import { useState, type FormEvent } from 'react'
import { priorities } from '../../branch-staff/services/staffRules'
import { RequestLines } from '../components/requests/RequestLines'
import { emptyRequestLine, noteLimit, warehouseRequestError } from '../services/branchRules'
import { requestDate } from '../services/requests'
import type { StockLine } from '../types/branchTypes'
import type { SaveBranchRecord, Workspace } from './branchApi'
import { ManagerDialog } from './ManagerDialog'

const empty = { title: '', priority: 'Medium', requiredOn: '', reason: '', additionalNotes: '' }
type Props = { data: Workspace; save: SaveBranchRecord; error?: string }

export function WarehouseRequest({ data, save, error }: Props) {
  const [stage, setStage] = useState<'closed' | 'edit' | 'confirm' | 'sent'>('closed')
  const [form, setForm] = useState(empty)
  const [lines, setLines] = useState<StockLine[]>([emptyRequestLine])
  const [problem, setProblem] = useState('')
  const [receipt, setReceipt] = useState('')
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const destination = data.warehouses.find((warehouse) => warehouse.central)
  const products = (data.warehouseCatalog ?? []).filter(
    (p) => p.warehouseId === destination?.id && p.status === 'Active',
  )
  const stocks = new Map(data.stocks.map((stock) => [stock.skuId, stock.quantity]))
  const selected = lines.map((line) => products.find((product) => product.sku === line.sku))

  function close() {
    if (sending) return
    setProblem('')
    setFailed(false)
    setStage('closed')
    setForm(empty)
    setLines([emptyRequestLine])
    setReceipt('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending || !destination) return
    const issue =
      warehouseRequestError(lines) ||
      (!form.title.trim() || !form.reason.trim()
        ? 'Enter a title and a reason for the request.'
        : '') ||
      (form.requiredOn < requestDate() ? 'Select a delivery date of today or later.' : '') ||
      (selected.some((product) => !product)
        ? 'Choose an available warehouse product for each line.'
        : '')
    setProblem(issue)
    setFailed(false)
    if (issue) {
      setStage('edit')
      return
    }
    if (stage === 'edit') {
      setStage('confirm')
      return
    }
    if (stage !== 'confirm') return
    setSending(true)
    const saved = await save(
      'warehouse-requests',
      'POST',
      {
        ...form,
        title: form.title.trim(),
        reason: form.reason.trim(),
        additionalNotes: form.additionalNotes.trim() || null,
        destinationId: destination.id,
        lines: lines.map((line, i) => ({
          skuId: selected[i]?.skuId ?? null,
          sku: line.sku,
          quantity: line.quantity,
        })),
      },
      setReceipt,
    )
    setSending(false)
    if (saved) setStage('sent')
    else setFailed(true)
  }

  const title =
    stage === 'sent'
      ? 'Stock request sent'
      : stage === 'confirm'
        ? 'Confirm stock request'
        : 'New warehouse stock request'
  return (
    <>
      <button type="button" className="bmi-button brq-new" onClick={() => setStage('edit')}>
        ＋ New stock request
      </button>
      {stage !== 'closed' && (
        <ManagerDialog key={stage} title={title} onClose={close}>
          <form
            className="brq-content"
            onChange={() => setProblem('')}
            onSubmit={(event) => void submit(event)}
          >
            <p>
              {data.member.name} → {destination?.name ?? 'Central warehouse unavailable'}
            </p>
            {stage === 'edit' ? (
              <>
                <div className="brq-info">
                  <label className="brq-full">
                    Request title
                    <input
                      required
                      maxLength={120}
                      value={form.title}
                      onChange={(event) => setForm({ ...form, title: event.target.value })}
                    />
                  </label>
                  <label>
                    Priority
                    <select
                      value={form.priority}
                      onChange={(event) => setForm({ ...form, priority: event.target.value })}
                    >
                      {priorities.map((priority) => (
                        <option key={priority}>{priority}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Required delivery date
                    <input
                      type="date"
                      min={requestDate()}
                      required
                      value={form.requiredOn}
                      onChange={(event) => setForm({ ...form, requiredOn: event.target.value })}
                    />
                  </label>
                </div>
                {products.length ? (
                  <RequestLines
                    showStock
                    lines={lines}
                    setLines={(next) => {
                      setProblem('')
                      setLines(next)
                    }}
                    products={products.map((p) => ({
                      ...p,
                      available: p.skuId ? stocks.get(p.skuId) : undefined,
                    }))}
                  />
                ) : (
                  <p role="alert">
                    No eligible central warehouse products are available for this branch.
                  </p>
                )}
                <label>
                  Reason for request
                  <textarea
                    required
                    rows={3}
                    maxLength={noteLimit}
                    value={form.reason}
                    onChange={(event) => setForm({ ...form, reason: event.target.value })}
                  />
                </label>
                <label>
                  Additional notes (optional)
                  <textarea
                    rows={2}
                    maxLength={noteLimit}
                    value={form.additionalNotes}
                    onChange={(event) => setForm({ ...form, additionalNotes: event.target.value })}
                  />
                </label>
              </>
            ) : (
              <>
                {stage === 'sent' && (
                  <p role="status">
                    Submitted for warehouse review.{receipt && ' Reference ' + receipt}
                  </p>
                )}
                <h3>{form.title}</h3>
                <p>
                  {form.priority} priority · Required by {form.requiredOn}
                </p>
                <p>{form.reason}</p>
                {form.additionalNotes && <p>{form.additionalNotes}</p>}
                <div>
                  {lines.map((line) => (
                    <div className="bp-detail" key={line.sku}>
                      <span>
                        {line.name} · {line.sku}
                      </span>
                      <strong>{line.quantity} units</strong>
                    </div>
                  ))}
                </div>
              </>
            )}
            {(problem || failed) && (
              <p role="alert">
                {problem ||
                  error ||
                  'Could not confirm submission. Check the request list before retrying.'}
              </p>
            )}
            {stage !== 'sent' && (
              <div className="brq-actions">
                {stage === 'confirm' && (
                  <button
                    className="bp-secondary"
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      setFailed(false)
                      setStage('edit')
                    }}
                  >
                    Edit request
                  </button>
                )}
                <button className="bp-primary" type="submit" disabled={sending || !products.length}>
                  {stage === 'edit' ? 'Review request' : sending ? 'Sending…' : 'Confirm and send'}
                </button>
              </div>
            )}
          </form>
        </ManagerDialog>
      )}
    </>
  )
}
