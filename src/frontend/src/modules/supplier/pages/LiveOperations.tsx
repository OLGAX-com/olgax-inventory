import { useState } from 'react'
import {
  I,
  Tag,
  Panel,
  Banner,
  Metrics,
  Table,
  Entry,
  Cell,
  Action,
  Modal,
  MT,
  ModalButtons,
  Note,
} from './SupplierRemainingPages'
import type { Offer, Portal, PortalOrder, Proposal } from '../types/portal'
import { dateLabel, amount, product, stage, match, quantity } from '../services/presentation'

type Props = { portal: Portal; search: string }
const blank: Offer = {
  name: '',
  sku: '',
  category: '',
  unit: '',
  brand: '',
  origin: '',
  description: '',
  price: '',
  moq: '',
  stock: '',
  lead: '',
  shelf: '',
  validity: '',
  message: '',
}
const ref = (p: Proposal) => 'PROP-' + p.id.slice(0, 8)
const price = (o: Offer) => (o.price ? amount(Number(o.price)) : 'Not provided')
const count = (n: number) => String(n).padStart(2, '0')
const fields: (readonly [keyof Offer, string, string])[] = [
  ['name', 'PRODUCT NAME *', 'text'],
  ['sku', 'PRODUCT SKU', 'text'],
  ['category', 'PRODUCT CATEGORY *', 'text'],
  ['unit', 'UNIT OF MEASURE', 'text'],
  ['brand', 'BRAND / MANUFACTURER', 'text'],
  ['origin', 'COUNTRY OF ORIGIN', 'text'],
]
const pricefields: (readonly [keyof Offer, string, string])[] = [
  ['price', 'PROPOSED UNIT PRICE (LKR) *', 'number'],
  ['moq', 'MINIMUM ORDER QUANTITY *', 'number'],
  ['stock', 'AVAILABLE STOCK', 'number'],
  ['lead', 'LEAD TIME AFTER APPROVAL', 'text'],
  ['shelf', 'SHELF LIFE / STORAGE', 'text'],
  ['validity', 'PRICE VALIDITY', 'text'],
]
export function OfferDetails({ offer }: { offer: Offer }) {
  return (
    <dl className="sup-facts">
      {[
        ...fields,
        ...pricefields,
        ['description', 'Description'] as const,
        ['message', 'Message'] as const,
      ].map(([k, label]) => (
        <div key={k}>
          <dt>{label.replace(' *', '')}</dt>
          <dd>{offer[k] || 'Not provided'}</dd>
        </div>
      ))}
    </dl>
  )
}
export function LiveProposals({ portal, search }: Props) {
  const { profile, proposals, contacts } = portal.data
  const [editing, setEditing] = useState<Proposal>()
  const [f, setF] = useState<Offer>(blank)
  const [recipient, setRecipient] = useState('')
  const [review, setReview] = useState(false)
  const [selected, setSelected] = useState<Proposal>()
  const [notice, setNotice] = useState('')
  const change = (key: keyof Offer, value: string) => {
    setF({ ...f, [key]: value })
    setNotice('')
  }
  const open = (record?: Proposal) => {
    setEditing(record)
    setF(record?.details ?? blank)
    setRecipient(record?.contactId ?? '')
    setSelected(undefined)
    setNotice('')
  }
  const save = async (submit: boolean) => {
    if (!f.name.trim()) {
      setNotice('Enter a product name to save your draft.')
      return
    }
    if (
      await portal.save('proposals', {
        id: editing?.id ?? null,
        version: editing?.version ?? 0,
        details: f,
        buyerId: recipient || null,
        submit,
      })
    ) {
      open()
      setReview(false)
      setNotice(submit ? 'Proposal sent for review.' : 'Draft saved. Reopen it in My Proposals to continue.')
    }
  }
  const beginReview = () => setReview(true)
  const rows = proposals.filter((p) => match(search, ref(p), p.details.name, p.details.sku, p.status))
  const total = (status: string) => count(proposals.filter((p) => p.status === status).length)
  return (
    <div className="srm-page srm-proposals">
      <div className="srm-floating-badge">{profile.company || profile.name}</div>
      <Banner
        icon="idea"
        title="New product proposals go directly to the Purchasing Manager for review."
        subtitle="Include clear product specifications, LKR price, available quantity and warehouse delivery terms."
      />
      <Metrics
        items={[
          {
            label: 'SUBMITTED PROPOSALS',
            value: count(proposals.filter((p) => p.status !== 'Draft').length),
            detail: 'Sent to Purchasing Manager',
            icon: 'file',
            tone: 'blue',
          },
          {
            label: 'PENDING REVIEW',
            value: total('Pending review'),
            detail: 'Awaiting buyer decision',
            icon: 'clock',
            tone: 'orange',
          },
          {
            label: 'APPROVED',
            value: total('Approved'),
            detail: 'Accepted by Purchasing Manager',
            icon: 'check',
            tone: 'green',
          },
          {
            label: 'DRAFTS',
            value: total('Draft'),
            detail: 'Saved proposal concepts',
            icon: 'clipboard',
            tone: 'teal',
          },
        ]}
      />
      {notice && <Note>{notice}</Note>}
      {editing && (
        <button type="button" className="srm-btn-soft" onClick={() => open()}>
          Cancel editing {ref(editing)}
        </button>
      )}
      <div className="srm-proposal-grid">
        <Panel
          title={editing ? 'Edit ' + ref(editing) : 'Create New Product Proposal'}
          subtitle="Offer your new product with pricing and technical information."
          badge={<Tag>DRAFT PREVIEW</Tag>}
          className="srm-proposal-form"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              beginReview()
            }}
          >
            <div className="srm-form-divider">PRODUCT INFORMATION</div>
            <div className="srm-field-grid">
              {fields.map(([key, label, type]) => (
                <label key={key} className="srm-field">
                  <span>{label}</span>
                  <input
                    type={type}
                    value={f[key]}
                    onChange={(e) => change(key, e.target.value)}
                    required={label.includes('*')}
                  />
                </label>
              ))}
            </div>
            <label className="srm-field srm-field-wide">
              <span>PRODUCT DESCRIPTION *</span>
              <textarea
                rows={3}
                value={f.description}
                required
                onChange={(e) => change('description', e.target.value)}
              />
            </label>
            <div className="srm-form-divider">PRICING &amp; AVAILABILITY</div>
            <div className="srm-field-grid">
              {pricefields.map(([key, label, type]) => (
                <label key={key} className="srm-field">
                  <span>{label}</span>
                  <input
                    step={key === 'price' ? '0.01' : undefined}
                    type={type}
                    value={f[key]}
                    onChange={(e) => change(key, e.target.value)}
                    min={type === 'number' ? '0' : undefined}
                    required={label.includes('*')}
                  />
                </label>
              ))}
            </div>
            <div className="srm-form-divider">DELIVERY &amp; ADDITIONAL INFORMATION</div>
            <Note>
              <strong>DELIVERY DESTINATION</strong>
              <div>Receiving warehouse specified on the order</div>
            </Note>
            <label className="srm-field srm-field-wide">
              <span>MESSAGE TO PURCHASING MANAGER</span>
              <textarea value={f.message} rows={2} onChange={(e) => change('message', e.target.value)} />
            </label>
            <label className="srm-field srm-field-wide">
              <span>PURCHASING MANAGER</span>
              <select value={recipient} onChange={(e) => setRecipient(e.target.value)}>
                <option value="">
                  {contacts.length
                    ? 'Select a recipient before submitting'
                    : 'No active Purchasing Manager. You can save a draft.'}
                </option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (@{c.username})
                  </option>
                ))}
              </select>
            </label>
            {portal.error && <p role="alert">{portal.error}</p>}
            <div className="srm-form-actions">
              <button className="srm-btn-soft" type="button" onClick={() => void save(false)}>
                Save Draft
              </button>
              <button className="srm-btn-soft" type="button" onClick={beginReview}>
                Preview Proposal
              </button>
              <button className="srm-btn-primary" type="submit">
                Submit to Purchasing Manager <I name="arrow" size={15} />
              </button>
            </div>
          </form>
        </Panel>
        <div className="srm-proposal-side">
          <Panel title="Product Preview" subtitle="How the Purchasing Manager sees your offer">
            <div className="srm-product-showcase">
              <I name="box" size={58} />
            </div>
            <Tag tone="teal">{f.category || 'Category'}</Tag>
            <h3>{f.name || 'Product name'}</h3>
            <small>
              {f.sku} · {f.unit}
            </small>
            <strong className="srm-product-price">{price(f)}</strong>
            <small>Minimum order · {f.moq || 'Not provided'}</small>
            <div className="srm-preview-footer">
              {profile.company || profile.name}
              <br />
              {contacts.find((c) => c.id === recipient)?.name}
            </div>
          </Panel>
          <Panel title="Proposal Review Workflow" subtitle="After supplier submits a new product offer">
            <div className="srm-step-list">
              {[
                ['Supplier submits product proposal', 'Product, price and delivery information'],
                ['Purchasing Manager reviews', 'Checks budget, product and suitability'],
                ['Approve, request revision or reject', 'Decision is recorded by the buyer'],
                ['Supplier receives decision', 'Check proposal status and any feedback'],
              ].map(([title, sub], i) => (
                <div className="srm-step" key={title}>
                  <span className={`srm-step-num srm-step-${i}`}>0{i + 1}</span>
                  <div>
                    <strong>{title}</strong>
                    <small>{sub}</small>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Before You Submit">
            <div className="srm-tips">
              ✓ Include correct pricing in Sri Lankan Rupees
              <br />✓ Enter MOQ and available stock clearly
              <br />✓ All deliveries go to the designated warehouse
            </div>
          </Panel>
        </div>
      </div>
      <Panel title="My Proposals" subtitle="Open a draft or a requested revision to continue editing.">
        <Table
          className="srm-table-proposals"
          columns={['PROPOSAL', 'PRODUCT', 'UNIT PRICE', 'UPDATED', 'STATUS', 'ACTION']}
        >
          {rows.map((p) => (
            <Entry
              key={p.id}
              items={[
                ref(p),
                <Cell primary={p.details.name} secondary={p.details.sku} />,
                price(p.details),
                dateLabel(p.updatedAt),
                <Tag>{p.status}</Tag>,
                <Action onClick={() => setSelected(p)}>Details</Action>,
              ]}
            />
          ))}
          {!rows.length && <p className="sp-live-empty">No matching proposals.</p>}
        </Table>
      </Panel>
      {review && (
        <Modal size="wide" onClose={() => setReview(false)}>
          <MT
            eyebrow="PRODUCT PROPOSAL"
            title="Review proposal"
            subtitle={contacts.find((c) => c.id === recipient)?.name}
          />
          <OfferDetails offer={f} />
          {portal.error && <p role="alert">{portal.error}</p>}
          {recipient &&
          contacts.some((c) => c.id === recipient) &&
          f.category.trim() &&
          f.description.trim() &&
          Number(f.price) > 0 &&
          Number(f.moq) > 0 ? (
            <ModalButtons
              main="Confirm submission"
              alt="Edit"
              onMain={() => void save(true)}
              onAlt={() => setReview(false)}
            />
          ) : (
            <>
              <Note>Complete the required fields and select a Purchasing Manager to submit.</Note>
              <ModalButtons main="Edit" onMain={() => setReview(false)} />
            </>
          )}
        </Modal>
      )}
      {selected && (
        <Modal size="wide" onClose={() => setSelected(undefined)}>
          <MT eyebrow={ref(selected)} title={selected.details.name} subtitle={selected.status} />
          <OfferDetails offer={selected.details} />
          {portal.data.events
            .filter((e) => e.incoming && e.reference === ref(selected))
            .map((e) => (
              <p key={e.id}>
                {e.status} · {e.text}
              </p>
            ))}
          {['Draft', 'Revision asked'].includes(selected.status) && (
            <ModalButtons
              main="Edit proposal"
              onMain={() => {
                open(selected)
                document.querySelector('.srm-proposal-form')?.scrollIntoView()
              }}
            />
          )}
        </Modal>
      )}
    </div>
  )
}

export function LiveHistory({ portal, search }: Props) {
  const { orders, proposals, events } = portal.data
  const activity = events.filter(
    (e) => e.kind !== 'Chat' && match(search, e.reference, e.kind, e.status, e.text),
  )
  const sections: [string, string[], string[][]][] = [
    [
      'Purchase Order History',
      ['ORDER ID', 'PRODUCT / REQUEST', 'ISSUED', 'STATUS'],
      orders.map((o) => [o.reference, product(o), dateLabel(o.issuedAt), stage(o)]),
    ],
    [
      'Product Proposal History',
      ['PROPOSAL ID', 'PRODUCT / SKU', 'UNIT PRICE', 'STATUS'],
      proposals.map((p) => [ref(p), p.details.name + ' ' + p.details.sku, price(p.details), p.status]),
    ],
    [
      'Warehouse Delivery History',
      ['DELIVERY ID', 'PRODUCT / ORDER', 'RECEIVED', 'DATE'],
      orders.flatMap((o) =>
        o.receipts.map((r) => [
          r.reference,
          r.product + ' · ' + o.reference,
          String(r.received),
          dateLabel(r.date),
        ]),
      ),
    ],
    [
      'Warehouse Return History',
      ['RECEIPT', 'PRODUCT / ORDER', 'RETURNED', 'REASON'],
      orders.flatMap((o) =>
        o.returns.map((r) => [
          r.receipt,
          r.product + ' · ' + o.reference,
          String(r.quantity),
          r.reason + ' · ' + r.note,
        ]),
      ),
    ],
  ]
  return (
    <div className="srm-page srm-history">
      <div className="srm-floating-badge">VIEW ONLY</div>
      <Banner
        icon="lock"
        title="Supplier history"
        subtitle="Review dates, quantities and outcomes. Changes are made on the original records."
      />
      <Metrics
        items={[
          {
            label: 'PURCHASE ORDERS',
            value: count(orders.length),
            detail: 'Orders on record',
            icon: 'file',
            tone: 'blue',
          },
          {
            label: 'PRODUCT PROPOSALS',
            value: count(proposals.length),
            detail: 'Supplier offers',
            icon: 'clipboard',
            tone: 'teal',
          },
          {
            label: 'WAREHOUSE RECEIPTS',
            value: count(
              new Set(orders.flatMap((o) => o.receipts.map((r) => o.warehouse + ' ' + r.reference))).size,
            ),
            detail: 'Receiving history',
            icon: 'truck',
            tone: 'green',
          },
          {
            label: 'WAREHOUSE RETURNS',
            value: count(orders.reduce((n, o) => n + o.returns.length, 0)),
            detail: 'Reported returns',
            icon: 'box',
            tone: 'red',
          },
        ]}
      />
      <Panel className="srm-history-card" title="Recent Supplier Activity" badge={<Tag>READ-ONLY LOG</Tag>}>
        <Table className="srm-table-activity" columns={['DATE', 'ACTIVITY', 'DESCRIPTION', 'STATUS']}>
          {activity.map((e) => (
            <Entry
              key={e.id}
              items={[
                dateLabel(e.at),
                e.kind,
                <Cell primary={e.reference} secondary={e.text} />,
                <Tag>{e.status}</Tag>,
              ]}
            />
          ))}
          {!activity.length && <p className="sp-live-empty">No matching activity.</p>}
        </Table>
      </Panel>
      {sections.map(([title, columns, records]) => {
        const rows = records.filter((row) => match(search, ...row))
        return (
          <Panel title={title} key={title}>
            <Table className="srm-table-simple4" columns={columns}>
              {rows.map((row, i) => (
                <Entry key={i} items={row} />
              ))}
              {!rows.length && <p className="sp-live-empty">No matching records.</p>}
            </Table>
          </Panel>
        )
      })}
    </div>
  )
}

export function Invoice({ order: o }: { order: PortalOrder }) {
  const print = (button: HTMLButtonElement) => {
    const content = button.closest('article')?.cloneNode(true) as HTMLElement | undefined
    if (!content) return
    const frame = document.createElement('iframe')
    frame.title = 'Invoice print view'
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;'
    document.body.append(frame)
    const doc = frame.contentDocument
    const view = frame.contentWindow
    if (!doc || !view) {
      frame.remove()
      return
    }
    content.querySelector('button')?.remove()
    doc.title = 'Invoice ' + o.reference
    doc.body.style.cssText = 'font: 14px/1.6 sans-serif; margin: 36px; overflow-wrap:anywhere;'
    doc.body.append(content)
    view.addEventListener('afterprint', () => frame.remove(), { once: true })
    view.print()
  }

  return (
    <article className="sup-invoice">
      <h3>{o.invoicedAt ? 'Invoice · INV-' + o.reference : 'Order value · ' + o.reference}</h3>
      <p>
        {o.supplier} · {o.warehouse}
      </p>
      {o.invoicedAt && <p>Issued {dateLabel(o.invoicedAt)}</p>}
      {o.lines.map((l) => (
        <p key={l.sku}>
          {l.product} ({l.sku}) · {l.quantity} {l.unit} × {amount(l.unitPrice)} ·{' '}
          {amount(l.quantity * l.unitPrice)}
        </p>
      ))}
      <strong>Total · {amount(o.total)}</strong>
      {o.returns.map((r) => (
        <p key={r.id}>
          Return · {r.receipt} · {r.product} × {r.quantity} · {r.reason} · {r.note}
        </p>
      ))}
      {o.invoicedAt && (
        <p>
          <button type="button" className="srm-btn-soft" onClick={(e) => print(e.currentTarget)}>
            Print / Save PDF
          </button>
        </p>
      )}
    </article>
  )
}

export function LiveTracking({ portal, search }: Props) {
  const orders = portal.data.orders.filter((o) => o.response === 'Accepted' || o.receipts.length)
  const rows = orders.filter((o) => match(search, o.reference, product(o), o.warehouse, stage(o)))
  const [id, setId] = useState('')
  const [selected, setSelected] = useState<PortalOrder>()
  const [choice, setChoice] = useState('')
  const [note, setNote] = useState('')
  const [notice, setNotice] = useState('')
  const current = rows.find((o) => o.id === id) ?? rows.find((o) => o.shipments.length)
  const close = () => {
    setSelected(undefined)
    setChoice('')
    setNote('')
  }
  const confirm = async (o: PortalOrder) => {
    if (
      await portal.save(
        'orders/' + o.id + (choice ? '/shipment' : '/invoice'),
        choice ? { version: o.version, status: choice, note } : { version: o.version },
      )
    ) {
      setNotice(o.reference + ' · ' + (choice || 'Invoice issued') + '. Purchasing has been notified.')
      close()
    }
  }
  return (
    <div className="srm-page srm-tracking">
      <div className="srm-floating-badge">MANUAL UPDATE</div>
      <Banner
        icon="truck"
        title="Supplier updates dispatch status · Purchasing Manager receives an alert after confirmation"
        subtitle="Supplier-reported tracking is manual, not GPS-live. Warehouse staff alone confirm actual receipt and inspection."
      />
      <Metrics
        items={[
          {
            label: 'ORDERS IN TRACKING',
            value: count(orders.length),
            detail: 'Accepted or received',
            icon: 'clipboard',
            tone: 'blue',
          },
          {
            label: 'IN TRANSIT',
            value: count(orders.filter((o) => stage(o) === 'In Transit').length),
            detail: 'Supplier-reported movement',
            icon: 'truck',
            tone: 'orange',
          },
          {
            label: 'WAREHOUSE RECEIVED',
            value: count(orders.filter((o) => o.received).length),
            detail: 'Fully received',
            icon: 'check',
            tone: 'green',
          },
          {
            label: 'INVOICES READY',
            value: count(orders.filter((o) => o.canInvoice).length),
            detail: 'Available to send',
            icon: 'receipt',
            tone: 'teal',
          },
        ]}
      />
      {notice && <Note>{notice}</Note>}
      <Panel title="Track Supplier Orders" badge={<Tag>SUPPLIER UPDATES</Tag>}>
        <Table
          className="srm-table-tracking"
          columns={['ORDER', 'PRODUCT / QTY', 'CURRENT STATUS', 'WAREHOUSE RECEIPT', 'ACTION']}
        >
          {rows.map((o) => (
            <Entry
              key={o.id}
              items={[
                o.reference,
                <Cell primary={product(o)} secondary={quantity(o) + ' units'} />,
                <Tag>{stage(o)}</Tag>,
                <Cell primary={o.warehouse} secondary={o.receipts.length + ' receipt lines'} />,
                <Action
                  onClick={() => {
                    setId(o.id)
                    setSelected(o)
                  }}
                >
                  Details
                </Action>,
              ]}
            />
          ))}
          {!rows.length && <p className="sp-live-empty">No matching accepted orders.</p>}
        </Table>
      </Panel>
      <div className="srm-track-grid">
        <Panel title="Tracking Workflow" subtitle="Status changes are reported by authorized roles.">
          <div className="srm-step-list">
            {[
              ['Purchasing Manager issues order', 'PO accepted by supplier'],
              ['Supplier prepares & dispatches', 'Manually confirm dispatch status'],
              ['Purchasing Manager notified', 'After supplier confirms update'],
              ['Warehouse verifies receipt', 'Receiving staff accepts/flags goods'],
            ].map(([a, b], i) => (
              <div className="srm-step" key={a}>
                <span className={`srm-step-num srm-step-${i}`}>0{i + 1}</span>
                <div>
                  <strong>{a}</strong>
                  <small>{b}</small>
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel
          title="Update Order Status"
          subtitle="Choose an accepted order and confirm the next shipment update."
        >
          {current ? (
            <>
              <label className="srm-field">
                Order
                <select value={current.id} onChange={(e) => setId(e.target.value)}>
                  {rows.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.reference} · {o.warehouse}
                    </option>
                  ))}
                </select>
              </label>
              <div className="srm-shipment-summary">
                <strong>{product(current)}</strong>
                <Tag>{stage(current)}</Tag>
                <small>{current.note}</small>
              </div>
              <div className="srm-track-status-grid">
                {current.shipments.map((s) => (
                  <button
                    key={s}
                    className="srm-track-choice"
                    onClick={() => {
                      setSelected(current)
                      setChoice(s)
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {!current.shipments.length && <p>Warehouse confirmation controls receipt.</p>}
            </>
          ) : (
            <p>No pending shipment updates.</p>
          )}
        </Panel>
      </div>
      <Panel
        title="Digital Invoices"
        subtitle="Orders need a matching full warehouse receipt before invoicing."
      >
        <Table
          className="srm-table-invoice"
          columns={['ORDER', 'PRODUCT / QTY', 'UNIT PRICE', 'TOTAL', 'STATUS', 'ACTIONS']}
        >
          {rows.map((o) => (
            <Entry
              key={o.id}
              items={[
                o.reference,
                <Cell primary={product(o)} secondary={quantity(o) + ' units'} />,
                o.lines.length === 1 ? amount(o.lines[0].unitPrice) : 'See details',
                amount(o.total),
                <Tag>
                  {o.invoicedAt
                    ? 'Sent'
                    : o.canInvoice
                      ? 'Ready to send'
                      : o.returns.length
                        ? 'Return reported'
                        : 'On hold'}
                </Tag>,
                <Action onClick={() => setSelected(o)}>Review</Action>,
              ]}
            />
          ))}
          {!rows.length && <p className="sp-live-empty">No matching orders.</p>}
        </Table>
      </Panel>
      {selected && (
        <Modal size="wide" onClose={close}>
          <MT
            eyebrow={selected.reference}
            title={choice ? 'Confirm Order Status' : 'Order details'}
            subtitle={stage(selected)}
          />
          {choice ? (
            <>
              <Note>
                {stage(selected)} → {choice}
              </Note>
              <label className="srm-field">
                Dispatch note
                <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <ModalButtons
                main="Update Status & Notify"
                onMain={() => void confirm(selected)}
                alt="Cancel"
                onAlt={close}
              />
            </>
          ) : (
            <>
              <Invoice order={selected} />
              {selected.receipts.map((r, i) => (
                <p key={i}>
                  {r.reference} · {r.product} × {r.received} · {dateLabel(r.date)} · {r.status}
                </p>
              ))}
              {selected.shipments.map((s) => (
                <button className="srm-btn-soft" key={s} onClick={() => setChoice(s)}>
                  {s}
                </button>
              ))}
              {selected.canInvoice && (
                <ModalButtons main="Send invoice to Purchasing" onMain={() => void confirm(selected)} />
              )}
            </>
          )}
          {portal.error && <p role="alert">{portal.error}</p>}
        </Modal>
      )}
    </div>
  )
}
