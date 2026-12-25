import { useState } from 'react'
import type { StaffProduct, StaffRequest } from '../types/staffTypes'
import { useStaff } from '../data/staffStore'
import {
  StaffTitle,
  StaffMetrics,
  StaffPanel,
  StaffPill,
  StaffDialog,
} from '../components/StaffChrome'
export function Requests() {
  const { requests, products, addRequest } = useStaff()
  return (
    <StaffRequestView
      {...{ requests, products }}
      addRequest={async (req) => {
        addRequest(req)
        return true
      }}
    />
  )
}
export function StaffRequestView({
  requests,
  products,
  addRequest,
  live,
}: {
  requests: StaffRequest[]
  products: Pick<StaffProduct, 'sku' | 'name' | 'stock' | 'category'>[]
  addRequest: (r: StaffRequest) => Promise<boolean>
  live?: { branch: string; name: string; lowSkus: string[] }
}) {
  const [sku, setSku] = useState(live ? '' : 'SKU-M01')
  const [qty, setQty] = useState(live ? '' : '60')
  const [priority, setPriority] = useState('High')
  const [category, setCategory] = useState('Dairy')
  const [note, setNote] = useState(
    live
      ? ''
      : 'Fresh Milk stock is running low on Shelf A3. Current stock is 24 units, but demand is high. Please arrange replenishment before the next delivery cycle.',
  )
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const p = products.find((v) => v.sku === sku) ?? (live ? undefined : products[0])
  const [submitted, setSubmitted] = useState('')
  async function send() {
    if (!p) {
      setError('Choose an active SKU.')
      return
    }
    const n = Number(qty)
    if (!Number.isInteger(n) || n <= 0) {
      setError('Requested quantity must be a positive whole number.')
      return
    }
    if (!note.trim()) {
      setError('Please enter a message for the Branch Manager.')
      return
    }
    const ref = `REQ-${Date.now().toString().slice(-5)}`
    if (
      !(await addRequest({
        id: ref,
        sku: p.sku,
        product: p.name,
        qty: n,
        priority,
        date: new Date().toLocaleString(),
        status: 'Pending',
        note,
      }))
    )
      return
    setSubmitted(`${p.name} — ${n} units`)
    setSent(true)
    setError('')
  }
  return (
    <>
      <StaffTitle
        eyebrow="requests"
        title="Stock Requests"
        description="Notify your branch manager when products are running low and track your requests."
      >
        {live && <span className="bs-branch-chip">{live.branch}</span>}
      </StaffTitle>
      <StaffMetrics
        cards={[
          {
            title: 'TOTAL REQUESTS',
            value: String(live ? requests.length : 18 + requests.length - 3),
            detail: 'Sent to branch manager',
          },
          {
            title: 'PENDING REVIEW',
            value: String(
              requests.filter((r) => r.status === 'Pending').length + (live ? 0 : 4),
            ).padStart(2, '0'),
            detail: 'Awaiting manager response',
          },
          {
            title: 'APPROVED',
            value: live ? String(requests.filter((r) => r.status === 'Approved').length) : '11',
            detail: 'Manager approved',
          },
          {
            title: 'NEEDS ATTENTION',
            value: live ? String(requests.filter((r) => r.status === 'Rejected').length) : '02',
            detail: 'Follow-up required',
          },
        ]}
      />
      <div className="bs-grid bs-requests-cols">
        <StaffPanel
          title="Send a low-stock alert"
          description="Share product and shortage details with your Branch Manager."
        >
          <div className="bs-info">
            <strong>TO &nbsp; Branch Manager — {live?.branch ?? 'Moratuwa'}</strong>
            <p>FROM &nbsp; {live?.name ?? 'Nimal Kariyawasam'} · Branch Staff</p>
          </div>
          <div className="bs-form-grid">
            <label className="bs-full">
              PRODUCT / SEARCH
              <select
                value={sku}
                onChange={(e) => {
                  const p = products.find((v) => v.sku === e.target.value)
                  setSku(e.target.value)
                  if (p) setCategory(p.category)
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
              AVAILABLE QUANTITY
              <input value={p ? `${p.stock} units` : '—'} readOnly />
            </label>
            <label>
              REQUESTED QUANTITY
              <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
            </label>
            <label>
              PRIORITY LEVEL
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
              </select>
            </label>
            <label>
              STOCK CATEGORY
              {live ? (
                <input readOnly value={p?.category ?? ''} />
              ) : (
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option>Dairy</option>
                  <option>Beverages</option>
                  <option>Grocery</option>
                  <option>Household</option>
                  <option>Grains</option>
                </select>
              )}
            </label>
            <label className="bs-full">
              MESSAGE TO BRANCH MANAGER
              <textarea rows={5} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
          <p className="bs-muted">You can include shelf location, urgency and expected demand.</p>
          {error && <p className="bs-error">{error}</p>}
          <button type="button" className="bs-primary bs-wide" onClick={send}>
            ➤ &nbsp; Send Request to Branch Manager
          </button>
          <small className="bs-muted">
            {live
              ? 'Your branch manager can review this request.'
              : 'Your message will be recorded locally for this demo.'}
          </small>
        </StaffPanel>
        <StaffPanel title="Stock alerts" description="Products that may need replenishment">
          <div className="bs-list">
            {(live
              ? live.lowSkus.map((sku) => ({ sku, priority: 'High' }))
              : [
                  { sku: 'SKU-M01', priority: 'High' },
                  { sku: 'SKU-C01', priority: 'High' },
                  { sku: 'SKU-Y12', priority: 'Medium' },
                  { sku: 'SKU-O02', priority: 'Medium' },
                ]
            ).map((x) => {
              const p = products.find((v) => v.sku === x.sku)
              return (
                <button
                  type="button"
                  className="bs-stock-alert"
                  key={x.sku}
                  onClick={() => {
                    setSku(x.sku)
                    setPriority(x.priority)
                    setCategory(p?.category ?? 'Grocery')
                  }}
                >
                  <div>
                    <strong>{p?.name}</strong>
                    <small>
                      {p?.sku} · {p?.category}
                    </small>
                    <small>In stock: {p?.stock} units</small>
                  </div>
                  <StaffPill status={x.priority} />
                </button>
              )
            })}
          </div>
          <div className="bs-info">
            <strong>HOW IT WORKS</strong>
            <p>1. Send low-stock details to the manager.</p>
            <p>2. Manager reviews and raises stock request.</p>
            <p>3. Track the decision under Sent Requests.</p>
          </div>
        </StaffPanel>
      </div>
      <StaffPanel title="Sent requests" description="Your messages and their review status">
        <div className="bs-table-scroll">
          <table className="bs-table">
            <thead>
              <tr>
                <th>REQUEST / PRODUCT</th>
                <th>QTY NEEDED</th>
                <th>PRIORITY</th>
                <th>SENT</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {live && !requests.length && (
                <tr>
                  <td colSpan={5}>No requests yet.</td>
                </tr>
              )}
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>
                      {r.id} · {r.product}
                    </strong>
                  </td>
                  <td>{r.qty} units</td>
                  <td>{r.priority}</td>
                  <td>{r.date}</td>
                  <td>
                    <StaffPill status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </StaffPanel>
      <div className="bs-info">
        Staff may report shortages to the Branch Manager. Warehouse replenishment requires manager
        review and approval.
      </div>
      {sent && live && <p role="status">Request sent · {submitted}</p>}
      {sent && !live && (
        <StaffDialog
          title="Request sent successfully!"
          message="Your low-stock request was recorded for the Branch Manager's review in this browser demo."
          details={
            <>
              <strong>REQUEST SUMMARY</strong>
              <p>{submitted}</p>
              <small>To: Branch Manager · Pending review</small>
            </>
          }
          back="Back to Requests"
          onClose={() => setSent(false)}
        />
      )}
    </>
  )
}
