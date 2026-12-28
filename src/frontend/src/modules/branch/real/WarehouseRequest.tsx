import { useEffect, useRef, useState, type FormEvent } from 'react'
import { priorities } from '../../branch-staff/services/staffRules'
import { WarehouseProducts } from '../components/requests/WarehouseProducts'
import { noteLimit } from '../services/branchRules'
import { requestDate } from '../services/requests'
import { selectionError, type SelectedLine } from '../services/warehouseProducts'
import type {
  LoadProducts,
  SaveBranchRecord,
  WarehouseProducts as Catalog,
  Workspace,
} from './branchApi'
import { ManagerDialog } from './ManagerDialog'

const empty = { title: '', priority: 'Medium', requiredOn: '', reason: '', additionalNotes: '' }
type Props = { loadProducts: LoadProducts; data: Workspace; save: SaveBranchRecord; error?: string }

export function WarehouseRequest({ data, loadProducts, save, error }: Props) {
  const [stage, setStage] = useState<'closed' | 'edit' | 'confirm' | 'sent'>('closed')
  const [form, setForm] = useState(empty)
  const [lines, setLines] = useState<SelectedLine[]>([])
  const [problem, setProblem] = useState('')
  const [receipt, setReceipt] = useState('')
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [catalog, setCatalog] = useState<Catalog>()
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState('')
  const pending = useRef<AbortController | null>(null)
  const submission = useRef('')
  const destination = catalog?.warehouse
  const products = catalog?.products ?? []
  const stocks = new Map(data.stocks.map((stock) => [stock.skuId, stock.quantity]))
  const selected = lines.map((line) =>
    products.find((product) => product.stockItemId === line.stockItemId),
  )
  const invalid = selectionError(lines, products)
  const units = lines.reduce((sum, item) => sum + item.quantity, 0)

  useEffect(() => () => pending.current?.abort(), [])

  async function reload() {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    setFailure('')
    setProblem('')
    try {
      const next = await loadProducts(controller.signal)
      if (!controller.signal.aborted) setCatalog(next)
    } catch (reason) {
      if (controller.signal.aborted) return
      setCatalog(undefined)
      setFailure(reason instanceof Error ? reason.message : 'Could not load warehouse products.')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  function close() {
    if (sending) return
    setProblem('')
    setFailed(false)
    setStage('closed')
    setForm(empty)
    pending.current?.abort()
    setCatalog(undefined)
    setLines([])
    submission.current = ''
    setReceipt('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending || loading || failure || !destination) return
    const issue =
      invalid ||
      (!form.title.trim() || !form.reason.trim()
        ? 'Enter a title and a reason for the request.'
        : '') ||
      (form.requiredOn < requestDate() ? 'Select a delivery date of today or later.' : '')
    setProblem(issue)
    setFailed(false)
    if (issue) {
      setStage('edit')
      return
    }
    if (stage === 'edit') {
      if (!submission.current) submission.current = crypto.randomUUID()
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
        submissionId: submission.current,
        destinationId: destination.id,
        lines: lines.map((line, i) => ({
          stockItemId: line.stockItemId,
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
      <button
        type="button"
        className="bmi-button brq-new"
        onClick={() => {
          setStage('edit')
          void reload()
        }}
      >
        ＋ New stock request
      </button>
      {stage !== 'closed' && (
        <ManagerDialog key={stage} title={title} onClose={close}>
          <form
            className="brq-content"
            onChange={(event) => {
              if (event.target instanceof HTMLInputElement && event.target.type === 'search') return
              setProblem('')
              submission.current = ''
            }}
            onSubmit={(event) => void submit(event)}
          >
            <p>
              {data.member.name} → {destination?.name ?? 'Central Warehouse'}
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
                <WarehouseProducts
                  products={products}
                  stocks={stocks}
                  lines={lines}
                  loading={loading}
                  failure={failure}
                  reload={() => void reload()}
                  update={(next) => {
                    setProblem('')
                    submission.current = ''
                    setLines(next)
                  }}
                />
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
                  {lines.map((line, i) => (
                    <div className="bp-detail" key={line.sku}>
                      <span>
                        {line.name} · {line.sku}
                      </span>
                      <strong>
                        {line.quantity} {selected[i]?.unit}
                      </strong>
                    </div>
                  ))}
                </div>
              </>
            )}
            <div className="brq-summary" aria-live="polite">
              <strong>
                {lines.length} {lines.length === 1 ? 'product' : 'products'} selected
              </strong>
              <span>{invalid ? '—' : units.toLocaleString()} total units</span>
            </div>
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
                      if (failed) void reload()
                      setFailed(false)
                      setStage('edit')
                    }}
                  >
                    Edit request
                  </button>
                )}
                <button
                  className="bp-primary"
                  type="submit"
                  disabled={sending || loading || !!failure || !!invalid}
                >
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
