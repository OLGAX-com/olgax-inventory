import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react'
import '../styles/supplier-remaining-pages.css'

type Tone = 'blue' | 'orange' | 'teal' | 'green' | 'red'
type Pair = { label: string; value: string }
const money = (n: number) =>
  'LKR ' + n.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export function I({ name, size = 20 }: { name: string; size?: number }) {
  const p: Record<string, ReactNode> = {
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="18" rx="2" />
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
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    truck: (
      <>
        <path d="M3 5h11v12H3zM14 9h4l3 4v4h-7" />
        <circle cx="7" cy="19" r="2" />
        <circle cx="18" cy="19" r="2" />
      </>
    ),
    file: (
      <>
        <path d="M7 2h8l5 5v14H4V2h3m8 0v6h5M8 12h8M8 16h8" />
      </>
    ),
    idea: (
      <>
        <path d="M9 18h6M10 22h4M9 15a7 7 0 1 1 6 0l-1 2h-4z" />
      </>
    ),
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    close: <path d="M6 6l12 12M18 6 6 18" />,
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m16 16 5 5" />
      </>
    ),
    chat: (
      <path d="M21 11a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5A8.5 8.5 0 1 1 21 11Z" />
    ),
    lock: (
      <>
        <rect x="5" y="10" width="14" height="12" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 3-7 8-7s8 3 8 7" />
      </>
    ),
    back: <path d="m15 5-7 7 7 7" />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7h.01" />
      </>
    ),
    send: (
      <>
        <path d="m22 2-7 20-3-9-10-4 20-7ZM12 13l10-11" />
      </>
    ),
    save: (
      <>
        <path d="M4 3h14l3 3v15H3V3h1Zm4 0v6h8V3M7 21v-8h10v8" />
      </>
    ),
    box: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M4 9h16m-8-5v16" />
      </>
    ),
    download: (
      <>
        <path d="M12 2v13m-5-5 5 5 5-5M4 18v4h16v-4" />
      </>
    ),
    receipt: (
      <>
        <rect x="5" y="2" width="14" height="20" rx="2" />
        <path d="M8 7h8M8 11h8M8 15h5" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" />
      </>
    ),
    shield: (
      <>
        <path d="M12 2 3 6v6c0 6 4 9 9 10 5-1 9-4 9-10V6Z" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    edit: (
      <>
        <path d="M4 20h16M6 15 16 5l3 3L9 18H6v-3Z" />
      </>
    ),
    chevron: <path d="m9 6 6 6-6 6" />,
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {p[name] || p.file}
    </svg>
  )
}
export function Tag({ tone = 'blue', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`srm-tag srm-${tone}`}>{children}</span>
}
export function Panel({
  title,
  subtitle,
  badge,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  badge?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`srm-panel ${className}`}>
      <div className="srm-panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {badge}
      </div>
      {children}
    </section>
  )
}
export function Banner({
  title,
  subtitle,
  icon = 'info',
}: {
  title: string
  subtitle: string
  icon?: string
}) {
  return (
    <div className="srm-banner">
      <span className="srm-banner-icon">
        <I name={icon} size={23} />
      </span>
      <div>
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </div>
    </div>
  )
}
export function Metrics({
  items,
}: {
  items: { label: string; value: string; detail: string; icon: string; tone: Tone }[]
}) {
  return (
    <div className="srm-metrics">
      {items.map((k) => (
        <article className="srm-metric" key={k.label}>
          <span>{k.label}</span>
          <div className={`srm-metric-icon srm-${k.tone}`}>
            <I name={k.icon} size={21} />
          </div>
          <strong className={`srm-ink-${k.tone}`}>{k.value}</strong>
          <small>{k.detail}</small>
        </article>
      ))}
    </div>
  )
}
export function Table({
  columns,
  children,
  className = '',
}: {
  columns: string[]
  children: ReactNode
  className?: string
}) {
  return (
    <div className="srm-table-clip">
      <div className={`srm-table ${className}`}>
        <div className="srm-table-head">
          {columns.map((s, i) => (
            <span key={i}>{s}</span>
          ))}
        </div>
        {children}
      </div>
    </div>
  )
}
export function Entry({ items, children }: { items: ReactNode[]; children?: ReactNode }) {
  return (
    <div className="srm-table-row">
      {items.map((x, i) => (
        <div key={i}>{x}</div>
      ))}
      {children}
    </div>
  )
}
export function Cell({ primary, secondary }: { primary: ReactNode; secondary?: ReactNode }) {
  return (
    <span className="srm-cell">
      <strong>{primary}</strong>
      {secondary && <small>{secondary}</small>}
    </span>
  )
}
export function Action({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="srm-action" onClick={onClick}>
      {children}
      <I name="arrow" size={14} />
    </button>
  )
}
export function Modal({
  children,
  onClose,
  titleId = 'srm-modal-title',
  size = 'normal',
}: {
  children: ReactNode
  onClose: () => void
  titleId?: string
  size?: 'normal' | 'wide' | 'small'
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const closeHandler = useRef(onClose)
  useEffect(() => {
    closeHandler.current = onClose
  }, [onClose])
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') closeHandler.current()
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      previous?.focus()
    }
  }, [])
  return (
    <div
      className="srm-overlay"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) onClose()
      }}
    >
      <section
        className={`srm-modal srm-modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button
          ref={closeRef}
          type="button"
          className="srm-modal-close"
          aria-label="Close popup"
          onClick={onClose}
        >
          <I name="close" />
        </button>
        {children}
      </section>
    </div>
  )
}
export function MT({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string
  title: string
  subtitle?: string
}) {
  return (
    <div className="srm-modal-title">
      <div>{eyebrow}</div>
      <h2 id="srm-modal-title">{title}</h2>
      {subtitle && <p>{subtitle}</p>}
    </div>
  )
}
export function ModalButtons({
  main,
  alt,
  onMain,
  onAlt,
}: {
  main: string
  alt?: string
  onMain: () => void
  onAlt?: () => void
}) {
  return (
    <div className="srm-modal-buttons">
      <button type="button" className="srm-btn-primary" onClick={onMain}>
        {main}
      </button>
      {alt && onAlt && (
        <button className="srm-btn-soft" type="button" onClick={onAlt}>
          {alt}
        </button>
      )}
    </div>
  )
}
export function Note({ children, tone = 'blue' }: { children: ReactNode; tone?: Tone }) {
  return <div className={`srm-note srm-${tone}`}>{children}</div>
}
const defaultProduct = {
  name: 'Premium Ceylon Green Tea 100g',
  sku: 'LT-GT-100',
  category: 'Tea & Beverages',
  unit: 'Pack · 100 g',
  brand: 'LankaTrade Select',
  origin: 'Sri Lanka',
  description:
    'Premium Sri Lankan green tea from high-grown leaves. Naturally refreshing, sealed in a food-grade 100 g pack. Suitable for supermarket beverage aisles and daily retail.',
  price: '1250',
  moq: '60',
  stock: '500',
  lead: '5 working days',
  shelf: '18 months · cool & dry',
  validity: '30 days from submission',
  message:
    'We can provide a sample batch for evaluation and stable pricing for repeat orders. Please review this proposed product.',
}
type Product = typeof defaultProduct
const proposalRecords = [
  {
    id: 'PROP-203',
    name: 'Highland Arabica Coffee 250g',
    sku: 'LT-AC-250',
    price: 'LKR 1,950 / pack',
    date: '21 Oct 2026',
    status: 'Pending review',
  },
  {
    id: 'PROP-202',
    name: 'Organic Coconut Oil 500ml',
    sku: 'LT-CO-500',
    price: 'LKR 1,890 / bottle',
    date: '17 Oct 2026',
    status: 'Approved',
  },
  {
    id: 'PROP-201',
    name: 'Herbal Oat Biscuits 200g',
    sku: 'LT-HB-200',
    price: 'LKR 680 / pack',
    date: '12 Oct 2026',
    status: 'Revision asked',
  },
]
export function SupplierProposals({ search = '' }: { search?: string }) {
  const [f, setF] = useState<Product>(defaultProduct),
    [modal, setModal] = useState<'review' | 'submitted' | 'draft' | 'details' | null>(null),
    [selected, setSelected] = useState('PROP-201')
  const change = (key: keyof Product, val: string) => setF((v) => ({ ...v, [key]: val }))
  const fields: (readonly [keyof Product, string, string])[] = [
    ['name', 'PRODUCT NAME *', 'text'],
    ['sku', 'PRODUCT SKU', 'text'],
    ['category', 'PRODUCT CATEGORY *', 'text'],
    ['unit', 'UNIT OF MEASURE', 'text'],
    ['brand', 'BRAND / MANUFACTURER', 'text'],
    ['origin', 'COUNTRY OF ORIGIN', 'text'],
  ]
  const pricefields: (readonly [keyof Product, string, string])[] = [
    ['price', 'PROPOSED UNIT PRICE (LKR) *', 'number'],
    ['moq', 'MINIMUM ORDER QUANTITY *', 'number'],
    ['stock', 'AVAILABLE STOCK', 'number'],
    ['lead', 'LEAD TIME AFTER APPROVAL', 'text'],
    ['shelf', 'SHELF LIFE / STORAGE', 'text'],
    ['validity', 'PRICE VALIDITY', 'text'],
  ]
  const valid = () =>
    Boolean(
      f.name.trim() &&
      f.category.trim() &&
      f.description.trim() &&
      Number(f.price) > 0 &&
      Number(f.moq) > 0,
    )
  const beginReview = () => {
    if (!valid()) {
      window.alert('Complete required product, description, price and minimum-order fields.')
      return
    }
    setModal('review')
  }
  const record = proposalRecords.find((x) => x.id === selected) || proposalRecords[2]
  return (
    <div className="srm-page srm-proposals">
      <div className="srm-floating-badge">LankaTrade Distributors</div>
      <Banner
        icon="idea"
        title="New product proposals go directly to the Purchasing Manager for review."
        subtitle="Include clear product specifications, LKR price, available quantity and warehouse delivery terms."
      />
      <Metrics
        items={[
          {
            label: 'SUBMITTED PROPOSALS',
            value: '07',
            detail: 'Sent to Purchasing Manager',
            icon: 'file',
            tone: 'blue',
          },
          {
            label: 'PENDING REVIEW',
            value: '03',
            detail: 'Awaiting buyer decision',
            icon: 'clock',
            tone: 'orange',
          },
          {
            label: 'APPROVED',
            value: '02',
            detail: 'Accepted by Purchasing Manager',
            icon: 'check',
            tone: 'green',
          },
          {
            label: 'DRAFTS',
            value: '02',
            detail: 'Saved proposal concepts',
            icon: 'clipboard',
            tone: 'teal',
          },
        ]}
      />
      <div className="srm-proposal-grid">
        <Panel
          title="Create New Product Proposal"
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
              <div>AUREVIX Central Warehouse (warehouse only)</div>
            </Note>
            <label className="srm-field srm-field-wide">
              <span>MESSAGE TO PURCHASING MANAGER</span>
              <textarea
                value={f.message}
                rows={2}
                onChange={(e) => change('message', e.target.value)}
              />
            </label>
            <div className="srm-form-actions">
              <button className="srm-btn-soft" type="button" onClick={() => setModal('draft')}>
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
              <div className="srm-tea-pack">
                <span>LankaTrade</span>
                <img width="30" height="30" src="/figma-assets/supplier-tea-leaf.svg" alt="" />
                <strong>GREEN TEA</strong>
                <small>100 g</small>
              </div>
            </div>
            <Tag tone="teal">{f.category.toUpperCase()}</Tag>
            <h3>{f.name}</h3>
            <small>
              SKU: {f.sku} · Pack ({f.unit})
            </small>
            <strong className="srm-product-price">{money(Number(f.price) || 0)}</strong>
            <small>per pack · MOQ: {f.moq} packs</small>
            <div className="srm-preview-footer">
              Supplier · LankaTrade Distributors
              <br />
              Recipient · Purchasing Manager
            </div>
          </Panel>
          <Panel
            title="Proposal Review Workflow"
            subtitle="After supplier submits a new product offer"
          >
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
              <br />✓ All deliveries go to Central Warehouse
            </div>
          </Panel>
        </div>
      </div>
      <Panel
        title="Recent Product Proposals"
        subtitle="Monitor product suggestions submitted for Purchasing Manager review."
        badge={<Tag>SAMPLE RECORDS</Tag>}
        className="srm-history-card"
      >
        <Table
          className="srm-table-proposals"
          columns={['PROPOSAL ID', 'PRODUCT', 'PROPOSED PRICE', 'SUBMITTED', 'STATUS', 'ACTION']}
        >
          {proposalRecords
            .filter((r) =>
              `${r.id} ${r.name} ${r.status}`.toLowerCase().includes(search.toLowerCase()),
            )
            .map((r) => (
              <Entry
                key={r.id}
                items={[
                  <Cell primary={r.id} secondary="New product offer" />,
                  <Cell primary={r.name} secondary={r.sku} />,
                  r.price,
                  r.date,
                  <Tag
                    tone={
                      r.status === 'Approved'
                        ? 'green'
                        : r.status === 'Pending review'
                          ? 'orange'
                          : 'blue'
                    }
                  >
                    {r.status}
                  </Tag>,
                  <Action
                    onClick={() => {
                      setSelected(r.id)
                      setModal('details')
                    }}
                  >
                    Details
                  </Action>,
                ]}
              />
            ))}
        </Table>
        <p className="srm-table-foot">
          Purchasing Manager approvals and requested revisions appear here when backend
          notifications are connected.
        </p>
      </Panel>
      <div className="srm-bottom-tip">
        <I name="check" />{' '}
        <div>
          <strong>Supplier proposes · Purchasing Manager decides</strong>
          <small>
            All product and price values are illustrative Figma data. Actual submissions require an
            approved API and database.
          </small>
        </div>
      </div>
      {modal === 'review' && (
        <Modal onClose={() => setModal(null)} size="wide">
          <MT
            eyebrow="SUPPLIER / NEW PRODUCT PROPOSAL"
            title="Review Product Proposal"
            subtitle="Confirm your offer before sending it for buyer review."
          />
          <div className="srm-modal-summary">
            <strong>{f.name}</strong>
            <p>
              SKU: {f.sku} · {f.category}
            </p>
            <small>From LankaTrade Distributors · Amaya Senadheera</small>
          </div>
          <h3>PRODUCT &amp; PRICING DETAILS</h3>
          <div className="srm-details-grid">
            {[
              ['UNIT PRICE', money(Number(f.price) || 0) + ' / pack'],
              ['MINIMUM ORDER', f.moq + ' packs'],
              ['AVAILABLE STOCK', f.stock + ' packs'],
              ['LEAD TIME', f.lead],
              ['PACKAGING', f.unit + ' food-grade pack'],
              ['SHELF LIFE', f.shelf],
            ].map(([label, value]) => (
              <div className="srm-detail" key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <Note>
            <strong>DELIVERY DESTINATION · WAREHOUSE ONLY</strong>
            <div>AUREVIX Central Warehouse</div>
          </Note>
          <Note tone="teal">
            <strong>PURCHASING MANAGER WILL REVIEW</strong>
            <div>Buyer may approve, ask for revisions, or reject the proposal.</div>
          </Note>
          <ModalButtons
            main="Submit Proposal (Demo) →"
            alt="Back to Proposal"
            onMain={() => setModal('submitted')}
            onAlt={() => setModal(null)}
          />
          <p className="srm-modal-caveat">
            Prototype only · No product proposal is transmitted or saved.
          </p>
        </Modal>
      )}
      {modal === 'submitted' && (
        <Modal onClose={() => setModal(null)}>
          <MT
            eyebrow="PROPOSAL SUBMISSION / DEMO PREVIEW"
            title="Proposal Submission Preview"
            subtitle="The simulated outcome of submitting your product offer."
          />
          <div className="srm-success-center">
            <I name="check" size={46} />
          </div>
          <Note tone="green">
            <strong>PROP-204 · Submitted for Review (Demo)</strong>
            <div>
              {f.name} · {money(Number(f.price) || 0)} / pack
            </div>
            <small>Sample preview only; no database record was created.</small>
          </Note>
          <Note>
            <strong>PURCHASING MANAGER / IN-APP NOTIFICATION PREVIEW</strong>
            <p>New product proposal from LankaTrade</p>
            <div>
              Amaya Senadheera proposed {f.name}.<br />
              Price: {money(Number(f.price) || 0)} / pack · MOQ: {f.moq} packs
            </div>
          </Note>
          <p className="srm-modal-caveat">
            In production: persist proposal, notify Purchasing Manager, and return an ID.
          </p>
          <ModalButtons main="Done · Back to Proposals" onMain={() => setModal(null)} />
        </Modal>
      )}
      {modal === 'draft' && (
        <Modal onClose={() => setModal(null)} size="small">
          <MT
            eyebrow="PRODUCT PROPOSAL / DRAFT"
            title="Draft Preview"
            subtitle="Sample preview of a saved supplier proposal draft."
          />
          <div className="srm-modal-summary">
            <strong>{f.name}</strong>
            <p>
              {money(Number(f.price) || 0)} / pack · MOQ {f.moq} packs
            </p>
            <p>LankaTrade Distributors · Status: Draft</p>
          </div>
          <p className="srm-modal-caveat">
            This design preview does not save a draft. An API and draft storage are required to
            retain changes.
          </p>
          <ModalButtons main="Back to Proposal Form" onMain={() => setModal(null)} />
        </Modal>
      )}
      {modal === 'details' && (
        <Modal onClose={() => setModal(null)}>
          <MT
            eyebrow="SUPPLIER OFFER / PURCHASING REVIEW"
            title={`Proposal Details · ${record.id}`}
            subtitle="Proposal by Amaya Senadheera · LankaTrade Distributors"
          />
          <Note>
            <strong>BUYER REVIEW STATUS</strong>
            <div>{record.status}</div>
          </Note>
          <div className="srm-details-grid">
            {[
              ['PRODUCT', record.name],
              ['PRODUCT SKU', record.sku],
              ['QUOTED PRICE', record.price],
              ['MINIMUM QUANTITY', '100 packs'],
              ['SUBMITTED', record.date],
              ['RECIPIENT', 'Purchasing Manager'],
            ].map(([label, value]) => (
              <div className="srm-detail" key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <Note tone="orange">
            <strong>PURCHASING MANAGER NOTES</strong>
            <div>
              Buyer feedback (sample): Please clarify ingredient allergens and consider reducing the
              minimum order quantity.
            </div>
          </Note>
          <ModalButtons main="Close Details" onMain={() => setModal(null)} />
        </Modal>
      )}
    </div>
  )
}
const historyActivity = [
  [
    '21 Oct 2026',
    'PROP-203',
    'PRODUCT PROPOSAL',
    'Highland Arabica Coffee 250g submitted for review',
    'Pending review',
    'orange',
  ],
  [
    '20 Oct 2026',
    'RET-033',
    'WAREHOUSE RETURN',
    '8 Yogurt Cups reported damaged after inspection',
    'Review pending',
    'red',
  ],
  [
    '19 Oct 2026',
    'DEL-188',
    'WAREHOUSE DELIVERY',
    '90 Yogurt Cups received; 8 damaged on inspection',
    'Inspected',
    'blue',
  ],
  [
    '17 Oct 2026',
    'PROP-202',
    'PRODUCT PROPOSAL',
    'Organic Coconut Oil 500ml approved by buyer',
    'Approved',
    'green',
  ],
  [
    '16 Oct 2026',
    'PO-2402',
    'PURCHASE ORDER',
    'Rice 5kg · 120 units accepted for supply',
    'Accepted',
    'green',
  ],
  [
    '15 Oct 2026',
    'RET-031',
    'WAREHOUSE RETURN',
    '5 Fruit Juice 1L units flagged as expired',
    'Awaiting pickup',
    'orange',
  ],
  [
    '14 Oct 2026',
    'DEL-185',
    'WAREHOUSE DELIVERY',
    'White Rice 5kg · 150 units accepted at warehouse',
    'Accepted in full',
    'green',
  ],
] as const
export function SupplierHistory({ search = '' }: { search?: string }) {
  return (
    <div className="srm-page srm-history">
      <div className="srm-floating-badge">VIEW ONLY</div>
      <Banner
        icon="lock"
        title="Historical records are for viewing only no editing or status changes."
        subtitle="Review dates, quantities and outcomes. Records shown below are illustrative; no popup windows or actions are attached."
      />
      <Metrics
        items={[
          {
            label: 'PURCHASE ORDERS',
            value: '07',
            detail: 'Manager requests on record',
            icon: 'file',
            tone: 'blue',
          },
          {
            label: 'PRODUCT PROPOSALS',
            value: '07',
            detail: 'Supplier product offers',
            icon: 'clipboard',
            tone: 'teal',
          },
          {
            label: 'WAREHOUSE DELIVERIES',
            value: '04',
            detail: 'Dispatch and receipt history',
            icon: 'truck',
            tone: 'green',
          },
          {
            label: 'WAREHOUSE RETURNS',
            value: '02',
            detail: 'Damage / expiry reported',
            icon: 'history',
            tone: 'red',
          },
        ]}
      />
      <Panel
        className="srm-history-card"
        title="Recent Supplier Activity"
        subtitle="Chronological record across purchase orders, proposals, warehouse deliveries and returns."
        badge={<Tag>READ-ONLY LOG</Tag>}
      >
        <Table
          className="srm-table-activity"
          columns={['DATE', 'RECORD / CATEGORY', 'EVENT SUMMARY', 'CURRENT STATUS']}
        >
          {historyActivity
            .filter((a) => a.join(' ').toLowerCase().includes(search.toLowerCase()))
            .map(([date, id, kind, summary, status, tone]) => (
              <Entry
                key={id}
                items={[
                  date,
                  <Cell primary={id} secondary={kind} />,
                  summary,
                  <Tag tone={tone}>{status}</Tag>,
                ]}
              />
            ))}
        </Table>
        <p className="srm-table-foot">
          Newest records first · All entries are static sample history · No row actions or popups
        </p>
      </Panel>
      <Panel
        title="Purchase Order History"
        subtitle="Order requests issued by Purchasing Manager and supplier responses."
        badge={<Tag>PURCHASER ISSUED</Tag>}
      >
        <Table
          className="srm-table-simple4"
          columns={['ORDER ID', 'PRODUCT / REQUEST', 'ORDER DUE', 'STATUS']}
        >
          {[
            ['PO-2401', 'Fresh Milk 1L · 240 units', '24 Oct 2026', 'Awaiting reply', 'orange'],
            ['PO-2402', 'Rice 5kg · 120 units', '22 Oct 2026', 'Accepted', 'green'],
            ['PO-2403', 'Cleaning Liquid · 80 units', '26 Oct 2026', 'Needs review', 'orange'],
          ].map(([id, product, due, status, tone]) => (
            <Entry
              key={id}
              items={[<strong>{id}</strong>, product, due, <Tag tone={tone as Tone}>{status}</Tag>]}
            />
          ))}
        </Table>
      </Panel>
      <Panel
        title="Product Proposal History"
        subtitle="New product suggestions submitted to Purchasing Manager."
        badge={<Tag>SUPPLIER OFFERS</Tag>}
      >
        <Table
          className="srm-table-simple4"
          columns={['PROPOSAL ID', 'PRODUCT / SKU', 'PROPOSED PRICE', 'BUYER DECISION']}
        >
          {proposalRecords.map((r) => (
            <Entry
              key={r.id}
              items={[
                <strong>{r.id}</strong>,
                r.name,
                r.price,
                <Tag
                  tone={
                    r.status === 'Approved'
                      ? 'green'
                      : r.status === 'Pending review'
                        ? 'orange'
                        : 'blue'
                  }
                >
                  {r.status}
                </Tag>,
              ]}
            />
          ))}
        </Table>
      </Panel>
      <div className="srm-half-grid">
        <Panel
          title="Warehouse Delivery History"
          subtitle="Goods supplied directly to Central Warehouse."
        >
          <Table
            className="srm-table-delivery-history"
            columns={['DELIVERY ID', 'PRODUCT / RECEIVED', 'QTY', 'RESULT']}
          >
            {[
              ['DEL-188', 'Yogurt Cups', '90 units', '8 damaged', 'orange'],
              ['DEL-185', 'White Rice 5kg', '150 units', 'All accepted', 'green'],
              ['DEL-182', 'Fruit Juice 1L', '64 units', '5 expired', 'red'],
            ].map(([id, prod, qty, result, tone]) => (
              <Entry
                key={id}
                items={[<strong>{id}</strong>, prod, qty, <Tag tone={tone as Tone}>{result}</Tag>]}
              />
            ))}
          </Table>
        </Panel>
        <Panel
          title="Warehouse Return History"
          subtitle="Damage and expiry cases sent back to supplier."
        >
          <div className="srm-history-returns">
            <div>
              <strong>RET-033</strong>
              <Tag tone="red">DAMAGED</Tag>
              <p>Yogurt Cups · 8 units</p>
              <small>Supplier review pending</small>
            </div>
            <div>
              <strong>RET-031</strong>
              <Tag tone="orange">EXPIRED</Tag>
              <p>Fruit Juice 1L · 5 units</p>
              <small>Awaiting pickup</small>
            </div>
            <small>Inspection confirmed by Central Warehouse.</small>
          </div>
        </Panel>
      </div>
      <div className="srm-bottom-tip">
        <I name="lock" />
        <span>
          History is read-only · No edit, submit, status update or popup actions · Sample records
          only
        </span>
      </div>
    </div>
  )
}

type DeliveryStatus =
  | 'In Transit'
  | 'Out for Delivery'
  | 'Delivery Attempted'
  | 'Delayed'
  | 'Arrived at Warehouse'
type TrackingDialog =
  | 'select'
  | 'confirm'
  | 'details'
  | 'invoice'
  | 'credit'
  | 'download'
  | 'sent'
  | null
const demoTrack = [
  {
    id: 'DEL-202',
    po: 'PO-2402',
    name: 'Rice 5kg',
    qty: 120,
    status: 'In Transit',
    received: 'Not yet received',
    sub: 'Supplier reports progress',
    tone: 'orange',
  },
  {
    id: 'DEL-188',
    po: 'PO-2388',
    name: 'Yogurt Cups',
    qty: 90,
    status: 'Received · 8 damaged',
    received: '90 received · 82 accepted',
    sub: 'Warehouse verified',
    tone: 'orange',
  },
  {
    id: 'DEL-185',
    po: 'PO-2384',
    name: 'White Rice 5kg',
    qty: 150,
    status: 'Received · Accepted',
    received: '150 received · 150 accepted',
    sub: 'Warehouse verified',
    tone: 'green',
  },
  {
    id: 'DEL-182',
    po: 'PO-2391',
    name: 'Fruit Juice 1L',
    qty: 64,
    status: 'Received · 5 expired',
    received: '64 received · 59 accepted',
    sub: 'Warehouse verified',
    tone: 'red',
  },
] as const
export function SupplierTracking({ search = '' }: { search?: string }) {
  const [status, setStatus] = useState<DeliveryStatus>('In Transit'),
    [choice, setChoice] = useState<DeliveryStatus>('Out for Delivery'),
    [selected, setSelected] = useState('DEL-202'),
    [modal, setModal] = useState<TrackingDialog>(null),
    [note, setNote] = useState(''),
    [toast, setToast] = useState('')
  const nextStatuses: DeliveryStatus[] = [
    'Out for Delivery',
    'Delivery Attempted',
    'Delayed',
    'Arrived at Warehouse',
  ]
  const selectedDelivery = demoTrack.find((x) => x.id === selected) || demoTrack[0]
  const statusLabel = (s: string): Tone =>
    s.includes('Accepted') || s === 'Arrived at Warehouse'
      ? 'green'
      : s.includes('expired')
        ? 'red'
        : s === 'In Transit' || s === 'Delayed' || s.includes('damaged')
          ? 'orange'
          : 'blue'
  const finish = () => {
    setStatus(choice)
    setToast(
      `DEL-202 · ${status} → ${choice} — simulated update only. Purchasing Manager has not been notified.`,
    )
    setModal(null)
    setNote('')
  }
  const choose = (s: DeliveryStatus) => {
    setChoice(s)
    setModal('confirm')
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
            value: '04',
            detail: 'Active shipment records',
            icon: 'clipboard',
            tone: 'blue',
          },
          {
            label: 'IN TRANSIT',
            value: '01',
            detail: 'Supplier-reported movement',
            icon: 'truck',
            tone: 'orange',
          },
          {
            label: 'WAREHOUSE RECEIVED',
            value: '03',
            detail: 'Receiving team verified',
            icon: 'check',
            tone: 'green',
          },
          {
            label: 'INVOICES READY',
            value: '01',
            detail: 'PDF preview available',
            icon: 'receipt',
            tone: 'teal',
          },
        ]}
      />
      <Panel
        title="Track Supplier Orders"
        subtitle="Track purchasing orders sent to Central Warehouse, with manual supplier status updates."
        badge={<Tag>SUPPLIER UPDATES</Tag>}
      >
        <Table
          className="srm-table-tracking"
          columns={[
            'ORDER / DELIVERY',
            'PRODUCT / DISPATCHED',
            'CURRENT STATUS',
            'WAREHOUSE RECEIPT',
            'ACTION',
          ]}
        >
          {demoTrack
            .filter((d) => `${d.id} ${d.po} ${d.name}`.toLowerCase().includes(search.toLowerCase()))
            .map((d) => (
              <Entry
                key={d.id}
                items={[
                  <Cell primary={d.id} secondary={`${d.po} · Purchasing Manager`} />,
                  <Cell primary={d.name} secondary={`${d.qty} units shipped`} />,
                  <Tag tone={statusLabel(d.id === 'DEL-202' ? status : d.status)}>
                    {d.id === 'DEL-202' ? status : d.status}
                  </Tag>,
                  <Cell primary={d.received} secondary={d.sub} />,
                  <Action
                    onClick={() => {
                      setSelected(d.id)
                      setModal(d.id === 'DEL-202' ? 'select' : 'details')
                    }}
                  >
                    {d.id === 'DEL-202' ? 'Update Status' : 'View Tracking'}
                  </Action>,
                ]}
              />
            ))}
        </Table>
        <Note>
          <small>
            Supplier tracking updates trigger buyer notification on confirmation. A warehouse
            receipt cannot be marked by the supplier.
          </small>
        </Note>
      </Panel>
      <div className="srm-track-grid">
        <Panel
          title="Tracking Workflow"
          subtitle="Status changes are reported by authorized roles."
        >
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
          subtitle="Select an active shipment to manually report its next supplier-owned state."
        >
          <div className="srm-shipment-summary">
            <strong>PO-2402 / DEL-202</strong>
            <Tag tone={statusLabel(status)}>{status.toUpperCase()}</Tag>
            <small>Rice 5kg · 120 units · Destination: Central Warehouse</small>
          </div>
          <h4>AVAILABLE NEXT STATUSES</h4>
          <div className="srm-track-status-grid">
            {nextStatuses.map((s, i) => (
              <button
                className={`srm-track-choice ${choice === s ? 'selected' : ''} srm-${i === 2 ? 'red' : i === 3 ? 'teal' : i === 1 ? 'orange' : 'blue'}`}
                key={s}
                onClick={() => setChoice(s)}
              >
                {s === 'Arrived at Warehouse' ? 'Arrived / Awaiting Receipt' : s}
              </button>
            ))}
          </div>
          <button className="srm-btn-primary srm-full" onClick={() => setModal('select')}>
            Update Status &amp; Confirm <I name="arrow" size={14} />
          </button>
        </Panel>
      </div>
      <Panel
        title="Digital Invoices"
        subtitle="Generate the invoice from shipped goods, then review, download PDF or send it to Purchasing Manager."
      >
        <Table
          className="srm-table-invoice"
          columns={[
            'INVOICE / ORDER',
            'PRODUCT / QTY',
            'UNIT PRICE',
            'TOTAL (LKR)',
            'STATUS',
            'ACTIONS',
          ]}
        >
          {[
            [
              'INV-718',
              'PO-2384 · DEL-185',
              'White Rice 5kg',
              '150 units',
              'LKR 1,250.00',
              '187,500.00',
              'Ready to send',
              'green',
            ],
            [
              'INV-717',
              'PO-2388 · DEL-188',
              'Yogurt Cups',
              '90 units · 8 returned',
              'LKR 240.00',
              'Pending credit',
              'Adjustment needed',
              'orange',
            ],
          ].map(([id, po, prod, qty, unit, total, st, tone]) => (
            <Entry
              key={id}
              items={[
                <Cell primary={id} secondary={po} />,
                <Cell primary={prod} secondary={qty} />,
                unit,
                <strong className={tone === 'green' ? 'srm-ink-green' : 'srm-ink-orange'}>
                  {total}
                </strong>,
                <Tag tone={tone as Tone}>{st}</Tag>,
                <Action onClick={() => setModal(id === 'INV-718' ? 'invoice' : 'credit')}>
                  View Invoice
                </Action>,
              ]}
            />
          ))}
        </Table>
        <p className="srm-table-foot">
          Invoice totals follow product quantity × unit price. Returns may require credit notes
          before finalization.
        </p>
      </Panel>
      <div className="srm-bottom-tip">
        <I name="shield" />
        <div>
          <strong>Order Tracking · Clear accountability</strong>
          <small>
            Supplier submits updates and invoice requests; Purchasing Manager is notified on
            confirmation. Warehouse alone records receipt. Illustrative records only.
          </small>
        </div>
      </div>
      {toast && (
        <div className="srm-toast" role="status">
          <I name="check" />
          <span>{toast}</span>
          <button onClick={() => setToast('')} aria-label="Dismiss notification">
            <I name="close" size={16} />
          </button>
        </div>
      )}
      {modal === 'select' && (
        <Modal onClose={() => setModal(null)} size="wide">
          <MT
            eyebrow="ORDER TRACKING / MANUAL STATUS UPDATE"
            title="Update Delivery Status"
            subtitle="Report supplier-side progress for an active delivery."
          />
          <div className="srm-modal-summary">
            <strong>PO-2402 / DEL-202</strong>
            <p>Rice 5kg · 120 units · LankaTrade Distributors</p>
            <small>Current status: {status}</small>
          </div>
          <h3>CHOOSE AN UPDATED STATUS</h3>
          <div className="srm-radio-choices">
            {nextStatuses.map((s) => (
              <button type="button" key={s} onClick={() => choose(s)}>
                <span className="srm-radio-circle" />
                <div>
                  <strong>{s}</strong>
                  <small>
                    {s === 'Out for Delivery'
                      ? 'Courier is delivering to Central Warehouse.'
                      : s === 'Delayed'
                        ? 'Delivery is delayed; share a revised ETA.'
                        : s === 'Arrived at Warehouse'
                          ? 'Driver reached the warehouse; receipt not yet verified.'
                          : 'Delivery attempted; receiving has not been confirmed.'}
                  </small>
                </div>
                <I name="chevron" />
              </button>
            ))}
          </div>
          <Note>
            <strong>WAREHOUSE RECEIPT REQUIRES WAREHOUSE MANAGER VERIFICATION</strong>
            <div>
              Reporting arrival does not automatically mark the goods as received or accepted.
            </div>
          </Note>
          <p className="srm-modal-caveat">
            Demo only · Manual status updates need backend persistence and a notification service.
          </p>
        </Modal>
      )}
      {modal === 'confirm' && (
        <Modal onClose={() => setModal(null)}>
          <MT
            eyebrow="SUPPLIER / CONFIRM MANUAL TRACKING UPDATE"
            title="Confirm Order Status"
            subtitle="Review the shipment state before notifying Purchasing Manager."
          />
          <div className="srm-modal-summary">
            <strong>PO-2402 · DEL-202</strong>
            <p>Rice 5kg · 120 units · Destination: Central Warehouse</p>
          </div>
          <div className="srm-status-transition">
            <div>
              <small>CURRENT STATUS</small>
              <strong>{status}</strong>
            </div>
            <I name="arrow" size={25} />
            <div className="srm-success-box">
              <small>NEW STATUS</small>
              <strong>{choice}</strong>
            </div>
          </div>
          <label className="srm-field srm-field-wide">
            <span>COMMENT / REVISED ETA (OPTIONAL)</span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Tracking ref TRK-202, ETA 24 Oct 2026 · 10:00 AM"
            />
          </label>
          <Note>
            <strong>Purchasing Manager notification</strong>
            <p>
              PO-2402: {status} → {choice}
            </p>
            <small>Demo preview · No real message will be sent.</small>
          </Note>
          <ModalButtons
            main="Confirm Update & Notify →"
            alt="Change Status"
            onMain={finish}
            onAlt={() => setModal('select')}
          />
        </Modal>
      )}
      {modal === 'details' && (
        <Modal onClose={() => setModal(null)}>
          <MT
            eyebrow="SUPPLIER / TRACKING DETAILS"
            title={`Tracking Details · ${selectedDelivery.id}`}
            subtitle="Warehouse verification status and delivery record"
          />
          <Note tone={selectedDelivery.tone as Tone}>
            <strong>{selectedDelivery.status}</strong>
            <div>
              {selectedDelivery.received} · {selectedDelivery.sub}
            </div>
          </Note>
          <div className="srm-details-grid">
            {[
              ['LINKED PURCHASE ORDER', selectedDelivery.po],
              ['PRODUCT', selectedDelivery.name],
              ['DISPATCHED QUANTITY', selectedDelivery.qty + ' units'],
              ['DESTINATION', 'AUREVIX Central Warehouse'],
              ['WAREHOUSE RECEIPT', selectedDelivery.received],
              ['VERIFICATION', 'Central Warehouse'],
            ].map(([label, value]) => (
              <div className="srm-detail" key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <p className="srm-modal-caveat">
            Supplier cannot edit warehouse-confirmed receiving records.
          </p>
          <ModalButtons main="Close Details" onMain={() => setModal(null)} />
        </Modal>
      )}
      {modal === 'invoice' && (
        <Modal onClose={() => setModal(null)} size="wide">
          <MT
            eyebrow="SUPPLIER DIGITAL INVOICE / SAMPLE DOCUMENT"
            title="INVOICE · INV-718"
            subtitle="READY TO SEND"
          />
          <div className="srm-invoice-address">
            <div>
              <strong>LankaTrade Distributors</strong>
              <small>Supplier: Amaya Senadheera</small>
              <small>Issue: 21 Oct 2026</small>
            </div>
            <div>
              <strong>BILL TO</strong>
              <small>AUREVIX Purchasing Manager</small>
              <small>Purchase Order PO-2384</small>
            </div>
            <div>
              <strong>SHIP TO / DELIVERY</strong>
              <small>AUREVIX Central Warehouse</small>
              <small>Warehouse-verified DEL-185</small>
            </div>
          </div>
          <h3>INVOICE PRODUCTS</h3>
          <Table
            className="srm-table-simple4"
            columns={['PRODUCT', 'QTY', 'UNIT PRICE', 'TOTAL (LKR)']}
          >
            <Entry
              items={[
                <Cell primary="White Rice 5kg" secondary="DEL-185 · PO-2384" />,
                '150',
                '1,250.00',
                '187,500.00',
              ]}
            />
          </Table>
          <div className="srm-invoice-totals">
            <span>Subtotal</span>
            <strong>LKR 187,500.00</strong>
            <span>Credits / adjustments</span>
            <strong>LKR 0.00</strong>
            <span>TOTAL / BEFORE UNASSESSED TAX</span>
            <strong>LKR 187,500.00</strong>
          </div>
          <p className="srm-modal-caveat">
            Tax and payment terms: to be confirmed in the production invoice.
          </p>
          <ModalButtons
            main="Send to Purchasing Manager →"
            alt="Download Invoice PDF ↓"
            onMain={() => setModal('sent')}
            onAlt={() => setModal('download')}
          />
          <p className="srm-modal-caveat">
            Demo invoice only. PDF export and sending require the real application.
          </p>
        </Modal>
      )}
      {modal === 'credit' && (
        <Modal onClose={() => setModal(null)}>
          <MT
            eyebrow="RETURN ADJUSTMENT PENDING"
            title="Invoice INV-717"
            subtitle="Yogurt Cups · PO-2388 · DEL-188"
          />
          <Note tone="red">
            <strong>8 DAMAGED UNITS FLAGGED AT WAREHOUSE</strong>
            <div>
              90 units shipped / received, 8 damaged. Credit resolution must be approved before
              invoice finalization.
            </div>
          </Note>
          <div className="srm-details-grid">
            {[
              ['Product supplied', '90 units'],
              ['Unit price', 'LKR 240.00'],
              ['Original gross amount', 'LKR 21,600.00'],
              ['8 damaged units credit', '– LKR 1,920.00'],
              ['PROVISIONAL AFTER CREDIT', 'LKR 19,680.00'],
            ].map(([label, value]) => (
              <div className="srm-detail" key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <p className="srm-modal-caveat">
            Await Purchasing Manager credit / return approval. No final PDF yet.
          </p>
          <ModalButtons main="Close Invoice" onMain={() => setModal(null)} />
        </Modal>
      )}
      {(modal === 'download' || modal === 'sent') && (
        <Modal onClose={() => setModal(null)} size="small">
          <MT
            eyebrow="SUPPLIER INVOICE / DEMO PREVIEW"
            title={modal === 'download' ? 'Invoice Download Guide' : 'Invoice Sending Preview'}
            subtitle="This prototype does not perform live invoice operations."
          />
          <Note>
            <strong>
              {modal === 'download'
                ? 'PDF download is not connected'
                : 'Purchasing Manager notification preview'}
            </strong>
            <div>
              {modal === 'download'
                ? 'A production endpoint must generate the PDF and return a downloadable file.'
                : 'INV-718 is ready for Purchasing Manager review. No actual notification was sent.'}
            </div>
          </Note>
          <ModalButtons main="Back to Invoices" onMain={() => setModal(null)} />
        </Modal>
      )}
    </div>
  )
}
type SupplierProfileData = { name: string; email: string; phone: string; company: string }
type SupplierProfileProps = {
  profile: SupplierProfileData
  onProfileChange: (data: SupplierProfileData) => void
}
type ProfileForm = {
  first: string
  middle: string
  last: string
  display: string
  dob: string
  nic: string
  gender: string
  town: string
  email: string
  mobile: string
  address: string
  city: string
  province: string
}
const initialProfileForm: ProfileForm = {
  first: 'Amaya',
  middle: '',
  last: 'Senadheera',
  display: 'Amaya Senadheera',
  dob: '',
  nic: '',
  gender: '',
  town: '',
  email: 'amaya.senadheera@example.com',
  mobile: '',
  address: '',
  city: '',
  province: '',
}
export function SupplierProfile({ profile, onProfileChange }: SupplierProfileProps) {
  const [data, setData] = useState<ProfileForm>({
      ...initialProfileForm,
      display: profile.name,
      email: profile.email === 'supplier@example.com' ? initialProfileForm.email : profile.email,
    }),
    [saved, setSaved] = useState(false),
    [avatar, setAvatar] = useState<string | undefined>(undefined),
    file = useRef<HTMLInputElement>(null)
  const set = (key: keyof ProfileForm, val: string) => setData((s) => ({ ...s, [key]: val }))
  const age = useMemo(() => {
    if (!data.dob) return '—'
    const d = new Date(data.dob)
    if (Number.isNaN(d.getTime())) return '—'
    const now = new Date()
    return String(
      now.getFullYear() -
        d.getFullYear() -
        (now.getMonth() < d.getMonth() ||
        (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())
          ? 1
          : 0),
    )
  }, [data.dob])
  const changePic = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (!['image/jpeg', 'image/png'].includes(f.type) || f.size > 5 * 1024 * 1024) {
      window.alert('Choose a JPG or PNG file no larger than 5 MB.')
      return
    }
    if (avatar) URL.revokeObjectURL(avatar)
    setAvatar(URL.createObjectURL(f))
  }
  const save = (e: FormEvent) => {
    e.preventDefault()
    onProfileChange({
      ...profile,
      name: data.display || `${data.first} ${data.last}`,
      email: data.email,
      phone: data.mobile || profile.phone,
    })
    setSaved(true)
  }
  const field = (key: keyof ProfileForm, label: string, placeholder = '', type = 'text') => (
    <label className="srm-field" key={key}>
      <span>{label}</span>
      <input
        type={type}
        value={data[key]}
        onChange={(e) => set(key, e.target.value)}
        placeholder={placeholder}
        required={label.includes('*')}
      />
    </label>
  )
  return (
    <div className="srm-page srm-profile-page">
      <div className="srm-floating-badge">My account · Supplier</div>
      <Panel title="Profile picture" subtitle="Upload or update the image shown on your profile.">
        <div className="srm-photo-area">
          <span className="srm-photo-avatar">
            {avatar ? <img src={avatar} alt="Supplier profile preview" /> : 'AS'}
          </span>
          <div>
            <input
              ref={file}
              type="file"
              accept="image/png,image/jpeg"
              onChange={changePic}
              hidden
            />
            <div className="srm-photo-buttons">
              <button
                className="srm-btn-primary"
                type="button"
                onClick={() => file.current?.click()}
              >
                Upload photo
              </button>
              <button
                className="srm-btn-soft"
                type="button"
                onClick={() => {
                  if (avatar) URL.revokeObjectURL(avatar)
                  setAvatar(undefined)
                  if (file.current) file.current.value = ''
                }}
              >
                Remove photo
              </button>
            </div>
            <small>JPG or PNG · Max 5 MB · Recommended 400 × 400 px</small>
          </div>
        </div>
      </Panel>
      <form onSubmit={save} className="srm-profile-form">
        <Panel
          title="Personal information"
          subtitle="Edit the name and personal details on your profile."
        >
          <div className="srm-profile-fields three">
            {field('first', 'First name *')}
            {field('middle', 'Middle name')}
            {field('last', 'Last name *')}
            {field('display', 'Display name')}
            {field('dob', 'Date of birth', '', 'date')}
            {field('nic', 'NIC / National ID', 'Enter NIC / ID')}
            <label className="srm-field">
              <span>Gender</span>
              <select value={data.gender} onChange={(e) => set('gender', e.target.value)}>
                <option value="">Choose gender</option>
                <option>Female</option>
                <option>Male</option>
                <option>Other</option>
                <option>Prefer not to say</option>
              </select>
            </label>
            {field('town', 'Home town', 'Enter home town')}
            <label className="srm-field">
              <span>Age</span>
              <input value={age} readOnly aria-label="Calculated age" />
            </label>
          </div>
        </Panel>
        <Panel
          title="Contact & address"
          subtitle="Update your preferred contact methods and address."
        >
          <div className="srm-profile-fields two">
            {field('email', 'Email address *', '', 'email')}
            {field('mobile', 'Mobile number *', 'Add mobile number', 'tel')}
            {field('address', 'Address line 1', 'Enter home address')}
            {field('city', 'City', 'Enter city')}
            <label className="srm-field">
              <span>Province</span>
              <select value={data.province} onChange={(e) => set('province', e.target.value)}>
                <option value="">Choose province</option>
                {[
                  'Western',
                  'Central',
                  'Southern',
                  'Northern',
                  'Eastern',
                  'North Western',
                  'North Central',
                  'Uva',
                  'Sabaragamuwa',
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
        </Panel>
        <Panel
          title="Supplier & business details"
          subtitle="Business details can be reviewed here. Verified supplier records are managed by the organization."
        >
          <div className="srm-profile-fields four">
            {(
              [
                { label: 'Supplier role', value: 'Supplier' },
                {
                  label: 'Business / company',
                  value:
                    profile.company === 'AUREVIX Demo Supplier'
                      ? 'LankaTrade Distributors'
                      : profile.company,
                },
                { label: 'Registration date', value: '25/02/2025' },
                { label: 'Supply category', value: 'Not specified' },
                { label: 'Business type', value: 'Distributor' },
                { label: 'Supplier ID', value: 'Not assigned' },
                { label: 'Business registration', value: 'Not provided' },
                { label: 'Account status', value: 'Active' },
              ] as Pair[]
            ).map(({ label, value }) => (
              <label className="srm-field" key={label}>
                <span>{label}</span>
                <input value={value} readOnly />
              </label>
            ))}
          </div>
        </Panel>
        <div className="srm-profile-actions">
          <div>
            <strong>Review supplier profile details before saving</strong>
            <small>
              This prototype previews profile changes; live saving needs backend integration.
            </small>
          </div>
          <button
            type="button"
            className="srm-btn-soft"
            onClick={() => setData(initialProfileForm)}
          >
            Cancel
          </button>
          <button type="submit" className="srm-btn-primary">
            Save Changes
          </button>
        </div>
      </form>
      {saved && (
        <Modal onClose={() => setSaved(false)} size="small">
          <MT
            eyebrow="SUPPLIER PROFILE"
            title="Profile updated (demo)"
            subtitle={`Profile changes for ${data.display} are previewed in this Figma prototype.`}
          />
          <div className="srm-success-center">
            <I name="check" size={44} />
          </div>
          <Note>
            <strong>SUPPLIER ACCOUNT</strong>
            <div>
              Check personal and company details. Organization-verified fields may require approval.
            </div>
          </Note>
          <ModalButtons main="← Back to Profile" onMain={() => setSaved(false)} />
        </Modal>
      )}
    </div>
  )
}
