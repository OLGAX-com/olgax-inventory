import { useState } from 'react'
import type { StaffProduct, StaffException } from '../types/staffTypes'
import { useStaff } from '../data/staffStore'
import {
  StaffTitle,
  StaffMetrics,
  StaffPanel,
  StaffPill,
  StaffDialog,
} from '../components/StaffChrome'
const instructions = [
  {
    id: 'remove',
    title: 'Stop sale & remove expired stock',
    product: 'Fresh Cream · 200 ml',
    detail: 'Batch C-1910 · 8 units · Expired 19 Oct 2026',
    action: 'Accept Removal Task',
    tone: 'red',
    text: 'Isolate immediately. Stop sales and submit a removal record.',
  },
  {
    id: 'offer',
    title: 'Apply approved near-expiry offer',
    product: 'Fresh Milk · 1 L',
    detail: 'Batch M-2710 · 24 units · Expires 27 Oct 2026',
    action: 'Accept Offer Task',
    tone: 'blue',
    text: 'Prioritize sale with the manager-approved offer before expiry.',
  },
  {
    id: 'inspection',
    title: 'Inspect & remove damaged products',
    product: 'Cleaning Liquid · 500 ml',
    detail: 'Batch CL-2410 · 2 damaged units · Shelf B2',
    action: 'Accept Inspection Task',
    tone: 'blue',
    text: 'Quarantine affected stock, log damage and request disposal.',
  },
]
export function Exceptions() {
  const { exceptions, products, addException } = useStaff()
  return (
    <StaffExceptionView
      {...{ exceptions, products }}
      addException={async (value) => {
        addException(value)
        return true
      }}
    />
  )
}
export function StaffExceptionView({
  exceptions,
  products,
  addException,
  live,
}: {
  exceptions: StaffException[]
  products: Pick<StaffProduct, 'sku' | 'name' | 'batch'>[]
  addException: (value: StaffException) => Promise<boolean>
  live?: {
    branch: string
    tasks: { id: string; title: string; status: string }[]
    acknowledge: (id: string) => Promise<boolean>
  }
}) {
  const [type, setType] = useState('Damaged')
  const [sku, setSku] = useState(live ? '' : 'SKU-CL04')
  const [batch, setBatch] = useState(live ? '' : 'CL-2410')
  const [qty, setQty] = useState(live ? '' : '2')
  const [shelf, setShelf] = useState(live ? '' : 'Shelf B2 · Moratuwa Branch')
  const [expiry, setExpiry] = useState('')
  const [note, setNote] = useState(
    live
      ? ''
      : 'Two Cleaning Liquid bottles were found leaking on Shelf B2. Stock is isolated. Please advise on disposal or removal.',
  )
  const [done, setDone] = useState('')
  const [accepted, setAccepted] = useState<string[]>([])
  const [error, setError] = useState('')
  const p = products.find((x) => x.sku === sku) ?? (live ? undefined : products[0])
  async function submit() {
    if (!p) {
      setError('Select a branch SKU.')
      return
    }
    const n = Number(qty)
    if (!Number.isInteger(n) || n < 1) {
      setError('Enter a valid affected quantity.')
      return
    }
    if (!batch.trim() || !note.trim()) {
      setError('Batch and message are required.')
      return
    }
    const id = `EXC-${Date.now().toString().slice(-5)}`
    if (
      !(await addException({
        id,
        sku: p.sku,
        product: p.name,
        type,
        qty: n,
        date: new Date().toLocaleString(),
        status: 'Sent to Manager',
        batch,
        note: `${shelf}: ${note}${expiry ? ' Expiry: ' + expiry : ''}`,
      }))
    )
      return
    setError('')
    setDone('Exception report sent!')
  }
  return (
    <>
      <StaffTitle
        eyebrow="exceptions"
        title="Exceptions & Staff Actions"
        description="Report damaged or expiring stock and respond to Branch Manager instructions."
      >
        {live && <span className="bs-branch-chip">{live.branch}</span>}
      </StaffTitle>
      <StaffMetrics
        cards={[
          {
            title: 'OPEN EXCEPTIONS',
            value: live ? String(exceptions.filter((e) => e.status === 'Pending').length) : '06',
            detail: 'Needs review',
          },
          {
            title: 'REPORTS SENT',
            value: String(exceptions.length + (live ? 0 : 9)),
            detail: 'To Branch Manager',
          },
          {
            title: 'MANAGER TASKS',
            value: live ? String(live.tasks.length) : '03',
            detail: 'Awaiting response',
          },
          {
            title: 'RESOLVED CASES',
            value: live ? String(exceptions.filter((e) => e.status !== 'Pending').length) : '09',
            detail: 'Previously completed',
          },
        ]}
      />
      <div className="bs-safety">
        <strong>! &nbsp; SAFETY FIRST</strong>
        <p>
          Expired or damaged goods must be isolated from sale. Accepting a task does not complete
          removal or apply an offer.
        </p>
      </div>
      <StaffPanel
        title="Instructions from Branch Manager"
        description="Acknowledge your assigned tasks, then record the completed action separately."
        extra={
          <span className="bs-small-tag">
            {live ? live.tasks.filter((t) => t.status === 'Pending').length : 3 - accepted.length}{' '}
            to review
          </span>
        }
      >
        <div className="bs-list">
          {live ? (
            live.tasks.length ? (
              live.tasks.map((t) => (
                <article key={t.id} className="bs-instruction">
                  <strong>{t.title}</strong>
                  <StaffPill status={t.status} />
                  <button
                    disabled={t.status !== 'Pending'}
                    onClick={() => void live.acknowledge(t.id)}
                  >
                    Acknowledge
                  </button>
                </article>
              ))
            ) : (
              <p>No assigned tasks.</p>
            )
          ) : (
            instructions.map((i) => (
              <article key={i.id} className={`bs-instruction bs-instruction--${i.tone}`}>
                <div>
                  <strong>{i.title}</strong>
                  <small>
                    {i.product} · {i.detail}
                  </small>
                  <p>{i.text}</p>
                </div>
                <div>
                  <StaffPill
                    status={
                      i.id === 'remove' ? 'Expired' : i.id === 'offer' ? 'Near Expiry' : 'Damaged'
                    }
                  />
                  <button
                    type="button"
                    className="bs-primary"
                    onClick={() => {
                      if (!accepted.includes(i.id)) setAccepted((v) => [...v, i.id])
                      setDone('Task acknowledged')
                    }}
                    disabled={accepted.includes(i.id)}
                  >
                    {accepted.includes(i.id) ? 'Acknowledged' : i.action}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </StaffPanel>
      <div className="bs-grid bs-two-cols">
        <StaffPanel
          title="Report a Product Exception"
          description="Send damage, expiry or near-expiry details to your Branch Manager."
        >
          <div className="bs-type-selector">
            {['Damaged', 'Expired', 'Near Expiry'].map((x) => (
              <button
                type="button"
                className={type === x ? 'selected' : ''}
                onClick={() => setType(x)}
                key={x}
              >
                ◉ &nbsp;{x}
              </button>
            ))}
          </div>
          <div className="bs-form-grid">
            <label className="bs-full">
              PRODUCT / SKU
              <select
                value={sku}
                onChange={(e) => {
                  setSku(e.target.value)
                  setBatch(products.find((x) => x.sku === e.target.value)?.batch ?? '')
                }}
              >
                {live && <option value="">Choose a product</option>}
                {products.map((x) => (
                  <option value={x.sku} key={x.sku}>
                    {x.name} · {x.sku}
                  </option>
                ))}
              </select>
            </label>
            <label>
              BATCH NUMBER
              <input value={batch} onChange={(e) => setBatch(e.target.value)} />
            </label>
            <label>
              AFFECTED QUANTITY
              <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
            </label>
            <label>
              SHELF / LOCATION
              <input value={shelf} onChange={(e) => setShelf(e.target.value)} />
            </label>
            <label>
              EXPIRY DATE (IF RELEVANT)
              <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </label>
            <label className="bs-full">
              MESSAGE TO BRANCH MANAGER
              <textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
          {error && <p className="bs-error">{error}</p>}
          <button type="button" className="bs-primary bs-wide" onClick={submit}>
            ➤ &nbsp; Send Report to Branch Manager
          </button>
        </StaffPanel>
        <StaffPanel
          title="Exception handling"
          description="Choose the right action for each issue."
        >
          <div className="bs-action-list">
            {[
              ['Damaged products', 'Isolate goods, record quantity and notify your manager.', '!'],
              [
                'Expired products',
                'Stop sale. Never offer expired items. Start removal request.',
                '×',
              ],
              ['Near-expiry products', 'Inform manager. Use an offer only after approval.', '!'],
            ].map(([name, desc, ico]) => (
              <div className="bs-guideline" key={name}>
                <i>{ico}</i>
                <span>
                  <strong>{name}</strong>
                  <small>{desc}</small>
                </span>
              </div>
            ))}
          </div>
          <div className="bs-info">
            <strong>REPORT + REVIEW + ACTION</strong>
            <p>
              Staff reports the issue. Manager decides what to do. Staff accepts and completes the
              approved task with a record.
            </p>
          </div>
        </StaffPanel>
      </div>
      <StaffPanel
        title="My Reports & Task Activity"
        description="Track submitted issues and manager instructions"
      >
        <div className="bs-table-scroll">
          <table className="bs-table">
            <thead>
              <tr>
                <th>REFERENCE / PRODUCT</th>
                <th>EXCEPTION</th>
                <th>QTY</th>
                <th>REPORTED</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {exceptions.map((e) => (
                <tr key={e.id}>
                  <td>
                    <strong>
                      {e.id} · {e.product}
                    </strong>
                  </td>
                  <td>{e.type}</td>
                  <td>{e.qty} units</td>
                  <td>{e.date}</td>
                  <td>
                    <StaffPill status={e.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </StaffPanel>
      <div className="bs-info">
        Accepting manager tasks does not mean stock has been removed or an offer activated.
      </div>
      {done && live && <p role="status">{done}</p>}
      {done && !live && (
        <StaffDialog
          title={done}
          message="This browser-only demonstration recorded the acknowledgement or report locally. No real staff instruction or warehouse change was sent."
          back="Back to Exceptions"
          onClose={() => setDone('')}
        />
      )}
    </>
  )
}
