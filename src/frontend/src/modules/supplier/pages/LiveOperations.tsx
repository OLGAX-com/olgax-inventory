import { useEffect, useRef, useState, type FormEvent } from 'react'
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
import type {
  Offer,
  Portal,
  PortalOrder,
  Proposal,
  ProposalLine,
  ProposalLineDraft,
  SupplierLowStockOpportunity,
} from '../types/portal'
import {
  dateLabel,
  amount,
  product,
  stage,
  match,
  quantity,
  filterSupplierOffers,
  formatCount,
} from '../services/presentation'
import {
  deliveryNoteSubmission,
  invoiceDocumentLines,
  offerCurrentDisplayStatus,
  offerPageForSearch,
  offerRevisionLabel,
  proposalOpportunityDefaults,
  receivedQuantitySummary,
  remainingDeliveryQuantity,
} from '../services/workflowPresentation'
import {
  formatLocalDateTime,
  preserveUnchangedDateTimeUtc,
  utcToLocalDateTimeInput,
} from '../../../utils/dateTime'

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
const proposalName = (p: Proposal) =>
  p.lines?.length ? p.lines.map((line) => line.product).join(', ') : p.details.name
const proposalSku = (p: Proposal) =>
  p.lines?.length ? p.lines.map((line) => line.sku).join(', ') : p.details.sku
const proposalPrice = (p: Proposal) =>
  p.lines?.length ? amount(p.lines[0].unitPrice) : price(p.details)
