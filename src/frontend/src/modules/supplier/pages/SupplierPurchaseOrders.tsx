import type { Portal } from '../types/portal'
import { amount, dateLabel, product, quantity, formatCount } from '../services/presentation'
import { useEffect, useState, type ReactNode } from 'react'
import '../styles/supplier-purchase-orders.css'

type POStatus =
  | 'Awaiting reply'
  | 'Accepted'
  | 'Needs review'
  | 'Preparing'
  | 'Needs clarification'
  | 'On hold'
  | 'Unable to fulfil'
type NewStatus = 'Accepted' | 'Needs clarification' | 'On hold' | 'Unable to fulfil'
type PurchaseOrder = {
  id: string
  product: string
  quantity: number
  due: string
  status: POStatus
  warehouse?: string
}
type Delivery = {
  id: string
  po: string
  product: string
  shipped: number
  received: number
  note: string
  tone: 'orange' | 'green' | 'red'
}
type ReturnItem = {
  id: string
  po: string
  product: string
  context: string
  reason: 'Damaged' | 'Expired'
  quantity: number
  reportedOn: string
}
type DialogState =
  | { type: 'order'; id: string }
  | { type: 'confirm'; id: string; selected: NewStatus }
  | { type: 'delivery'; id: string }
  | { type: 'return'; id: string }

const demoOrders: PurchaseOrder[] = [
  {
    id: 'PO-2401',
    product: 'Fresh Milk 1L',
    quantity: 240,
    due: '24 Oct 2026',
    status: 'Awaiting reply',
  },
  { id: 'PO-2402', product: 'Rice 5kg', quantity: 120, due: '22 Oct 2026', status: 'Accepted' },
  {
    id: 'PO-2403',
    product: 'Cleaning Liquid',
    quantity: 80,
    due: '26 Oct 2026',
    status: 'Needs review',
  },
  {
    id: 'PO-2404',
    product: 'Bottled Juice 1L',
    quantity: 160,
    due: '28 Oct 2026',
    status: 'Preparing',
  },
]
const demoDeliveries: Delivery[] = [
  {
    id: 'DEL-188',
    po: 'PO-2388',
    product: 'Yogurt Cups',
    shipped: 90,
    received: 90,
    note: '8 marked damaged',
    tone: 'orange',
  },
  {
    id: 'DEL-185',
    po: 'PO-2384',
    product: 'White Rice 5kg',
    shipped: 150,
    received: 150,
    note: 'Accepted in full',
    tone: 'green',
  },
  {
    id: 'DEL-182',
    po: 'PO-2391',
    product: 'Fruit Juice 1L',
    shipped: 64,
    received: 64,
    note: '5 expired on inspection',
    tone: 'red',
  },
]
const demoReturns: ReturnItem[] = [
  {
    id: 'RET-033',
    po: 'PO-2388',
    product: 'Yogurt Cups',
    context: 'Seal damage / leakage',
    reason: 'Damaged',
    quantity: 8,
    reportedOn: '21 Oct 2026',
  },
  {
    id: 'RET-031',
    po: 'PO-2391',
    product: 'Fruit Juice 1L',
    context: 'Expiry date flagged',
    reason: 'Expired',
    quantity: 5,
    reportedOn: '17 Oct 2026',
  },
]
const statusChoices: { status: NewStatus; helper: string }[] = [
  { status: 'Accepted', helper: 'Confirm all requested goods are available.' },
  { status: 'Needs clarification', helper: 'Ask Purchasing Manager about quantity or terms.' },
  { status: 'On hold', helper: 'Temporarily pause supplier processing.' },
  { status: 'Unable to fulfil', helper: 'Report unavailable stock or supply issue.' },
]