const count = formatCount
function ProposalLineDetails({ lines }: { lines: ProposalLine[] }) {
  return (
    <div className="srm-proposal-lines">
      {lines.map((line) => (
        <div className="srm-proposal-line" key={line.productSkuId}>
          <span>
            <strong>
              {line.product} · {line.sku}
              {line.variantId ? ` · Variant ${line.variantId}` : ''}
            </strong>
            <small>
              {line.unit} · Proposed order quantity: {line.proposedOrderQuantity} · Unit price: LKR{' '}
              {line.unitPrice.toFixed(2)} · Minimum order quantity: {line.minimumOrderQuantity} ·
              Available stock: {line.availableQuantity ?? 'Not supplied'}
            </small>
          </span>
        </div>
      ))}
    </div>
  )
}
function ProposalDraftLineDetails({
  lines,
  products,
}: {
  lines: ProposalLineDraft[]
  products: Portal['offerProducts']
}) {
  return (
    <div className="srm-proposal-lines">
      {lines.map((line) => {
        const product = products.find((item) => item.productSkuId === line.productSkuId)
        return (
          <div className="srm-proposal-line" key={line.productSkuId}>
            <span>
              <strong>{product?.productName ?? product?.sku ?? 'Catalogue SKU'}</strong>
              <small>
                {product?.sku} · Proposed order quantity: {line.proposedOrderQuantity} · Unit price:
                LKR {line.unitPrice} · Minimum order quantity: {line.minimumOrderQuantity} ·
                Available stock: {line.availableQuantity || 'Not supplied'}
              </small>
            </span>
          </div>
        )
      })}
    </div>
  )
}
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
export function LiveProposals({
  portal,
  search,
  opportunity,
}: Props & { opportunity?: SupplierLowStockOpportunity | null }) {
  const opportunityDefaults = proposalOpportunityDefaults(opportunity)
  const [section, setSection] = useState<'proposals' | 'offers'>('proposals')
  const { profile, proposals, contacts } = portal.data
  const [editing, setEditing] = useState<Proposal>()
  const [f, setF] = useState<Offer>(blank)
  const [proposalType, setProposalType] = useState<'new-product' | 'catalogue'>(
    opportunityDefaults.proposalType,
  )
  const [lines, setLines] = useState<ProposalLineDraft[]>([])
  const [lineSkuId, setLineSkuId] = useState(opportunityDefaults.lineSkuId)
  const [lineQuantity, setLineQuantity] = useState(opportunityDefaults.lineQuantity)
  const [linePrice, setLinePrice] = useState('')
  const [lineMinimum, setLineMinimum] = useState('1')
  const [lineAvailable, setLineAvailable] = useState('')
  const [recipient, setRecipient] = useState('')
  const [review, setReview] = useState(false)
  const [selected, setSelected] = useState<Proposal>()
  const [notice, setNotice] = useState(opportunityDefaults.notice)
  const change = (key: keyof Offer, value: string) => {
    setF({ ...f, [key]: value })
    setNotice('')
  }
  const open = (record?: Proposal, nextType?: 'new-product' | 'catalogue') => {
    setEditing(record)
    setF(record?.details ?? blank)
    const mode = nextType ?? (record?.lines?.length ? 'catalogue' : 'new-product')
    setProposalType(mode)
    setLines(
      (record?.lines ?? []).map((line) => ({
        productSkuId: line.productSkuId,
        proposedOrderQuantity: String(line.proposedOrderQuantity),
        unitPrice: String(line.unitPrice),
        minimumOrderQuantity: String(line.minimumOrderQuantity),
        availableQuantity: line.availableQuantity == null ? '' : String(line.availableQuantity),
      })),
    )
    setLineSkuId('')
    setLineQuantity('1')
    setLinePrice('')
    setLineMinimum('1')
    setLineAvailable('')
    setRecipient(record?.contactId ?? '')
    setSelected(undefined)
    setNotice('')
  }
  const save = async (submit: boolean) => {
    if (proposalType === 'new-product' && !f.name.trim()) {
      setNotice('Enter a product name to save your draft.')
      return
    }
    if (proposalType === 'catalogue' && !lines.length) {
      setNotice('Add at least one active catalogue SKU to this proposal.')
      return
    }
    if (
      await portal.save('proposals', {
        id: editing?.id ?? null,
        version: editing?.version ?? 0,
        details: f,
        buyerId: recipient || null,
        submit,
        lines:
          proposalType === 'catalogue'
            ? lines.map((line) => ({
                productSkuId: line.productSkuId,
                proposedOrderQuantity: Number(line.proposedOrderQuantity),
                unitPrice: Number(line.unitPrice),
                minimumOrderQuantity: Number(line.minimumOrderQuantity),
                availableQuantity: line.availableQuantity.trim()
                  ? Number(line.availableQuantity)
                  : null,
              }))
            : [],
      })
    ) {
      open(undefined, proposalType)
      setReview(false)
      setNotice(
        submit
          ? 'Proposal sent for review.'
          : 'Draft saved. Reopen it in My Proposals to continue.',
      )
    }
  }
  const addLine = () => {
    if (
      !lineSkuId ||
      lines.some((line) => line.productSkuId === lineSkuId) ||
      !Number.isInteger(Number(lineQuantity)) ||
      Number(lineQuantity) <= 0 ||
      !Number.isFinite(Number(linePrice)) ||
      Number(linePrice) <= 0 ||
      !Number.isInteger(Number(lineMinimum)) ||
      Number(lineMinimum) <= 0 ||
      (lineAvailable.trim() !== '' &&
        (!Number.isFinite(Number(lineAvailable)) || Number(lineAvailable) < 0))
    ) {
      setNotice(
        'Choose a unique SKU and enter a positive proposed quantity, price and minimum quantity. Available quantity is optional.',
      )
      return
    }
    setLines((current) => [
      ...current,
      {
        productSkuId: lineSkuId,
        proposedOrderQuantity: lineQuantity,
        unitPrice: linePrice,
        minimumOrderQuantity: lineMinimum,
        availableQuantity: lineAvailable,
      },
    ])
    setLineSkuId('')
    setLineQuantity('1')
    setLinePrice('')
    setLineMinimum('1')
    setLineAvailable('')
    setNotice('')
  }
  const beginReview = () => setReview(true)
  const rows = proposals.filter((p) =>
    match(search, ref(p), proposalName(p), proposalSku(p), p.status),
  )
  const total = (status: string) => count(proposals.filter((p) => p.status === status).length)
  if (section === 'offers')
    return <LiveSupplierOffers portal={portal} search={search} onSectionChange={setSection} />
  return (
    <div className="srm-page srm-proposals">
      <SupplierSectionTabs selected={section} onChange={setSection} />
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
            <label className="srm-field srm-field-wide">
              <span>PROPOSAL TYPE</span>
              <select
                value={proposalType}
                onChange={(event) => {
                  setProposalType(event.target.value as 'new-product' | 'catalogue')
                  setNotice('')
                }}
              >
                <option value="new-product">New product not in the catalogue</option>
                <option value="catalogue">Existing catalogue products</option>
              </select>
            </label>
            {proposalType === 'new-product' ? (
              <>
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
              </>
            ) : (
              <>
                <p>
                  Each line references an active catalogue SKU. Proposed order quantity, minimum
                  order quantity and available stock are separate values.
                </p>
                {portal.offersError && <p role="alert">{portal.offersError}</p>}
                <div className="srm-field-grid">
                  <label className="srm-field">
                    <span>PRODUCT SKU *</span>
                    <select
                      value={lineSkuId}
                      onChange={(event) => setLineSkuId(event.target.value)}
                    >
                      <option value="">Select an active product SKU</option>
                      {portal.offerProducts.map((item) => (
                        <option key={item.productSkuId} value={item.productSkuId}>
                          {item.sku} · {item.productName} ({item.unitName})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="srm-field">
                    <span>PROPOSED ORDER QUANTITY *</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={lineQuantity}
                      onChange={(event) => setLineQuantity(event.target.value)}
                    />
                  </label>
                  <label className="srm-field">
                    <span>PROPOSED UNIT PRICE (LKR) *</span>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={linePrice}
                      onChange={(event) => setLinePrice(event.target.value)}
                    />
                  </label>
                  <label className="srm-field">
                    <span>MINIMUM ORDER QUANTITY *</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={lineMinimum}
                      onChange={(event) => setLineMinimum(event.target.value)}
                    />
                  </label>
                  <label className="srm-field">
                    <span>AVAILABLE STOCK (OPTIONAL)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.001"
                      value={lineAvailable}
                      onChange={(event) => setLineAvailable(event.target.value)}
                    />
                  </label>
                </div>
                <button type="button" className="srm-btn-soft" onClick={addLine}>
                  Add catalogue line
                </button>
                {!!lines.length && (
                  <div className="srm-proposal-lines">
                    <h3>PROPOSED LINES</h3>
                    {lines.map((line, index) => {
                      const product = portal.offerProducts.find(
                        (item) => item.productSkuId === line.productSkuId,
                      )
                      const historyLine = portal.data.proposals
                        .flatMap((proposal) => proposal.lines ?? [])
                        .find((item) => item.productSkuId === line.productSkuId)
                      const sku = product?.sku ?? historyLine?.sku ?? 'SKU'
                      return (
                        <div className="srm-proposal-line" key={line.productSkuId}>
                          <span>
                            <strong>
                              {sku} ·{' '}
                              {product?.productName ?? historyLine?.product ?? 'Catalogue product'}
                            </strong>
                            <small>
                              Proposed order quantity: {line.proposedOrderQuantity} · Minimum order
                              quantity: {line.minimumOrderQuantity} · Available stock:{' '}
                              {line.availableQuantity === ''
                                ? 'Not supplied'
                                : line.availableQuantity}{' '}
                              · LKR {line.unitPrice}
                            </small>
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${sku} line`}
                            onClick={() =>
                              setLines((current) =>
                                current.filter((_, lineIndex) => lineIndex !== index),
                              )
                            }
                          >
                            Remove
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </>
            )}
            <div className="srm-form-divider">DELIVERY &amp; ADDITIONAL INFORMATION</div>
            <Note>
              <strong>DELIVERY DESTINATION</strong>
              <div>Receiving warehouse specified on the order</div>
            </Note>
            <label className="srm-field srm-field-wide">
              <span>MESSAGE TO PURCHASING MANAGER</span>
              <textarea
                value={f.message}
                rows={2}
                onChange={(e) => change('message', e.target.value)}
              />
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
            {proposalType === 'catalogue' ? (
              <>
                <Tag tone="teal">CANONICAL CATALOGUE LINES</Tag>
                {!lines.length && <p>Add one or more SKUs to preview the proposal.</p>}
                {lines.map((line) => {
                  const product = portal.offerProducts.find(
                    (item) => item.productSkuId === line.productSkuId,
                  )
                  const historyLine = portal.data.proposals
                    .flatMap((proposal) => proposal.lines ?? [])
                    .find((item) => item.productSkuId === line.productSkuId)
                  return (
                    <div className="srm-proposal-line" key={line.productSkuId}>
                      <span>
                        <strong>
                          {product?.productName ?? historyLine?.product ?? 'Catalogue product'}
                        </strong>
                        <small>
                          {product?.sku ?? historyLine?.sku ?? ''} · Order quantity{' '}
                          {line.proposedOrderQuantity} · LKR {line.unitPrice}
                        </small>
                      </span>
                    </div>
                  )
                })}
                <small>
                  Available stock and minimum order quantity are separate from proposed order
                  quantity.
                </small>
              </>
            ) : (
              <>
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
              </>
            )}
            <div className="srm-preview-footer">
              {profile.company || profile.name}
              <br />
              {contacts.find((c) => c.id === recipient)?.name}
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
              <br />✓ All deliveries go to the designated warehouse
            </div>
          </Panel>
        </div>
      </div>
      <Panel
        title="My Proposals"
        subtitle="Open a draft or a requested revision to continue editing."
      >
        <Table
          className="srm-table-proposals"
          columns={['PROPOSAL', 'PRODUCT', 'UNIT PRICE', 'UPDATED', 'STATUS', 'ACTION']}
        >
          {rows.map((p) => (
            <Entry
              key={p.id}
              items={[
                ref(p),
                <Cell primary={proposalName(p)} secondary={proposalSku(p)} />,
                proposalPrice(p),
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
          {proposalType === 'catalogue' ? (
            <ProposalDraftLineDetails lines={lines} products={portal.offerProducts} />
          ) : (
            <OfferDetails offer={f} />
          )}
          {portal.error && <p role="alert">{portal.error}</p>}
          {recipient &&
          contacts.some((c) => c.id === recipient) &&
          (proposalType === 'catalogue'
            ? lines.length > 0 &&
              lines.every(
                (line) =>
                  Number.isInteger(Number(line.proposedOrderQuantity)) &&
                  Number(line.proposedOrderQuantity) > 0 &&
                  Number(line.unitPrice) > 0 &&
                  Number.isInteger(Number(line.minimumOrderQuantity)) &&
                  Number(line.minimumOrderQuantity) > 0,
              )
            : f.category.trim() &&
              f.description.trim() &&
              Number(f.price) > 0 &&
              Number(f.moq) > 0) ? (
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
          <MT eyebrow={ref(selected)} title={proposalName(selected)} subtitle={selected.status} />
          {selected.lines?.length ? (
            <ProposalLineDetails lines={selected.lines} />
          ) : (
            <OfferDetails offer={selected.details} />
          )}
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

function SupplierSectionTabs({
  selected,
  onChange,
}: {
  selected: 'proposals' | 'offers'
  onChange: (value: 'proposals' | 'offers') => void
}) {
  return (
    <nav className="srm-offer-tabs" aria-label="Supplier catalog and proposals">
      <button
        type="button"
        aria-current={selected === 'proposals' ? 'page' : undefined}
        className={selected === 'proposals' ? 'selected' : ''}
        onClick={() => onChange('proposals')}
      >
        Product Proposals
      </button>
      <button
        type="button"
        aria-current={selected === 'offers' ? 'page' : undefined}
        className={selected === 'offers' ? 'selected' : ''}
        onClick={() => onChange('offers')}
      >
        My Product Offers
      </button>
    </nav>
  )
}

function LiveSupplierOffers({
  portal,
  search,
  onSectionChange,
}: {
  portal: Portal
  search: string
  onSectionChange: (value: 'proposals' | 'offers') => void
}) {
  const [skuId, setSkuId] = useState(''),
    [priceValue, setPriceValue] = useState(''),
    [available, setAvailable] = useState(''),
    [validUntil, setValidUntil] = useState('')
  const [originalValidUntil, setOriginalValidUntil] = useState(''),
    [offerSearch, setOfferSearch] = useState(''),
    [offerPageState, setOfferPageState] = useState({ search, page: 1 })
  const [editing, setEditing] = useState<import('../types/portal').SupplierOffer>(),
    [historyFor, setHistoryFor] = useState<import('../types/portal').SupplierOffer>(),
    [history, setHistory] = useState<import('../types/portal').SupplierOfferRevision[] | null>(null)
  const [historyError, setHistoryError] = useState(''),
    [notice, setNotice] = useState(''),
    [formError, setFormError] = useState(''),
    [status, setStatus] = useState<'All' | 'Active' | 'Withdrawn' | 'Expired'>('All'),
    [saving, setSaving] = useState(false),
    [withdraw, setWithdraw] = useState<import('../types/portal').SupplierOffer>()
  const offerPage = offerPageForSearch(search, offerPageState)
  const setOfferPage = (page: number) => setOfferPageState({ search, page })
  const rows = filterSupplierOffers(portal.offers, offerSearch, status).filter((o) =>
    match(search, o.sku, o.productName, o.status, o.supplierName),
  )
  const pageSize = 25,
    totalPages = Math.max(1, Math.ceil(rows.length / pageSize)),
    currentPage = Math.min(offerPage, totalPages)
  const visibleRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const reset = () => {
    setSkuId('')
    setPriceValue('')
    setAvailable('')
    setValidUntil('')
    setOriginalValidUntil('')
    setEditing(undefined)
    setFormError('')
  }
  const start = (offer?: import('../types/portal').SupplierOffer) => {
    const localExpiry = utcToLocalDateTimeInput(offer?.validUntilUtc ?? null)
    setEditing(offer)
    setSkuId(offer?.productSkuId ?? '')
    setPriceValue(offer ? String(offer.unitPrice) : '')
    setAvailable(offer?.availableQuantity == null ? '' : String(offer.availableQuantity))
    setValidUntil(localExpiry)
    setOriginalValidUntil(localExpiry)
    setFormError('')
  }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setFormError('')
    const priceNumber = Number(priceValue),
      availableNumber = available === '' ? null : Number(available)
    if (
      !skuId ||
      !Number.isFinite(priceNumber) ||
      priceNumber <= 0 ||
      !/^\d+(\.\d{1,2})?$/.test(priceValue) ||
      (availableNumber !== null &&
        (!Number.isFinite(availableNumber) ||
          availableNumber < 0 ||
          !/^\d+(\.\d{1,3})?$/.test(available)))
    ) {
      setFormError(
        'Enter an active SKU, a positive LKR price (up to 2 decimals), and optional nonnegative availability (up to 3 decimals).',
      )
      return
    }
    setSaving(true)
    const validUntilUtc = preserveUnchangedDateTimeUtc(
      editing?.validUntilUtc ?? null,
      originalValidUntil,
      validUntil,
    )
    const ok = await portal.saveOffer(
      {
        productSkuId: skuId,
        unitPrice: priceNumber,
        availableQuantity: availableNumber,
        validUntilUtc,
      },
      editing,
    )
    setSaving(false)
    if (ok) {
      setNotice(editing ? 'Offer updated.' : 'Offer published.')
      reset()
    } else setFormError(portal.offersError || 'Offer could not be saved.')
  }
  const openHistory = async (offer: import('../types/portal').SupplierOffer) => {
    setHistoryFor(offer)
    setHistory(null)
    setHistoryError('')
    try {
      setHistory(await portal.offerHistory(offer.id))
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : 'History could not be loaded.')
    }
  }
  const confirmWithdraw = async () => {
    if (!withdraw) return
    setSaving(true)
    const ok = await portal.withdrawOffer(withdraw)
    setSaving(false)
    setWithdraw(undefined)
    if (ok) setNotice('Offer withdrawn.')
  }
  return (
    <div className="srm-page srm-proposals srm-supplier-offers">
      <SupplierSectionTabs selected="offers" onChange={onSectionChange} />
      <div className="srm-floating-badge">
        {portal.data.profile.company || portal.data.profile.name}
      </div>
      <Banner
        icon="box"
        title="Publish your price and available supply for an existing AUREVIX product SKU."
        subtitle="Availability is supplier-reported capacity. It does not change warehouse or branch inventory."
      />
      {notice && <Note>{notice}</Note>}
      {portal.offersError && (
        <div role="alert">
          <p>{portal.offersError}</p>
          <button type="button" onClick={portal.reloadOffers}>
            Retry offers
          </button>
        </div>
      )}
      <Panel
        title={editing ? 'Edit product offer' : 'Publish a product offer'}
        subtitle="Only active Admin product SKUs are selectable. Supplier offers use LKR."
      >
        <form onSubmit={save}>
          <div className="srm-field-grid">
            <label className="srm-field">
              <span>PRODUCT SKU *</span>
              <select
                required
                value={skuId}
                disabled={Boolean(editing)}
                onChange={(e) => setSkuId(e.target.value)}
              >
                <option value="">Select an active product SKU</option>
                {portal.offerProducts.map((p) => (
                  <option key={p.productSkuId} value={p.productSkuId}>
                    {p.sku} · {p.productName} ({p.unitName})
                  </option>
                ))}
              </select>
            </label>
            <label className="srm-field">
              <span>UNIT PRICE (LKR) *</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={priceValue}
                onChange={(e) => setPriceValue(e.target.value)}
              />
            </label>
            <label className="srm-field">
              <span>AVAILABLE QUANTITY</span>
              <input
                type="number"
                min="0"
                step="0.001"
                value={available}
                placeholder="Leave blank if unknown"
                onChange={(e) => setAvailable(e.target.value)}
              />
            </label>
            <label className="srm-field">
              <span>OFFER EXPIRY (YOUR LOCAL TIME)</span>
              <input
                type="datetime-local"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </label>
          </div>
          <p className="srm-field-hint">
            Availability is not warehouse stock. Existing purchase-order prices remain unchanged
            when this offer is updated.
          </p>
          {formError && <p role="alert">{formError}</p>}
          <div className="srm-form-actions">
            <button
              className="srm-btn-primary"
              type="submit"
              disabled={saving || portal.offersLoading}
            >
              {saving ? 'Saving…' : editing ? 'Save offer' : 'Publish offer'}
            </button>
            {editing && (
              <button className="srm-btn-soft" type="button" disabled={saving} onClick={reset}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </Panel>
      <Panel
        title="My Product Offers"
        subtitle="Review current, expired and withdrawn offers and their immutable revision history."
      >
        <div className="srm-offer-list-filters">
          <label className="srm-field">
            <span>SEARCH PRODUCT OR SKU</span>
            <input
              type="search"
              value={offerSearch}
              onChange={(e) => {
                setOfferSearch(e.target.value)
                setOfferPage(1)
              }}
              placeholder="Product name or canonical SKU"
            />
          </label>
          <label className="srm-field">
            <span>OFFER STATUS</span>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as typeof status)
                setOfferPage(1)
              }}
            >
              <option>All</option>
              <option>Active</option>
              <option>Expired</option>
              <option>Withdrawn</option>
            </select>
          </label>
        </div>
        {portal.offersLoading && <p role="status">Loading product offers…</p>}
        {!portal.offersLoading && !rows.length && (
          <p className="sp-live-empty" role="status">
            No product offers match this filter.
          </p>
        )}
        {rows.length > 0 && (
          <>
            <p className="srm-offer-page-info" role="status">
              Showing {(currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, rows.length)} of {rows.length} offers
            </p>
            <Table
              className="srm-table-offers"
              columns={[
                'SKU / PRODUCT',
                'UNIT PRICE',
                'AVAILABLE QUANTITY',
                'VALID UNTIL',
                'STATUS',
                'ACTIONS',
              ]}
            >
              {visibleRows.map((o) => {
                const displayStatus = offerCurrentDisplayStatus(o.status, o.isExpired)
                return (
                  <Entry
                    key={o.id}
                    items={[
                      <Cell primary={`${o.sku} · ${o.productName}`} secondary={o.unitName} />,
                      `${o.currencyCode} ${o.unitPrice.toFixed(2)}`,
                      o.availableQuantity == null
                        ? 'Not stated'
                        : `${o.availableQuantity} ${o.unitCode}`,
                      o.validUntilUtc ? formatLocalDateTime(o.validUntilUtc) : 'No expiry',
                      <Tag
                        tone={
                          displayStatus === 'Withdrawn'
                            ? 'red'
                            : displayStatus === 'Expired'
                              ? 'orange'
                              : 'green'
                        }
                      >
                        {displayStatus}
                      </Tag>,
                      <div className="srm-offer-actions">
                        <Action onClick={() => start(o)}>Edit</Action>
                        <Action onClick={() => void openHistory(o)}>History</Action>
                        {o.status === 'Active' && (
                          <Action onClick={() => setWithdraw(o)}>Withdraw</Action>
                        )}
                      </div>,
                    ]}
                  />
                )
              })}
            </Table>
            <nav className="srm-offer-pagination" aria-label="Product offer pages">
              <button
                type="button"
                className="srm-btn-soft"
                disabled={currentPage <= 1}
                onClick={() => setOfferPage(currentPage - 1)}
              >
                Previous
              </button>
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                className="srm-btn-soft"
                disabled={currentPage >= totalPages}
                onClick={() => setOfferPage(currentPage + 1)}
              >
                Next
              </button>
            </nav>
          </>
        )}
      </Panel>
      {historyFor && (
        <Modal
          size="wide"
          onClose={() => {
            setHistoryFor(undefined)
            setHistory(null)
          }}
        >
          <MT
            eyebrow="SUPPLIER OFFER HISTORY"
            title={`${historyFor.sku} · ${historyFor.productName}`}
            subtitle="Each revision records the supplier-submitted price and availability."
          />
          {historyError && (
            <div role="alert">
              <p>{historyError}</p>
              <button type="button" onClick={() => void openHistory(historyFor)}>
                Retry history
              </button>
            </div>
          )}
          {history === null && !historyError && <p role="status">Loading offer history…</p>}
          {history?.map((h) => {
            const currentEffectiveStatus = offerCurrentDisplayStatus(
              historyFor.status,
              historyFor.isExpired,
            )
            return (
              <div className="srm-offer-history" key={h.revision}>
                <strong>
                  Revision {h.revision} ·{' '}
                  {offerRevisionLabel(
                    h.revision,
                    historyFor.revision,
                    h.status,
                    currentEffectiveStatus,
                  )}
                </strong>
                <p>
                  {h.currencyCode} {h.unitPrice.toFixed(2)} per {h.unitName} · Availability:{' '}
                  {h.availableQuantity ?? 'Not stated'} · Expiry:{' '}
                  {h.validUntilUtc ? formatLocalDateTime(h.validUntilUtc) : 'None'}
                </p>
                <small>
                  {h.actorName} · {formatLocalDateTime(h.changedAtUtc)}
                </small>
              </div>
            )
          })}
          <ModalButtons
            main="Close"
            onMain={() => {
              setHistoryFor(undefined)
              setHistory(null)
            }}
          />
        </Modal>
      )}
      {withdraw && (
        <Modal size="small" onClose={() => setWithdraw(undefined)}>
          <MT
            eyebrow="WITHDRAW OFFER"
            title="Withdraw this product offer?"
            subtitle={`${withdraw.sku} · ${withdraw.productName}`}
          />
          <Note>
            Purchasing will no longer see this offer in the active comparison feed. Its revision
            history is retained.
          </Note>
          <ModalButtons
            main={saving ? 'Withdrawing…' : 'Confirm withdrawal'}
            alt="Cancel"
            onMain={() => void confirmWithdraw()}
            onAlt={() => setWithdraw(undefined)}
          />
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
      proposals.map((p) => [
        ref(p),
        p.details.name + ' ' + p.details.sku,
        price(p.details),
        p.status,
      ]),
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
              new Set(orders.flatMap((o) => o.receipts.map((r) => o.warehouse + ' ' + r.reference)))
                .size,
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
      <Panel
        className="srm-history-card"
        title="Recent Supplier Activity"
        badge={<Tag>READ-ONLY LOG</Tag>}
      >
        <Table
          className="srm-table-activity"
          columns={['DATE', 'ACTIVITY', 'DESCRIPTION', 'STATUS']}
        >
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

const supplierDocumentPrintCss = `
  @page { size: A4; margin: 18mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #172b46; font: 10.5pt/1.5 Arial, sans-serif; }
  .sup-print-document { width: 100%; overflow-wrap: anywhere; }
  .sup-print-brand { border-bottom: 2px solid #1d4ed8; padding: 0 0 12px; margin-bottom: 24px; }
  .sup-print-brand strong { display: block; color: #153e75; font-size: 20pt; letter-spacing: .12em; }
  .sup-print-brand small { color: #52647b; font-size: 8pt; letter-spacing: .08em; }
  .sup-print-document h1 { color: #102b4e; font-size: 22pt; margin: 0 0 18px; }
  .sup-print-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 18px; margin: 0 0 22px; }
  .sup-print-meta div { border-bottom: 1px solid #d6deea; padding: 0 0 8px; }
  .sup-print-meta dt { color: #53657c; font-size: 8pt; font-weight: bold; text-transform: uppercase; }
  .sup-print-meta dd { margin: 3px 0 0; font-weight: 600; }
  .sup-print-lines { width: 100%; border-collapse: collapse; margin: 0 0 18px; }
  .sup-print-lines th { background: #edf3fb; color: #19395e; text-align: left; font-size: 8pt; }
  .sup-print-lines th, .sup-print-lines td { border-bottom: 1px solid #d6deea; padding: 9px 7px; vertical-align: top; }
  .sup-print-lines td:last-child, .sup-print-lines th:last-child { text-align: right; }
  .sup-print-lines small { display: block; color: #52647b; margin-top: 2px; }
  .sup-print-total { display: flex; justify-content: flex-end; gap: 28px; border-top: 2px solid #1d4ed8; padding-top: 12px; font-size: 14pt; font-weight: bold; }
  .sup-print-note { margin-top: 28px; padding: 12px; border: 1px solid #b7c5d8; background: #f6f8fb; font-size: 9pt; }
  .sup-print-document button { display: none !important; }
  @media print { .sup-print-document { break-inside: auto; } tr { break-inside: avoid; page-break-inside: avoid; } }
`

function printSupplierDocument(button: HTMLButtonElement, title: string) {
  const content = button.closest('article')?.cloneNode(true) as HTMLElement | undefined
  if (!content) return
  content.querySelectorAll('button').forEach((item) => item.remove())
  const frame = globalThis.document.createElement('iframe')
  frame.title = title + ' print view'
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;'
  globalThis.document.body.append(frame)
  const doc = frame.contentDocument
  const view = frame.contentWindow
  if (!doc || !view) {
    frame.remove()
    return
  }
  doc.open()
  doc.write(
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
      supplierDocumentPrintCss +
      '</style></head><body></body></html>',
  )
  doc.close()
  doc.title = title
  doc.body.append(content)
  view.addEventListener('afterprint', () => frame.remove(), { once: true })
  view.print()
}

export function Invoice({ order: o }: { order: PortalOrder }) {
  const lines = invoiceDocumentLines(o)
  return (
    <article className="sup-invoice sup-print-document">
      <header className="sup-print-brand">
        <strong>AUREVIX</strong>
        <small>INVENTORY MANAGEMENT SYSTEM</small>
      </header>
      <h1>{o.invoicedAt ? 'Invoice' : 'Order value'}</h1>
      <dl className="sup-print-meta">
        {o.invoicedAt && (
          <div>
            <dt>Invoice reference</dt>
            <dd>INV-{o.reference}</dd>
          </div>
        )}
        <div>
          <dt>Purchase order</dt>
          <dd>{o.reference}</dd>
        </div>
        <div>
          <dt>Supplier</dt>
          <dd>{o.supplier}</dd>
        </div>
        <div>
          <dt>Destination warehouse</dt>
          <dd>{o.warehouse}</dd>
        </div>
        {o.invoicedAt && (
          <div>
            <dt>Issue date</dt>
            <dd>{dateLabel(o.invoicedAt)}</dd>
          </div>
        )}
      </dl>
      <table className="sup-print-lines">
        <thead>
          <tr>
            <th>Product / SKU</th>
            <th>Quantity</th>
            <th>Unit price (LKR)</th>
            <th>Line total (LKR)</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.sku}>
              <td>
                {line.product}
                <small>
                  {line.sku} · {line.unit}
                </small>
              </td>
              <td>
                {line.quantity} {line.unit}
              </td>
              <td>{amount(line.unitPrice)}</td>
              <td>{amount(line.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="sup-print-total">
        <span>Total</span>
        <span>{amount(o.total)}</span>
      </div>
      {o.invoicedAt && (
        <p>
          <button
            type="button"
            className="srm-btn-soft"
            onClick={(e) => printSupplierDocument(e.currentTarget, 'Invoice INV-' + o.reference)}
          >
            Print / Save PDF
          </button>
        </p>
      )}
    </article>
  )
}

export function DeliveryNoteDocument({
  document,
}: {
  document: PortalOrder['deliveryNotes'][number]
}) {
  return (
    <article className="sup-invoice sup-print-document">
      <header className="sup-print-brand">
        <strong>AUREVIX</strong>
        <small>INVENTORY MANAGEMENT SYSTEM</small>
      </header>
      <h1>Delivery Note</h1>
      <dl className="sup-print-meta">
        <div>
          <dt>Delivery note reference</dt>
          <dd>{document.reference}</dd>
        </div>
        <div>
          <dt>Purchase order</dt>
          <dd>{document.purchaseOrderReference}</dd>
        </div>
        <div>
          <dt>Supplier</dt>
          <dd>{document.supplier}</dd>
        </div>
        <div>
          <dt>Destination warehouse</dt>
          <dd>{document.warehouse}</dd>
        </div>
        <div>
          <dt>Issue date</dt>
          <dd>{dateLabel(document.issuedAt)}</dd>
        </div>
      </dl>
      <table className="sup-print-lines">
        <thead>
          <tr>
            <th>Product / SKU</th>
            <th>Unit</th>
            <th>Supplier-reported quantity</th>
          </tr>
        </thead>
        <tbody>
          {document.lines.map((line) => (
            <tr key={line.sku}>
              <td>
                {line.product}
                <small>{line.sku}</small>
              </td>
              <td>{line.unit}</td>
              <td>{line.quantity}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sup-print-note">
        Supplier-reported quantities do not constitute Warehouse receipt or inventory posting.
        Warehouse staff record and verify actual receipt separately.
      </p>
      <p>
        <button
          type="button"
          className="srm-btn-soft"
          onClick={(e) =>
            printSupplierDocument(e.currentTarget, 'Delivery Note ' + document.reference)
          }
        >
          Print / Save PDF
        </button>
      </p>
    </article>
  )
}

function InvoiceConfirmation({
  order,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  order: PortalOrder
  pending: boolean
  error: string
  onCancel: () => void
  onConfirm: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const lines = invoiceDocumentLines(order)
  useEffect(() => {
    heading.current?.focus()
  }, [])
  return (
    <section className="srm-invoice-confirm" aria-busy={pending}>
      <div className="srm-modal-title">
        <div>FINAL INVOICE REVIEW</div>
        <h2 id="srm-modal-title" ref={heading} tabIndex={-1}>
          Confirm invoice for {order.reference}
        </h2>
        <p>
          Review the fully received Purchase Order values before sending the invoice to Purchasing.
        </p>
      </div>
      <dl className="srm-invoice-address">
        <div>
          <strong>Supplier</strong>
          <small>{order.supplier}</small>
        </div>
        <div>
          <strong>Destination warehouse</strong>
          <small>{order.warehouse}</small>
        </div>
      </dl>
      <p className="srm-invoice-received">
        Fully received quantities by order line: <strong>{receivedQuantitySummary(order)}</strong>
      </p>
      <div className="srm-confirm-table-wrap">
        <table className="sup-print-lines srm-confirm-table">
          <thead>
            <tr>
              <th>Product / SKU</th>
              <th>Received / ordered</th>
              <th>Unit price</th>
              <th>Line total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.sku}>
                <td>
                  {line.product}
                  <small>
                    {line.sku} · {line.unit}
                  </small>
                </td>
                <td>
                  {line.received} / {line.quantity} {line.unit}
                </td>
                <td>{amount(line.unitPrice)}</td>
                <td>{amount(line.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="srm-invoice-totals">
        <span>Final invoice amount (LKR)</span>
        <strong>{amount(order.total)}</strong>
      </div>
      {error && (
        <p className="srm-inline-error" role="alert">
          {error}
        </p>
      )}
      <div className="srm-modal-buttons">
        <button type="button" className="srm-btn-primary" disabled={pending} onClick={onConfirm}>
          {pending ? 'Sending invoice…' : 'Confirm & Send'}
        </button>
        <button type="button" className="srm-btn-soft" disabled={pending} onClick={onCancel}>
          Cancel
        </button>
      </div>
      {pending && <p role="status">Sending the invoice to Purchasing…</p>}
    </section>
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
  const [deliveryQuantities, setDeliveryQuantities] = useState<Record<string, string>>({})
  const [invoiceConfirmation, setInvoiceConfirmation] = useState(false)
  const [invoiceAttempted, setInvoiceAttempted] = useState(false)
  const [deliveryAttempted, setDeliveryAttempted] = useState(false)
  const [actionPending, setActionPending] = useState(false)
  const [actionError, setActionError] = useState('')
  const invoiceTrigger = useRef<HTMLButtonElement>(null)
  const current = rows.find((o) => o.id === id) ?? rows.find((o) => o.shipments.length)
  const deliverySubmission = selected ? deliveryNoteSubmission(selected, deliveryQuantities) : null
  const close = () => {
    if (actionPending) return
    setSelected(undefined)
    setChoice('')
    setNote('')
    setInvoiceConfirmation(false)
    setInvoiceAttempted(false)
    setDeliveryAttempted(false)
    setActionError('')
  }
  const dismissInvoiceConfirmation = () => {
    if (actionPending) return
    setInvoiceConfirmation(false)
    setActionError('')
    requestAnimationFrame(() => invoiceTrigger.current?.focus())
  }
  const confirm = async (o: PortalOrder) => {
    if (actionPending) return
    setActionError('')
    setActionPending(true)
    try {
      if (
        await portal.save('orders/' + o.id + '/shipment', {
          version: o.version,
          status: choice,
          note,
        })
      ) {
        setNotice(o.reference + ' · ' + choice + '. Purchasing has been notified.')
        setActionPending(false)
        close()
      } else
        setActionError('The shipment update was not saved. Review the server message and retry.')
    } finally {
      setActionPending(false)
    }
  }
  const sendInvoice = async (o: PortalOrder) => {
    if (actionPending || !o.canInvoice || o.invoicedAt) return
    setInvoiceAttempted(true)
    setActionError('')
    setActionPending(true)
    try {
      if (await portal.save('orders/' + o.id + '/invoice', { version: o.version })) {
        setNotice(o.reference + ' · Invoice issued. Purchasing has been notified.')
        setInvoiceConfirmation(false)
        setActionPending(false)
        close()
      } else setActionError('The invoice was not issued. Review the server message and retry.')
    } finally {
      setActionPending(false)
    }
  }
  const createDeliveryNote = async (o: PortalOrder) => {
    const submission = deliveryNoteSubmission(o, deliveryQuantities)
    if (!submission.valid || actionPending) return
    setDeliveryAttempted(true)
    setActionError('')
    setActionPending(true)
    try {
      if (
        await portal.save('orders/' + o.id + '/delivery-note', {
          version: o.version,
          lines: submission.lines,
        })
      ) {
        setNotice(o.reference + ' · delivery note issued. Warehouse receipt remains separate.')
        setDeliveryQuantities({})
        setActionPending(false)
        close()
      } else
        setActionError('The delivery note was not issued. Review the server message and retry.')
    } finally {
      setActionPending(false)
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
                    setActionError('')
                    setDeliveryAttempted(false)
                    setInvoiceAttempted(false)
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
                <Action
                  onClick={() => {
                    setActionError('')
                    setInvoiceAttempted(false)
                    setDeliveryAttempted(false)
                    setSelected(o)
                  }}
                >
                  Review
                </Action>,
              ]}
            />
          ))}
          {!rows.length && <p className="sp-live-empty">No matching orders.</p>}
        </Table>
      </Panel>
      {selected && (
        <Modal
          size="wide"
          onClose={() => {
            if (actionPending) return
            if (invoiceConfirmation) dismissInvoiceConfirmation()
            else close()
          }}
        >
          {invoiceConfirmation ? (
            <InvoiceConfirmation
              order={selected}
              pending={actionPending}
              error={invoiceAttempted ? portal.error || actionError : ''}
              onCancel={dismissInvoiceConfirmation}
              onConfirm={() => void sendInvoice(selected)}
            />
          ) : (
            <>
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
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </label>
                  {(portal.error || actionError) && (
                    <p className="srm-inline-error" role="alert">
                      {portal.error || actionError}
                    </p>
                  )}
                  <ModalButtons
                    main={actionPending ? 'Updating…' : 'Update Status & Notify'}
                    onMain={() => void confirm(selected)}
                    alt="Cancel"
                    onAlt={close}
                  />
                </>
              ) : (
                <>
                  {selected.deliveryNotes.map((document) => (
                    <DeliveryNoteDocument key={document.id} document={document} />
                  ))}
                  {selected.response === 'Accepted' &&
                    !selected.receipts.length &&
                    selected.lines.some(
                      (line) =>
                        remainingDeliveryQuantity(line.quantity, selected.deliveryNotes, line.sku) >
                        0,
                    ) && (
                      <section className="sup-invoice">
                        <h3>
                          {selected.deliveryNotes.length ? 'Add a delivery note' : 'Delivery note'}
                        </h3>
                        <p>
                          Record supplier-reported quantities up to the remaining order quantities.
                          Warehouse receipt remains separate.
                        </p>
                        {selected.lines.map((line, index) => {
                          const remaining = remainingDeliveryQuantity(
                            line.quantity,
                            selected.deliveryNotes,
                            line.sku,
                          )
                          if (remaining <= 0) return null
                          const fieldId = `delivery-quantity-${index}`
                          const helpId = `${fieldId}-help`
                          const errorId = `${fieldId}-error`
                          const value = deliveryQuantities[line.sku] ?? String(remaining)
                          const validation = deliverySubmission?.errors[line.sku]
                          return (
                            <div className="srm-delivery-quantity-field" key={line.sku}>
                              <label className="srm-field" htmlFor={fieldId}>
                                {line.product} · remaining {remaining} {line.unit}
                                <input
                                  id={fieldId}
                                  aria-label={`${line.sku} delivery quantity`}
                                  aria-invalid={Boolean(validation)}
                                  aria-describedby={validation ? `${helpId} ${errorId}` : helpId}
                                  type="number"
                                  min={1}
                                  max={remaining}
                                  step={1}
                                  value={value}
                                  onChange={(e) =>
                                    setDeliveryQuantities((current) => ({
                                      ...current,
                                      [line.sku]: e.target.value,
                                    }))
                                  }
                                />
                              </label>
                              <small id={helpId} className="srm-delivery-quantity-help">
                                Permitted remaining quantity: 1–{remaining} {line.unit}.
                              </small>
                              {validation && (
                                <p id={errorId} className="srm-inline-error" role="alert">
                                  {validation}
                                </p>
                              )}
                            </div>
                          )
                        })}
                        {deliveryAttempted && (portal.error || actionError) && (
                          <p className="srm-inline-error" role="alert">
                            {portal.error || actionError}
                          </p>
                        )}
                        <button
                          type="button"
                          className="srm-btn-primary srm-delivery-issue"
                          disabled={actionPending || !deliverySubmission?.valid}
                          onClick={() => void createDeliveryNote(selected)}
                        >
                          {actionPending ? 'Issuing delivery note…' : 'Issue delivery note'}
                        </button>
                      </section>
                    )}
                  <Invoice order={selected} />
                  {selected.receipts.map((r, i) => (
                    <p key={i}>
                      {r.reference} · {r.product} × {r.received} · {dateLabel(r.date)} · {r.status}
                    </p>
                  ))}
                  {selected.shipments.map((s) => (
                    <button
                      className="srm-btn-soft"
                      key={s}
                      disabled={actionPending}
                      onClick={() => setChoice(s)}
                    >
                      {s}
                    </button>
                  ))}
                  {selected.canInvoice && !selected.invoicedAt && (
                    <div className="srm-modal-buttons">
                      <button
                        ref={invoiceTrigger}
                        type="button"
                        className="srm-btn-primary"
                        onClick={() => {
                          setActionError('')
                          setInvoiceAttempted(false)
                          setInvoiceConfirmation(true)
                        }}
                      >
                        Send invoice to Purchasing
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