function Icon({ name, size = 21 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    warehouse: (
      <>
        <path d="M3 21V8l9-5 9 5v13M3 10l9-5 9 5M7 21v-8h10v8M7 17h10M10 13v8M14 13v8" />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="5" width="14" height="16" rx="2" />
        <rect x="9" y="2" width="6" height="5" rx="1" />
        <path d="M9 12h6M9 16h6" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    truck: (
      <>
        <path d="M3 5h11v12H3zM14 9h4l3 4v4h-7" />
        <circle cx="7" cy="19" r="2" />
        <circle cx="18" cy="19" r="2" />
      </>
    ),
    return: (
      <>
        <path d="M3 11a9 9 0 1 1 3 7M3 16v-5h5M12 7v5l-3 3" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </>
    ),
    close: <path d="M6 6l12 12M18 6 6 18" />,
    chevron: <path d="m9 6 6 6-6 6" />,
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    check: <path d="m4 12 5 5L20 6" />,
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] ?? paths.clipboard}
    </svg>
  )
}
const getStatusTone = (status: POStatus) =>
  status === 'Accepted'
    ? 'green'
    : status === 'Awaiting reply' ||
        status === 'Needs review' ||
        status === 'Needs clarification' ||
        status === 'On hold'
      ? 'orange'
      : status === 'Unable to fulfil'
        ? 'red'
        : 'blue'
function Pill({
  children,
  tone,
}: {
  children: ReactNode
  tone: 'blue' | 'green' | 'orange' | 'red'
}) {
  return <span className={`spo-pill spo-${tone}`}>{children}</span>
}
function DetailPair({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="spo-modal-field">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}
function ModalFrame({
  children,
  titleId,
  onClose,
  width,
}: {
  children: ReactNode
  titleId: string
  onClose: () => void
  width?: 'wide' | 'confirm'
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])
  return (
    <div
      className="spo-modal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose()
      }}
    >
      <section
        className={`spo-modal ${width === 'wide' ? 'spo-modal-wide' : width === 'confirm' ? 'spo-modal-confirm' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button type="button" className="spo-modal-x" onClick={onClose} aria-label="Close popup">
          <Icon name="close" size={18} />
        </button>
        {children}
      </section>
    </div>
  )
}

export default function SupplierPurchaseOrders({
  search = '',
  live,
}: {
  search?: string
  live?: Portal
}) {
  const [samples, setOrders] = useState(live ? [] : demoOrders)
  const orders: PurchaseOrder[] = live
    ? live.data.orders.map((o) => ({
        id: o.reference,
        product: product(o),
        quantity: quantity(o),
        due: dateLabel(o.due),
        status: o.response as POStatus,
        warehouse: o.warehouse,
      }))
    : samples
  const deliveries: Delivery[] = live
    ? live.data.orders.flatMap((o) =>
        o.receipts.map((r, i) => ({
          id: r.reference + ' / ' + r.sku + ' · ' + (i + 1),
          po: o.reference,
          product: r.product,
          shipped: o.lines.find((l) => l.sku.toUpperCase() === r.sku.toUpperCase())?.quantity ?? 0,
          received: r.received,
          note: dateLabel(r.date) + ' · ' + r.status,
          tone: 'green' as const,
        })),
      )
    : demoDeliveries
  const returns: ReturnItem[] = live
    ? live.data.orders.flatMap((o) =>
        o.returns.map((r) => ({
          id: r.id,
          po: o.reference,
          product: r.product,
          context: r.receipt + ' · ' + r.note,
          reason: r.reason,
          quantity: r.quantity,
          reportedOn: dateLabel(r.date),
        })),
      )
    : demoReturns
  const company = live
    ? live.data.profile.company || live.data.profile.name
    : 'LankaTrade Distributors'
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [note, setNote] = useState('')
  const [toast, setToast] = useState('')
  const closeDialog = () => {
    setDialog(null)
    setNote('')
  }
  const matchingOrders = orders.filter((order) =>
    `${order.id} ${order.product} ${order.status}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  )
  const awaiting = live
    ? orders.filter((o) => o.status === 'Awaiting reply').length
    : 3 - orders.filter((order, index) => index === 0 && order.status !== 'Awaiting reply').length
  const order =
    dialog && (dialog.type === 'order' || dialog.type === 'confirm')
      ? orders.find((o) => o.id === dialog.id)
      : undefined
  const delivery =
    dialog?.type === 'delivery' ? deliveries.find((d) => d.id === dialog.id) : undefined
  const returned = dialog?.type === 'return' ? returns.find((r) => r.id === dialog.id) : undefined
  const beginConfirm = (status: NewStatus) => {
    if (order) {
      setNote('')
      setDialog({ type: 'confirm', id: order.id, selected: status })
    }
  }
  const issued = live?.data.orders.find((o) => o.reference === order?.id)
  const confirmUpdate = async () => {
    if (dialog?.type !== 'confirm') return
    const currentOrder = orders.find((o) => o.id === dialog.id)
    if (!currentOrder) return
    if (live) {
      if (
        issued &&
        (await live.save('orders/' + issued.id + '/response', {
          version: issued.version,
          status: dialog.selected,
          note,
        }))
      ) {
        setToast(dialog.id + ' · ' + dialog.selected + '. Purchasing has been notified.')
        closeDialog()
      }
      return
    }
    setOrders((previous) =>
      previous.map((o) => (o.id === dialog.id ? { ...o, status: dialog.selected } : o)),
    )
    setToast(
      `${dialog.id} status changed to ${dialog.selected} in this demo. Purchasing Manager notification is a preview only${note.trim() ? ' (note included)' : ''}.`,
    )
    closeDialog()
  }
  return (
    <div className="spo-page" data-figma-node="872:3823">
      <div className="spo-company-tag">{company}</div>
      <section className="spo-policy" aria-label="Warehouse delivery policy">
        <span className="spo-policy-rail" />
        <span className="spo-policy-icon">
          <Icon name="warehouse" size={24} />
        </span>
        <div>
          <strong>
            {live
              ? 'Ship to the warehouse named on each order'
              : 'Delivery destination: AUREVIX Central Warehouse ONLY'}
          </strong>
          <p>
            Purchasing Manager issues POs · Supplier dispatches directly to warehouse · Returns come
            from warehouse inspection.
          </p>
        </div>
      </section>
      <section className="spo-metrics" aria-label="Purchase order statistics">
        {[
          {
            label: 'TOTAL PURCHASE ORDERS',
            value: live ? formatCount(orders.length) : '07',
            detail: 'Issued by Purchasing Manager',
            tone: 'blue',
            icon: 'clipboard',
          },
          {
            label: 'AWAITING RESPONSE',
            value: formatCount(awaiting),
            detail: 'Review and confirm supply',
            tone: 'orange',
            icon: 'clock',
          },
          {
            label: 'UNITS SUPPLIED',
            value: live ? formatCount(deliveries.reduce((n, d) => n + d.received, 0)) : '304',
            detail: 'Recent warehouse receipts',
            tone: 'green',
            icon: 'truck',
          },
          {
            label: 'RETURN REQUESTS',
            value: live ? formatCount(returns.length) : '02',
            detail: 'Damage / expiry reported',
            tone: 'red',
            icon: 'return',
          },
        ].map((metric) => (
          <article key={metric.label} className={`spo-metric spo-${metric.tone}`}>
            <span className="spo-metric-label">{metric.label}</span>
            <span className="spo-metric-icon">
              <Icon name={metric.icon} size={21} />
            </span>
            <strong>{metric.value}</strong>
            <small>{metric.detail}</small>
          </article>
        ))}
      </section>

      <section className="spo-card spo-requests">
        <div className="spo-card-heading">
          <div>
            <h2>Purchase Requests from Purchasing Manager</h2>
            <p>
              Requests issued by Purchasing Manager for {live ? 'warehouse' : 'Central Warehouse'}{' '}
              delivery.
            </p>
          </div>
          <span className="spo-heading-badge spo-blue">PURCHASING MANAGER</span>
        </div>
        <div className="spo-table-scroll">
          <div className="spo-table spo-orders-table">
            <div className="spo-table-head">
              <span>PURCHASE ORDER</span>
              <span>PRODUCT / QTY</span>
              <span>REQUESTED FOR</span>
              <span>DUE DATE</span>
              <span>STATUS</span>
              <span>DETAILS</span>
            </div>
            {matchingOrders.map((row) => (
              <div className="spo-table-row" key={row.id}>
                <div>
                  <strong>{row.id}</strong>
                  <small>Issued by Purchasing</small>
                </div>
                <div>
                  <span>{row.product}</span>
                  <small>{row.quantity} units</small>
                </div>
                <div>
                  <span>{row.warehouse ?? 'Central Warehouse'}</span>
                </div>
                <div>
                  <span>{row.due}</span>
                </div>
                <div>
                  <Pill tone={getStatusTone(row.status)}>{row.status}</Pill>
                </div>
                <div>
                  <button
                    type="button"
                    className="spo-action"
                    onClick={() => setDialog({ type: 'order', id: row.id })}
                  >
                    View details <Icon name="arrow" size={14} />
                  </button>
                </div>
              </div>
            ))}
            {!matchingOrders.length && (
              <p className="spo-empty-rows" role="status">
                No purchase orders match your search.
              </p>
            )}
          </div>
        </div>
        <p className="spo-caption">
          Supplier responses and warehouse receipt quantities are recorded separately.
        </p>
      </section>

      <div className="spo-two-column">
        <section className="spo-card spo-deliveries">
          <div className="spo-card-heading">
            <div>
              <h2>Goods Supplied to Warehouse</h2>
              <p>Recorded deliveries received by the warehouse receiving team.</p>
            </div>
          </div>
          <div className="spo-table-scroll">
            <div className="spo-table spo-delivery-table">
              <div className="spo-table-head">
                <span>DELIVERY / PO</span>
                <span>PRODUCT / SENT</span>
                <span>RECEIVED</span>
                <span>ACTION</span>
              </div>
              {!deliveries.length && (
                <p className="spo-empty-rows" role="status">
                  No warehouse receipts yet.
                </p>
              )}
              {deliveries.map((d) => (
                <div className="spo-table-row" key={d.id}>
                  <div>
                    <strong>{d.id}</strong>
                    <small>{d.po}</small>
                  </div>
                  <div>
                    <span>{d.product}</span>
                    <small>
                      {d.shipped} units {live ? 'ordered' : 'shipped'}
                    </small>
                  </div>
                  <div>
                    <span>{d.received} units</span>
                    <small className={`spo-status-text spo-text-${d.tone}`}>{d.note}</small>
                  </div>
                  <div>
                    <button
                      type="button"
                      className="spo-action"
                      onClick={() => setDialog({ type: 'delivery', id: d.id })}
                    >
                      Details <Icon name="arrow" size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="spo-caption">
            Delivered quantities are subject to warehouse inspection and returns.
          </p>
        </section>
        <section className="spo-card spo-workflow">
          <div className="spo-card-heading">
            <div>
              <h2>Supply Workflow</h2>
              <p>All supplier goods go to the warehouse only.</p>
            </div>
          </div>
          <div className="spo-steps">
            {[
              {
                n: '01',
                title: 'Purchasing Manager issues PO',
                desc: 'Requested items, quantity and due date',
                tone: 'blue',
              },
              {
                n: '02',
                title: 'Supplier confirms & dispatches',
                desc: 'Delivery note and tracking prepared',
                tone: 'teal',
              },
              {
                n: '03',
                title: live ? 'Warehouse receives' : 'Central Warehouse receives',
                desc: 'Goods received and quality-checked',
                tone: 'green',
              },
              {
                n: '04',
                title: 'Returns raised if needed',
                desc: 'Damage / expired products sent back',
                tone: 'red',
              },
            ].map((step, i) => (
              <div className="spo-step" key={step.n}>
                <span className={`spo-step-num spo-${step.tone}`}>{step.n}</span>
                {i < 3 && <span className="spo-step-line" />}
                <div>
                  <strong>{step.title}</strong>
                  <small>{step.desc}</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="spo-card spo-returns">
        <div className="spo-card-heading">
          <div>
            <h2>Damaged &amp; Expired Returns</h2>
            <p>
              Products sent back to the supplier after {live ? 'warehouse' : 'Central Warehouse'}{' '}
              inspection.
            </p>
          </div>
          <span className="spo-heading-badge spo-red">WAREHOUSE-INITIATED</span>
        </div>
        <div className="spo-table-scroll">
          <div className="spo-table spo-returns-table">
            <div className="spo-table-head">
              <span>RETURN ID</span>
              <span>PRODUCT / PO</span>
              <span>REASON</span>
              <span>QUANTITY</span>
              <span>REPORTED ON</span>
              <span>ACTION</span>
            </div>
            {!returns.length && (
              <p className="spo-empty-rows" role="status">
                No returns reported.
              </p>
            )}
            {returns.map((r) => (
              <div className="spo-table-row" key={r.id}>
                <div>
                  <strong title={r.id}>{live ? 'RET-' + r.id.slice(0, 8) : r.id}</strong>
                  <small>{r.po}</small>
                </div>
                <div>
                  <strong>{r.product}</strong>
                  <small>{r.context}</small>
                </div>
                <div>
                  <Pill tone={r.reason === 'Damaged' ? 'red' : 'orange'}>{r.reason}</Pill>
                </div>
                <div>
                  <strong>{r.quantity} units</strong>
                </div>
                <div>
                  <strong
                    className={`spo-return-status spo-text-${r.reason === 'Damaged' ? 'red' : 'orange'}`}
                  >
                    {r.reportedOn}
                  </strong>
                </div>
                <div>
                  <button
                    type="button"
                    className="spo-action"
                    onClick={() => setDialog({ type: 'return', id: r.id })}
                  >
                    View return <Icon name="arrow" size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="spo-return-note">
          Warehouse inspection findings are shown here. Credit and replacement outcomes are not
          tracked in this workflow.
        </p>
      </section>

      <section className="spo-card spo-responsibilities">
        <span className="spo-responsibility-icon">
          <Icon name="info" size={24} />
        </span>
        <div>
          <h2>Supplier responsibilities</h2>
          <p>
            Review Purchasing Manager POs, confirm available quantities, dispatch to{' '}
            {live ? 'the assigned warehouse' : 'Central Warehouse'}, and follow up on inspected
            returns.
          </p>
          {!live && (
            <small>
              Illustrative records only · No real orders, deliveries, returns or warehouse stock are
              changed by this Figma prototype.
            </small>
          )}
        </div>
      </section>

      {toast && (
        <div className="spo-toast" role="status">
          <Icon name="check" size={20} />
          <div>
            <strong>{live ? 'Order updated' : 'Demo status updated'}</strong>
            <p>{toast}</p>
          </div>
          <button aria-label="Dismiss message" type="button" onClick={() => setToast('')}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {dialog?.type === 'order' && order && (
        <ModalFrame titleId="spo-order-title" onClose={closeDialog} width="wide">
          <p className="spo-modal-eyebrow">PURCHASE ORDER&nbsp; / &nbsp;STATUS MANAGEMENT</p>
          <h2 id="spo-order-title">Order Details · {order.id}</h2>
          <p className="spo-modal-subtitle">From Purchasing Manager · To {company}</p>
          <div className="spo-order-summary">
            <div>
              <span className="spo-overline">REQUESTED PRODUCTS</span>
              <strong>{order.product}</strong>
              <p>Requested: {order.quantity} units</p>
              <p className="spo-due">Due: {order.due}</p>
              <b>Delivery only to {order.warehouse ?? 'AUREVIX Central Warehouse'}</b>
            </div>
            <Pill tone={getStatusTone(order.status)}>Current: {order.status}</Pill>
          </div>
          {issued &&
            issued.lines.map((l) => (
              <p key={l.sku}>
                {l.product} · {l.sku} · {l.quantity} {l.unit} × {amount(l.unitPrice)}
              </p>
            ))}
          {issued?.note && <p>{issued.note}</p>}
          {!issued || issued.responses.length ? (
            <>
              <h3>Update Supplier Order Status</h3>
              <p className="spo-modal-subtitle spo-status-subtitle">
                Select the next applicable status for this purchase order.
              </p>
              <div className="spo-choice-list">
                {statusChoices
                  .filter((c) => !live || issued?.responses.includes(c.status))
                  .map((c) => (
                    <button
                      type="button"
                      className="spo-choice"
                      onClick={() => beginConfirm(c.status)}
                      key={c.status}
                    >
                      <span className="spo-choice-ring" />
                      <span>
                        <strong>{c.status}</strong>
                        <small>{c.helper}</small>
                      </span>
                      <Icon name="chevron" size={22} />
                    </button>
                  ))}
              </div>
            </>
          ) : (
            <p>No further responses are available. See Order Tracking for delivery progress.</p>
          )}
          {!live && (
            <>
              <div className="spo-modal-notice">
                <strong>PURCHASING MANAGER · NOTIFICATION PREVIEW</strong>
                <p>Confirming a status change prepares a PO-specific notification. Demo only.</p>
              </div>
              <p className="spo-modal-small">
                Only supplier-owned statuses are selectable. Warehouse receipt is verified by
                Warehouse Manager.
              </p>
              <p className="spo-modal-small">
                Prototype only · No status is saved to a server and no notification is actually
                sent.
              </p>
            </>
          )}
        </ModalFrame>
      )}

      {dialog?.type === 'confirm' && order && (
        <ModalFrame titleId="spo-confirm-title" onClose={closeDialog} width="confirm">
          <p className="spo-modal-eyebrow">SUPPLIER PURCHASE ORDER&nbsp; / &nbsp;UPDATE STATUS</p>
          <h2 id="spo-confirm-title">Confirm status change</h2>
          <p className="spo-modal-subtitle">
            Review this update before notifying Purchasing Manager.
          </p>
          <div className="spo-confirm-summary">
            <strong>
              {order.id} &nbsp; · &nbsp; {order.product}
            </strong>
            <p>Requested by Purchasing Manager</p>
            <p>
              Quantity: {order.quantity} units &nbsp; · &nbsp; Receiving site:{' '}
              {order.warehouse ?? 'Central Warehouse'}
            </p>
          </div>
          <span className="spo-overline spo-confirm-label">SELECTED STATUS</span>
          <div className="spo-state-changes">
            <div className="spo-state-old">
              <span>CURRENT</span>
              <strong>{order.status}</strong>
            </div>
            <Icon name="arrow" size={25} />
            <div className="spo-state-new">
              <span>NEW STATUS</span>
              <strong>{dialog.selected}</strong>
            </div>
          </div>
          <label className="spo-note-label" htmlFor="spo-status-note">
            UPDATE NOTE / DISPATCH REFERENCE
          </label>
          <textarea
            id="spo-status-note"
            className="spo-note-input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a note for Purchasing Manager (optional)…"
            rows={2}
          />
          <div className="spo-modal-notice spo-confirm-preview">
            <strong>NOTIFICATION PREVIEW · PURCHASING MANAGER</strong>
            <p>
              {order.id} updated by {live?.data.profile.name ?? 'Amaya Senadheera'}: {order.status}{' '}
              → {dialog.selected}
            </p>
            <small>
              {live
                ? 'Purchasing can see this update in Proposals.'
                : 'This alert would appear in Purchasing Manager notifications.'}
            </small>
          </div>
          <div className="spo-confirm-buttons">
            <button
              type="button"
              className="spo-modal-primary"
              disabled={live?.busy}
              onClick={confirmUpdate}
            >
              Update Status &amp; Notify
            </button>
            <button
              type="button"
              className="spo-modal-secondary"
              onClick={() => setDialog({ type: 'order', id: order.id })}
            >
              Change selection
            </button>
          </div>
          {live ? (
            live.error && <p role="alert">{live.error}</p>
          ) : (
            <p className="spo-modal-small">
              Prototype preview only · Backend must validate and send the real alert.
            </p>
          )}
        </ModalFrame>
      )}

      {live && (delivery || returned) && (
        <ModalFrame titleId="receipt-title" onClose={closeDialog}>
          <h2 id="receipt-title">{delivery ? 'Warehouse receipt' : 'Warehouse return'}</h2>
          <div className="spo-modal-fields">
            <DetailPair label="PURCHASE ORDER" value={delivery?.po ?? returned?.po} />
            <DetailPair label="PRODUCT" value={delivery?.product ?? returned?.product} />
            <DetailPair label="REFERENCE" value={delivery?.id ?? returned?.id} />
            <DetailPair
              label={delivery ? 'RECEIVED' : 'RETURNED'}
              value={delivery?.received ?? returned?.quantity}
            />
          </div>
          <p>
            {delivery?.note ??
              [returned?.reason, returned?.reportedOn, returned?.context].join(' · ')}
          </p>
        </ModalFrame>
      )}
      {!live && dialog?.type === 'delivery' && delivery && (
        <ModalFrame titleId="spo-delivery-title" onClose={closeDialog}>
          <p className="spo-modal-eyebrow spo-green-text">SUPPLIER TO WAREHOUSE DELIVERY</p>
          <h2 id="spo-delivery-title">Delivery Record · {delivery.id}</h2>
          <p className="spo-modal-subtitle">AUREVIX &nbsp;/&nbsp; Illustrative record details</p>
          <div className={`spo-detail-banner spo-detail-${delivery.tone}`}>
            <strong>
              {delivery.tone === 'green'
                ? 'Warehouse accepted full delivery'
                : delivery.tone === 'orange'
                  ? 'Warehouse reported damaged products'
                  : 'Warehouse flagged expired items'}
            </strong>
            <p>
              {delivery.tone === 'green'
                ? 'All dispatched units passed the warehouse receiving inspection.'
                : delivery.tone === 'orange'
                  ? 'Damaged packaging or leakage was recorded during warehouse inspection.'
                  : 'Some received products were found expired during inspection.'}
            </p>
          </div>
          <span className="spo-overline spo-info-title">RECORD INFORMATION</span>
          <div className="spo-modal-fields">
            <DetailPair label="LINKED PURCHASE ORDER" value={delivery.po} />
            <DetailPair label="DELIVERING SUPPLIER" value="LankaTrade Distributors" />
            <DetailPair label="SUPPLIED PRODUCT" value={delivery.product} />
            <DetailPair label="UNITS DISPATCHED" value={`${delivery.shipped} units`} />
            <DetailPair label="UNITS RECEIVED" value={`${delivery.received} units`} />
            <DetailPair
              label="ACCEPTED AS USABLE"
              value={`${delivery.received - (delivery.tone === 'orange' ? 8 : delivery.tone === 'red' ? 5 : 0)} units`}
            />
            <DetailPair
              label="REJECTED / RETURNED"
              value={`${delivery.tone === 'orange' ? 8 : delivery.tone === 'red' ? 5 : 0} units`}
            />
            <DetailPair label="RECEIVING LOCATION" value="AUREVIX Central Warehouse" />
          </div>
          <div className={`spo-followup spo-detail-${delivery.tone}`}>
            <strong>WAREHOUSE RECEIPT NOTE</strong>
            <p>
              {delivery.tone === 'green'
                ? 'No return case or damaged/expired goods are recorded for this sample delivery.'
                : delivery.note + '. Supplier should follow up with the warehouse return record.'}
            </p>
          </div>
          <p className="spo-modal-small">
            Sample Figma record · No live inventory or order actions
          </p>
          <button type="button" className="spo-modal-primary spo-modal-full" onClick={closeDialog}>
            Close details
          </button>
        </ModalFrame>
      )}

      {!live && dialog?.type === 'return' && returned && (
        <ModalFrame titleId="spo-return-title" onClose={closeDialog}>
          <p className="spo-modal-eyebrow spo-red-text">WAREHOUSE TO SUPPLIER RETURN</p>
          <h2 id="spo-return-title">Warehouse Return · {returned.id}</h2>
          <p className="spo-modal-subtitle">AUREVIX &nbsp;/&nbsp; Illustrative record details</p>
          <div
            className={`spo-detail-banner spo-detail-${returned.reason === 'Damaged' ? 'red' : 'orange'}`}
          >
            <strong>
              {returned.reason === 'Damaged'
                ? 'Damaged products returned by warehouse'
                : 'Expired products returned by warehouse'}
            </strong>
            <p>
              {returned.reason === 'Damaged'
                ? 'Damaged packaging and leakage found during receiving inspection.'
                : 'Expiry date was flagged during Central Warehouse inspection.'}
            </p>
          </div>
          <span className="spo-overline spo-info-title">RECORD INFORMATION</span>
          <div className="spo-modal-fields">
            <DetailPair label="LINKED PURCHASE ORDER" value={returned.po} />
            <DetailPair
              label="RELATED DELIVERY"
              value={returned.reason === 'Damaged' ? 'DEL-188' : 'DEL-182'}
            />
            <DetailPair label="PRODUCT" value={returned.product} />
            <DetailPair label="QUANTITY RETURNED" value={`${returned.quantity} units`} />
            <DetailPair
              label="RETURN REASON"
              value={
                returned.reason === 'Damaged' ? 'Damaged / leaking seals' : 'Expired on inspection'
              }
            />
            <DetailPair label="REPORTED BY" value="Central Warehouse" />
            <DetailPair label="REPORTED ON" value={returned.reportedOn} />
            <DetailPair label="RESOLUTION" value="Not tracked in this workflow" />
          </div>
          <div className="spo-followup spo-detail-red">
            <strong>RETURN FOLLOW-UP</strong>
            <p>
              Review the warehouse return record. This portal does not record credit, replacement or
              collection actions.
            </p>
          </div>
          <p className="spo-modal-small">
            Sample Figma record · No live inventory or order actions
          </p>
          <button type="button" className="spo-modal-primary spo-modal-full" onClick={closeDialog}>
            Close details
          </button>
        </ModalFrame>
      )}
    </div>
  )
}
