import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PageProps } from './pageTypes'
import type { FormEvent, InputHTMLAttributes } from 'react'
import type {
  PurchasingQuotation,
  PurchasingQuotationDraft,
  PurchasingQuotationHistory,
  SupplierPublishedOffer,
  SupplierPublishedOfferRevision,
} from '../types/domain'
import { PurchasingApiError } from '../services/realPurchasingService'
import {
  ActionBar,
  DefinitionList,
  Information,
  Metrics,
  Panel,
  SearchField,
  SelectField,
} from '../components/WorkspaceUI'
import { MAX_NOTES_LENGTH, MAX_ORDER_LINES } from '../utils/purchaseOrderLimits'
import { dateLabel } from '../utils/workspace'
import { formatLocalDateTime } from '../../../utils/dateTime'

type QuotationLineDraft = PurchasingQuotationDraft['lines'][number]
type QuotationForm = Omit<PurchasingQuotationDraft, 'lines'> & { lines: QuotationLineDraft[] }
type LoadState = 'loading' | 'ready' | 'error'

const newQuotation = (): QuotationForm => ({
  supplierExternalId: '',
  supplierNameSnapshot: '',
  externalQuotationReference: '',
  quotationDate: '',
  validFrom: '',
  validUntil: '',
  currencyCode: 'LKR',
  notes: '',
  lines: [newLine()],
})

const newLine = (): QuotationLineDraft => ({
  productExternalId: '',
  productCodeSnapshot: '',
  productNameSnapshot: '',
  unitSnapshot: '',
  quotedQuantity: '1',
  unitPrice: '',
  availableQuantity: '',
})

export function RealSupplierComparisonPage({
  data,
  service,
  navigate,
  notify,
  search,
  onSearch: setSearch,
  onDirty,
  route,
}: PageProps) {
  const [quotations, setQuotations] = useState<PurchasingQuotation[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [supplierId, setSupplierId] = useState(route.supplierId ?? '')
  const [productId, setProductId] = useState('')
  const [currency, setCurrency] = useState('')
  const [compared, setCompared] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState(route.quotationId ?? '')
  const [history, setHistory] = useState<PurchasingQuotationHistory[] | null>(null)
  const [historyError, setHistoryError] = useState('')
  const [historyLoading, setHistoryLoading] = useState(false)
  const [compareHistoryRevision, setCompareHistoryRevision] = useState<number | null>(null)
  const [editing, setEditing] = useState<QuotationForm | null>(null)
  const [formErrors, setFormErrors] = useState<Record<string, string[]>>({})
  const [formMessage, setFormMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const requestId = useRef(0)
  const historyRequest = useRef(0)
  const load = useCallback(async () => {
    const currentRequest = ++requestId.current
    setLoadState('loading')
    try {
      if (!service.getQuotations) throw new Error('The Purchasing quotation API is unavailable.')
      const result = await service.getQuotations({
        search: search.trim(),
        supplierId,
        productId,
        currency,
      })
      if (currentRequest !== requestId.current) return
      setQuotations(result)
      setLoadState('ready')
    } catch {
      if (currentRequest === requestId.current) setLoadState('error')
    }
  }, [service, search, supplierId, productId, currency])

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        void load()
      },
      search ? 250 : 0,
    )
    return () => window.clearTimeout(timer)
  }, [load, search])

  const products = useMemo(() => {
    const found = new Map<string, string>()
    for (const quote of quotations)
      for (const line of quote.lines)
        found.set(
          line.productExternalId,
          `${line.productNameSnapshot} - ${line.productCodeSnapshot}`,
        )
    return [...found].sort((left, right) => left[1].localeCompare(right[1]))
  }, [quotations])
  const suppliers = useMemo(() => {
    const found = new Map<string, string>()
    for (const quote of quotations) found.set(quote.supplierExternalId, quote.supplierNameSnapshot)
    return [...found].sort((left, right) => left[1].localeCompare(right[1]))
  }, [quotations])
  const currencies = useMemo(
    () => [...new Set(quotations.map((quote) => quote.currencyCode))].sort(),
    [quotations],
  )
  const lines = quotations.flatMap((quotation) =>
    quotation.lines
      .filter((line) => !productId || line.productExternalId === productId)
      .map((line) => ({ quotation, line })),
  )
  const selected = quotations.find((item) => item.id === selectedId)
  const comparedRevision = history?.find((item) => item.revision === compareHistoryRevision)
  const selectedComparisons = lines.filter((item) => compared.includes(item.quotation.id))

  const beginEdit = (quotation?: PurchasingQuotation) => {
    if (editing) {
      document.querySelector<HTMLElement>('.p-quotation-form input')?.focus()
      return
    }
    setFormErrors({})
    setFormMessage('')
    onDirty(true)
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('.p-quotation-form input')?.focus(),
    )
    setEditing(
      quotation
        ? {
            id: quotation.id,
            revision: quotation.revision,
            supplierExternalId: quotation.supplierExternalId,
            supplierNameSnapshot: quotation.supplierNameSnapshot,
            externalQuotationReference: quotation.externalQuotationReference ?? '',
            quotationDate: quotation.quotationDate,
            validFrom: quotation.validFrom ?? '',
            validUntil: quotation.validUntil ?? '',
            currencyCode: quotation.currencyCode,
            notes: quotation.notes ?? '',
            lines: quotation.lines.map((line) => ({
              productExternalId: line.productExternalId,
              productCodeSnapshot: line.productCodeSnapshot,
              productNameSnapshot: line.productNameSnapshot,
              unitSnapshot: line.unitSnapshot,
              quotedQuantity: line.quotedQuantity,
              unitPrice: line.unitPrice,
              availableQuantity: line.availableQuantity ?? '',
            })),
          }
        : newQuotation(),
    )
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editing || !service.saveQuotation) return
    setSaving(true)
    setFormErrors({})
    setFormMessage('')
    try {
      const saved = await service.saveQuotation({
        ...editing,
        supplierExternalId: editing.supplierExternalId.trim(),
        supplierNameSnapshot: editing.supplierNameSnapshot.trim(),
        externalQuotationReference: editing.externalQuotationReference?.trim() || null,
        currencyCode: editing.currencyCode.trim().toUpperCase(),
        notes: editing.notes?.trim() || null,
        lines: editing.lines.map((line) => ({
          ...line,
          productExternalId: line.productExternalId.trim(),
          productCodeSnapshot: line.productCodeSnapshot.trim(),
          productNameSnapshot: line.productNameSnapshot.trim(),
          unitSnapshot: line.unitSnapshot.trim(),
          quotedQuantity: line.quotedQuantity.trim(),
          unitPrice: line.unitPrice.trim(),
          availableQuantity: line.availableQuantity?.trim() || null,
        })),
      })
      historyRequest.current++
      setHistoryLoading(false)
      setHistoryError('')
      onDirty(false)
      setEditing(null)
      setSelectedId(saved.id)
      setHistory(null)
      setCompareHistoryRevision(null)
      if (search || productId || supplierId || currency) {
        setSearch('')
        setProductId('')
        setSupplierId('')
        setCurrency('')
      } else await load()
      notify({
        kind: 'success',
        title: editing.id ? 'Quotation record updated' : 'Quotation recorded',
        message: `${saved.reference} was saved. This records the supplied quote values; it does not confirm the Supplier issued them.`,
      })
    } catch (error) {
      if (error instanceof PurchasingApiError && Object.keys(error.errors).length)
        setFormErrors(error.errors)
      else
        setFormMessage(error instanceof Error ? error.message : 'The quotation could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const openHistory = async (quotation: PurchasingQuotation) => {
    const attempt = ++historyRequest.current
    setSelectedId(quotation.id)
    setHistory(null)
    setHistoryError('')
    setHistoryLoading(true)
    setCompareHistoryRevision(null)
    try {
      if (!service.getQuotationHistory) throw new Error('Quotation record history is unavailable.')
      const result = await service.getQuotationHistory(quotation.id)
      if (historyRequest.current === attempt) setHistory(result)
    } catch (error) {
      if (historyRequest.current === attempt)
        setHistoryError(
          error instanceof Error ? error.message : 'Quotation history could not be loaded.',
        )
    } finally {
      if (historyRequest.current === attempt) setHistoryLoading(false)
    }
  }

  const setLine = (index: number, key: keyof QuotationLineDraft, value: string) =>
    setEditing((current) =>
      current
        ? {
            ...current,
            lines: current.lines.map((line, currentIndex) =>
              currentIndex === index ? { ...line, [key]: value } : line,
            ),
          }
        : current,
    )

  return (
    <>
      <SupplierOfferComparison data={data} service={service} />
      <Metrics
        items={[
          {
            label: 'Recorded quotations',
            value: quotations.length,
            note: 'Externally supplied values saved by your account',
          },
          {
            label: 'Suppliers',
            value: suppliers.length,
            note: 'External references and saved name snapshots',
          },
          {
            label: 'Product lines',
            value: quotations.reduce((sum, item) => sum + item.lines.length, 0),
            note: 'No tax, freight, discount, or payable totals',
          },
        ]}
      />
      <div className="p-filter-bar">
        <SearchField
          label="Search quotations"
          placeholder="Search supplier, quote reference, product, or code"
          value={search}
          onChange={setSearch}
        />
        <SelectField
          label="Supplier"
          value={supplierId}
          onChange={setSupplierId}
          options={suppliers.map(([value, label]) => ({ value, label }))}
        />
        <SelectField
          label="Product"
          value={productId}
          onChange={setProductId}
          options={products.map(([value, label]) => ({ value, label }))}
        />
        <SelectField
          label="Currency"
          value={currency}
          onChange={setCurrency}
          options={currencies.map((value) => ({ value, label: value }))}
        />
        <button
          className="p01-primary"
          type="button"
          disabled={!!editing}
          onClick={() => beginEdit()}
        >
          Record quotation
        </button>
      </div>

      <Panel
        title="Supplier quotation comparison"
        subtitle="Compare quoted unit prices only within their recorded currency and unit. Availability and validity are supplier-provided snapshots; no preferred Supplier is selected automatically."
      >
        {loadState === 'loading' && <p role="status">Loading saved quotations…</p>}
        {loadState === 'error' && (
          <div role="alert">
            <p>Saved quotations could not be loaded. No demo offers were substituted.</p>
            <button type="button" onClick={() => void load()}>
              Retry
            </button>
          </div>
        )}
        {loadState === 'ready' && quotations.length === 0 && (
          <p className="p01-empty" role="status">
            No recorded quotations match these filters. Record details from an actual externally
            received supplier quotation.
          </p>
        )}
        {loadState === 'ready' && quotations.length > 0 && (
          <div className="p-table-wrap">
            <table className="p-table">
              <caption className="p01-sr-only">
                Saved supplier quotation product lines and comparison values
              </caption>
              <thead>
                <tr>
                  <th scope="col">Compare</th>
                  <th scope="col">Product</th>
                  <th scope="col">Supplier snapshot</th>
                  <th scope="col">Quote reference</th>
                  <th scope="col">Quoted unit price</th>
                  <th scope="col">Quoted quantity</th>
                  <th scope="col">Availability</th>
                  <th scope="col">Validity</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {lines.map(({ quotation, line }) => (
                  <tr key={`${quotation.id}-${line.lineNumber}`}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Compare ${line.productNameSnapshot} from ${quotation.supplierNameSnapshot}`}
                        checked={compared.includes(quotation.id)}
                        onChange={(event) =>
                          setCompared((current) =>
                            event.target.checked
                              ? [...new Set([...current, quotation.id])]
                              : current.filter((id) => id !== quotation.id),
                          )
                        }
                      />
                    </td>
                    <th scope="row">
                      {line.productNameSnapshot}
                      <small className="p-quote-secondary">
                        {line.productCodeSnapshot} · {line.unitSnapshot}
                      </small>
                    </th>
                    <td>
                      {quotation.supplierNameSnapshot}
                      <small className="p-quote-secondary">
                        External ID: {quotation.supplierExternalId}
                      </small>
                    </td>
                    <td>
                      {quotation.externalQuotationReference || quotation.reference}
                      <small className="p-quote-secondary">
                        Dated {dateLabel(quotation.quotationDate)}
                      </small>
                    </td>
                    <td>
                      {quotation.currencyCode} {line.unitPrice}
                      <small className="p-quote-secondary">per {line.unitSnapshot}</small>
                    </td>
                    <td>
                      {line.quotedQuantity} {line.unitSnapshot}
                    </td>
                    <td>
                      {line.availableQuantity === null
                        ? 'Not stated'
                        : `${line.availableQuantity} ${line.unitSnapshot}`}
                    </td>
                    <td>
                      {quotation.validFrom || quotation.validUntil
                        ? `${quotation.validFrom ? dateLabel(quotation.validFrom) : 'Start not stated'} – ${quotation.validUntil ? dateLabel(quotation.validUntil) : 'End not stated'}`
                        : 'Not stated'}
                    </td>
                    <td>
                      <div className="p-quote-row-actions">
                        <button
                          type="button"
                          onClick={() => {
                            historyRequest.current++
                            setHistoryLoading(false)
                            setHistoryError('')
                            setSelectedId(quotation.id)
                            setHistory(null)
                          }}
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          disabled={!!editing}
                          onClick={() => beginEdit(quotation)}
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {compared.length > 0 && (
        <Panel
          title="Selected comparison"
          subtitle="Values remain in their quoted currency. Different units or currencies are not converted or ranked."
        >
          {selectedComparisons.length ? (
            <div className="p-table-wrap">
              <table className="p-table">
                <caption className="p01-sr-only">Selected supplier quotation values</caption>
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Supplier</th>
                    <th scope="col">Price / unit</th>
                    <th scope="col">Available</th>
                    <th scope="col">Valid until</th>
                    <th scope="col">Currency / unit</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedComparisons.map(({ quotation, line }) => (
                    <tr key={`${quotation.id}-${line.lineNumber}`}>
                      <th scope="row">{line.productNameSnapshot}</th>
                      <td>{quotation.supplierNameSnapshot}</td>
                      <td>{line.unitPrice}</td>
                      <td>{line.availableQuantity ?? 'Not stated'}</td>
                      <td>
                        {quotation.validUntil ? dateLabel(quotation.validUntil) : 'Not stated'}
                      </td>
                      <td>
                        {quotation.currencyCode} / {line.unitSnapshot}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p01-empty">No selected quotation lines match this product filter.</p>
          )}
          <p className="p-caution">
            The comparison does not recommend a winner or include taxes, discounts, shipping, or
            final payable amounts.
          </p>
        </Panel>
      )}

      {selected && (
        <div className="p01-columns p-two-column">
          <Panel
            title={`Quotation details - ${selected.reference}`}
            subtitle="A record of values entered from an external document; not verified through a Supplier API."
          >
            <DefinitionList
              items={[
                [
                  'Supplier snapshot',
                  `${selected.supplierNameSnapshot} (${selected.supplierExternalId})`,
                ],
                ['External quote reference', selected.externalQuotationReference || 'Not provided'],
                ['Quotation date', dateLabel(selected.quotationDate)],
                [
                  'Validity',
                  selected.validFrom || selected.validUntil
                    ? `${selected.validFrom ? dateLabel(selected.validFrom) : 'Start not stated'} – ${selected.validUntil ? dateLabel(selected.validUntil) : 'End not stated'}`
                    : 'Not stated',
                ],
                ['Currency', selected.currencyCode],
                ['Saved record revision', selected.revision],
                ['Notes', selected.notes || 'No notes recorded'],
              ]}
            />
            {selected.lines.map((line) => {
              const product = data.products.find(
                (item) =>
                  item.id === line.productExternalId &&
                  item.sku === line.productCodeSnapshot &&
                  item.unit === line.unitSnapshot,
              )
              if (
                !product ||
                !data.suppliers.some((item) => item.id === selected.supplierExternalId)
              )
                return null
              return (
                <button
                  key={line.lineNumber}
                  type="button"
                  onClick={() =>
                    navigate({
                      screen: 'P04',
                      supplierId: selected.supplierExternalId,
                      productId: product.id,
                    })
                  }
                >
                  Prepare draft for {product.sku}
                </button>
              )
            })}
            <div className="p-inline-actions">
              <button type="button" onClick={() => void openHistory(selected)}>
                View record history
              </button>
              <button type="button" disabled={!!editing} onClick={() => beginEdit(selected)}>
                Edit quotation record
              </button>
            </div>
            <Information title="Purchase-order links">
              <p>
                Your saved drafts for this supplier that include a quoted product are listed here. A
                draft can be prepared when the quoted supplier and product match registered records.
              </p>
              {data.orders
                .filter(
                  (order) =>
                    order.supplierId === selected.supplierExternalId &&
                    order.lines.some((orderLine) =>
                      selected.lines.some(
                        (quoteLine) => quoteLine.productExternalId === orderLine.productId,
                      ),
                    ),
                )
                .map((order) => (
                  <p key={order.id}>
                    <button
                      type="button"
                      className="p-order-link"
                      onClick={() => navigate({ screen: 'P05', orderId: order.id })}
                    >
                      {order.reference} · {order.supplierId}
                    </button>
                  </p>
                ))}
            </Information>
          </Panel>
          <Panel
            title="Quotation record history"
            subtitle="Each entry is an immutable snapshot of the Purchasing record after a successful save. It does not assert a Supplier-issued revision."
          >
            {historyLoading && <p role="status">Loading saved record history…</p>}
            {historyError && (
              <div role="alert">
                <p>{historyError}</p>
                <button type="button" onClick={() => void openHistory(selected)}>
                  Retry
                </button>
              </div>
            )}
            {history === null && !historyError && (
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
                      {item.supplierNameSnapshot} · {item.currencyCode} · {item.lines.length}{' '}
                      product lines · quote dated {dateLabel(item.quotationDate)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCompareHistoryRevision(item.revision)}
                      disabled={item.revision === selected.revision}
                    >
                      Compare with current record
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {comparedRevision && (
              <>
                <h3>
                  Revision {comparedRevision.revision} compared with current revision{' '}
                  {selected.revision}
                </h3>
                <DefinitionList
                  items={[
                    [
                      'Supplier snapshot',
                      `${comparedRevision.supplierNameSnapshot} (${comparedRevision.supplierExternalId})`,
                    ],
                    [
                      'Current supplier snapshot',
                      `${selected.supplierNameSnapshot} (${selected.supplierExternalId})`,
                    ],
                    [
                      'Quotation date',
                      `${dateLabel(comparedRevision.quotationDate)} → ${dateLabel(selected.quotationDate)}`,
                    ],
                    ['Currency', `${comparedRevision.currencyCode} → ${selected.currencyCode}`],
                    [
                      'Product line count',
                      `${comparedRevision.lines.length} → ${selected.lines.length}`,
                    ],
                  ]}
                />
                <div className="p-table-wrap">
                  <table className="p-table">
                    <caption className="p01-sr-only">
                      Historical and current quotation line values
                    </caption>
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
                      {[
                        ...new Set(
                          [...comparedRevision.lines, ...selected.lines].map(
                            (line) => `${line.productExternalId}\u001f${line.unitSnapshot}`,
                          ),
                        ),
                      ].map((key) => {
                        const [productId, unit] = key.split('\u001f')
                        const oldLine = comparedRevision.lines.find(
                          (line) =>
                            line.productExternalId === productId && line.unitSnapshot === unit,
                        )
                        const currentLine = selected.lines.find(
                          (line) =>
                            line.productExternalId === productId && line.unitSnapshot === unit,
                        )
                        return (
                          <tr key={key}>
                            <th scope="row">
                              {oldLine?.productNameSnapshot ?? currentLine?.productNameSnapshot} ·{' '}
                              {unit}
                            </th>
                            <td>{oldLine?.quotedQuantity ?? 'Not present'}</td>
                            <td>{currentLine?.quotedQuantity ?? 'Not present'}</td>
                            <td>
                              {oldLine
                                ? `${comparedRevision.currencyCode} ${oldLine.unitPrice}`
                                : 'Not present'}
                            </td>
                            <td>
                              {currentLine
                                ? `${selected.currencyCode} ${currentLine.unitPrice}`
                                : 'Not present'}
                            </td>
                            <td>{oldLine?.availableQuantity ?? 'Not stated'}</td>
                            <td>{currentLine?.availableQuantity ?? 'Not stated'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="p-caution">
                  Recorded values are shown as entered. Currency and unit differences are not
                  converted or ranked.
                </p>
              </>
            )}
          </Panel>
        </div>
      )}

      {editing && (
        <Panel
          title={editing.id ? 'Edit quotation record' : 'Record an external quotation'}
          subtitle="Choose catalog matches or enter external references. Check names, units and quantities against the original quotation."
        >
          <form className="p-quotation-form" onSubmit={(event) => void save(event)}>
            <fieldset className="p-preference-fields" disabled={saving}>
              {formMessage && <p role="alert">{formMessage}</p>}
              <SelectField
                label="Registered supplier"
                all="Enter manually"
                value={
                  data.suppliers.some((item) => item.id === editing.supplierExternalId)
                    ? editing.supplierExternalId
                    : ''
                }
                options={data.suppliers.map((item) => ({ value: item.id, label: item.name }))}
                onChange={(id) => {
                  const supplier = data.suppliers.find((item) => item.id === id)
                  setEditing({
                    ...editing,
                    supplierExternalId: id,
                    supplierNameSnapshot: supplier?.name ?? '',
                  })
                }}
              />
              <div className="p-quotation-fields">
                <TextField
                  label="External Supplier ID"
                  value={editing.supplierExternalId}
                  required
                  maxLength={128}
                  error={formErrors.supplierExternalId}
                  onChange={(value) => setEditing({ ...editing, supplierExternalId: value })}
                />
                <TextField
                  label="Supplier name on quotation"
                  value={editing.supplierNameSnapshot}
                  required
                  maxLength={160}
                  error={formErrors.supplierNameSnapshot}
                  onChange={(value) => setEditing({ ...editing, supplierNameSnapshot: value })}
                />
                <TextField
                  label="Supplier quotation reference"
                  value={editing.externalQuotationReference ?? ''}
                  maxLength={128}
                  error={formErrors.externalQuotationReference}
                  onChange={(value) =>
                    setEditing({ ...editing, externalQuotationReference: value })
                  }
                />
                <TextField
                  label="Quotation date"
                  type="date"
                  value={editing.quotationDate}
                  required
                  error={formErrors.quotationDate}
                  onChange={(value) => setEditing({ ...editing, quotationDate: value })}
                />
                <TextField
                  label="Valid from"
                  type="date"
                  value={editing.validFrom ?? ''}
                  error={formErrors.validFrom}
                  onChange={(value) => setEditing({ ...editing, validFrom: value })}
                />
                <TextField
                  label="Valid until"
                  type="date"
                  value={editing.validUntil ?? ''}
                  error={formErrors.validUntil}
                  onChange={(value) => setEditing({ ...editing, validUntil: value })}
                />
                <TextField
                  label="Currency code"
                  value={editing.currencyCode}
                  required
                  minLength={3}
                  maxLength={3}
                  pattern="[A-Za-z]{3}"
                  error={formErrors.currencyCode}
                  onChange={(value) =>
                    setEditing({ ...editing, currencyCode: value.toUpperCase() })
                  }
                />
              </div>
              <label className="p-form-label">
                Quotation notes
                <textarea
                  value={editing.notes ?? ''}
                  maxLength={MAX_NOTES_LENGTH}
                  onChange={(event) => setEditing({ ...editing, notes: event.target.value })}
                />
              </label>
              <h3>Quoted product lines</h3>
              {formErrors.lines && <p role="alert">{formErrors.lines.join(' ')}</p>}
              {editing.lines.map((line, index) => (
                <fieldset className="p-quotation-line" key={index}>
                  <legend>Product line {index + 1}</legend>
                  <SelectField
                    label={`Catalog product ${index + 1}`}
                    all="Enter manually"
                    value={
                      data.products.some((item) => item.id === line.productExternalId)
                        ? line.productExternalId
                        : ''
                    }
                    options={data.products.map((item) => ({
                      value: item.id,
                      label: item.name + ' · ' + item.sku,
                    }))}
                    onChange={(id) => {
                      const product = data.products.find((item) => item.id === id)
                      setEditing({
                        ...editing,
                        lines: editing.lines.map((current, i) =>
                          i !== index
                            ? current
                            : {
                                ...current,
                                productExternalId: id,
                                productCodeSnapshot: product?.sku ?? '',
                                productNameSnapshot: product?.name ?? '',
                                unitSnapshot: product?.unit ?? '',
                              },
                        ),
                      })
                    }}
                  />
                  <div className="p-quotation-fields">
                    <TextField
                      id={`quotation-line-${index}-product-id`}
                      label="External product ID"
                      value={line.productExternalId}
                      required
                      error={formErrors[`lines[${index}].productExternalId`]}
                      onChange={(value) => setLine(index, 'productExternalId', value)}
                    />
                    <TextField
                      id={`quotation-line-${index}-product-code`}
                      label="Product code on quote"
                      value={line.productCodeSnapshot}
                      required
                      error={formErrors[`lines[${index}].productCodeSnapshot`]}
                      onChange={(value) => setLine(index, 'productCodeSnapshot', value)}
                    />
                    <TextField
                      id={`quotation-line-${index}-product-name`}
                      label="Product name on quote"
                      value={line.productNameSnapshot}
                      required
                      error={formErrors[`lines[${index}].productNameSnapshot`]}
                      onChange={(value) => setLine(index, 'productNameSnapshot', value)}
                    />
                    <TextField
                      id={`quotation-line-${index}-unit`}
                      label="Quoted unit"
                      value={line.unitSnapshot}
                      required
                      error={formErrors[`lines[${index}].unitSnapshot`]}
                      onChange={(value) => setLine(index, 'unitSnapshot', value)}
                    />
                    <TextField
                      id={`quotation-line-${index}-quantity`}
                      label="Quoted quantity"
                      type="number"
                      min="0.001"
                      step="0.001"
                      value={line.quotedQuantity}
                      required
                      error={formErrors[`lines[${index}].quotedQuantity`]}
                      onChange={(value) => setLine(index, 'quotedQuantity', value)}
                    />
                    <TextField
                      id={`quotation-line-${index}-price`}
                      label="Unit price"
                      type="number"
                      min="0"
                      step="0.0001"
                      value={line.unitPrice}
                      required
                      error={formErrors[`lines[${index}].unitPrice`]}
                      onChange={(value) => setLine(index, 'unitPrice', value)}
                    />
                    <TextField
                      id={`quotation-line-${index}-available`}
                      label="Available quantity (blank if not stated)"
                      type="number"
                      min="0"
                      step="0.001"
                      value={line.availableQuantity ?? ''}
                      error={formErrors[`lines[${index}].availableQuantity`]}
                      onChange={(value) => setLine(index, 'availableQuantity', value)}
                    />
                  </div>
                  {editing.lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          lines: editing.lines.filter((_, lineIndex) => lineIndex !== index),
                        })
                      }
                    >
                      Remove line
                    </button>
                  )}
                </fieldset>
              ))}
              <div className="p-inline-actions">
                <button
                  type="button"
                  disabled={editing.lines.length >= MAX_ORDER_LINES}
                  onClick={() => setEditing({ ...editing, lines: [...editing.lines, newLine()] })}
                >
                  Add product line
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDirty(false)
                    setEditing(null)
                    setFormErrors({})
                    setFormMessage('')
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="p01-primary" disabled={saving}>
                  {saving ? 'Saving…' : editing.id ? 'Save changes' : 'Save quotation'}
                </button>
              </div>
            </fieldset>
          </form>
        </Panel>
      )}

      <ActionBar
        title="Supplier quotation records"
        note="Each quote remains in its recorded currency. Selection does not approve or order from a Supplier."
      >
        <button type="button" onClick={() => navigate({ screen: 'P07' })}>
          View proposals
        </button>
      </ActionBar>
    </>
  )
}

function SupplierOfferComparison({
  data,
  service,
}: {
  data: PageProps['data']
  service: PageProps['service']
}) {
  const [offers, setOffers] = useState<SupplierPublishedOffer[]>([])
  const [total, setTotal] = useState(0)
  const [state, setState] = useState<LoadState>('loading')
  const [message, setMessage] = useState('')
  const [productSkuId, setProductSkuId] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [search, setSearch] = useState('')
  const [availableOnly, setAvailableOnly] = useState(false)
  const [page, setPage] = useState(1)
  const requestSequence = useRef(0)
  // Raising the number makes load() ignore the answer of any request that is still running.
  const ignorePendingRequest = useCallback(() => {
    requestSequence.current++
  }, [])
  const [historyFor, setHistoryFor] = useState<SupplierPublishedOffer>()
  const [history, setHistory] = useState<SupplierPublishedOfferRevision[] | null>(null)
  const [historyMessage, setHistoryMessage] = useState('')
  const load = useCallback(async () => {
    const token = ++requestSequence.current
    setState('loading')
    setMessage('')
    try {
      if (!service.getSupplierOffers) throw new Error('Supplier offer feed is unavailable.')
      const result = await service.getSupplierOffers({
        productSkuId: productSkuId || undefined,
        supplierId: supplierId || undefined,
        search: search.trim() || undefined,
        availableOnly,
        page,
        pageSize: 25,
      })
      if (requestSequence.current !== token) return
      const pageCount = Math.max(1, Math.ceil(result.total / 25))
      if (page > pageCount) {
        setPage(pageCount)
        return
      }
      setOffers(result.items)
      setTotal(result.total)
      setState('ready')
    } catch (error) {
      if (requestSequence.current !== token) return
      setMessage(error instanceof Error ? error.message : 'Supplier offers could not be loaded.')
      setState('error')
    }
  }, [service, productSkuId, supplierId, search, availableOnly, page])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 250 : 0)
    return () => {
      window.clearTimeout(timer)
      ignorePendingRequest()
    }
  }, [load, search, ignorePendingRequest])
  const changeFilter = (change: () => void) => {
    setPage(1)
    change()
  }
  const suppliers = useMemo(
    () =>
      [...new Map(offers.map((o) => [o.supplierId, o.supplierName])).entries()].sort((a, b) =>
        a[1].localeCompare(b[1]),
      ),
    [offers],
  )
  const products = useMemo(() => {
    const all = new Map(data.products.map((p) => [p.id, p]))
    for (const offer of offers)
      if (!all.has(offer.productSkuId))
        all.set(offer.productSkuId, {
          id: offer.productSkuId,
          sku: offer.sku,
          name: offer.productName,
          unit: offer.unitName,
          category: '',
        })
    return [...all.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [data.products, offers])
  const openHistory = async (offer: SupplierPublishedOffer) => {
    setHistoryFor(offer)
    setHistory(null)
    setHistoryMessage('')
    try {
      if (!service.getSupplierOfferHistory)
        throw new Error('Supplier offer history is unavailable.')
      setHistory(await service.getSupplierOfferHistory(offer.id))
    } catch (error) {
      setHistoryMessage(
        error instanceof Error ? error.message : 'Offer history could not be loaded.',
      )
    }
  }
  const sorted = [...offers].sort(
    (a, b) =>
      a.productName.localeCompare(b.productName) ||
      a.unitPrice - b.unitPrice ||
      a.supplierName.localeCompare(b.supplierName),
  )
  return (
    <Panel
      title="Supplier-published offers"
      subtitle="Authenticated Supplier offers for active product SKUs. External quotations below remain separately sourced buyer records."
    >
      <div className="p-quotation-fields">
        <label className="p-form-label">
          Product / SKU
          <select
            value={productSkuId}
            onChange={(e) => changeFilter(() => setProductSkuId(e.target.value))}
          >
            <option value="">All offered products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} · {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="p-form-label">
          Supplier
          <select
            value={supplierId}
            onChange={(e) => changeFilter(() => setSupplierId(e.target.value))}
          >
            <option value="">All suppliers</option>
            {suppliers.map(([id, name]) => (
              <option value={id} key={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <SearchField
          label="Search supplier offers"
          placeholder="Supplier, SKU, or product"
          value={search}
          onChange={(value) => changeFilter(() => setSearch(value))}
        />
        <label className="p-form-label p-offer-available-filter">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => changeFilter(() => setAvailableOnly(e.target.checked))}
          />{' '}
          Available quantity is stated and greater than zero
        </label>
      </div>
      {state === 'loading' && <p role="status">Loading Supplier-authored offers…</p>}
      {state === 'error' && (
        <div role="alert">
          <p>{message}. No external quote or demo values were substituted.</p>
          <button type="button" onClick={() => void load()}>
            Retry Supplier offers
          </button>
        </div>
      )}
      {state === 'ready' && !sorted.length && (
        <p className="p01-empty" role="status">
          No active, unexpired Supplier offers match these filters.
        </p>
      )}
      {state === 'ready' && sorted.length > 0 && (
        <>
          <p className="p-supplier-offers-page-info" role="status">
            Showing {(page - 1) * 25 + 1}–{Math.min(page * 25, total)} of {total} offers
          </p>
          <div className="p-table-wrap p-supplier-offers-table-wrap">
            <table className="p-table p-supplier-offers-table">
              <caption className="p01-sr-only">
                Supplier-authored active product offers, ordered by product and price
              </caption>
              <thead>
                <tr>
                  <th scope="col">Product / SKU</th>
                  <th scope="col">Supplier</th>
                  <th scope="col">Price / unit</th>
                  <th scope="col">Reported availability</th>
                  <th scope="col">Valid until</th>
                  <th scope="col">Source</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((o) => (
                  <tr key={o.id}>
                    <th scope="row">
                      {o.productName}
                      <small>{o.sku}</small>
                    </th>
                    <td>{o.supplierName}</td>
                    <td>
                      {o.currencyCode} {o.unitPrice.toFixed(2)}
                      <small>per {o.unitName}</small>
                    </td>
                    <td>
                      {o.availableQuantity == null
                        ? 'Not stated'
                        : `${o.availableQuantity} ${o.unitCode}`}
                    </td>
                    <td>{o.validUntilUtc ? formatLocalDateTime(o.validUntilUtc) : 'No expiry'}</td>
                    <td>
                      <span className="p-source-label">Supplier-published · rev {o.revision}</span>
                    </td>
                    <td>
                      <button type="button" onClick={() => void openHistory(o)}>
                        Offer history
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="p-supplier-offers-pagination" aria-label="Supplier offer pages">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} of {Math.max(1, Math.ceil(total / 25))}
            </span>
            <button
              type="button"
              disabled={page >= Math.ceil(total / 25)}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </nav>
        </>
      )}
      <p className="p-caution">
        Only identical Admin SKU, LKR currency, and canonical unit values are compared. Supplier
        availability is not warehouse stock. No supplier is selected automatically.
      </p>
      {historyFor && (
        <Panel
          title={`Supplier offer history — ${historyFor.sku}`}
          subtitle={`${historyFor.supplierName} · ${historyFor.productName}`}
        >
          {historyMessage && (
            <div role="alert">
              <p>{historyMessage}</p>
              <button type="button" onClick={() => void openHistory(historyFor)}>
                Retry history
              </button>
            </div>
          )}
          {history === null && !historyMessage && <p role="status">Loading offer history…</p>}
          {history?.length === 0 && <p className="p01-empty">No offer history is available.</p>}
          {history && history.length > 0 && (
            <ol className="p-revision-timeline">
              {history.map((revision) => (
                <li key={revision.revision}>
                  <h3>
                    Revision {revision.revision} · {revision.status}
                  </h3>
                  <p>
                    {revision.currencyCode} {revision.unitPrice.toFixed(2)} per {revision.unitName}{' '}
                    · Availability {revision.availableQuantity ?? 'not stated'} · Expiry{' '}
                    {revision.validUntilUtc ? formatLocalDateTime(revision.validUntilUtc) : 'none'}
                  </p>
                  <small>
                    {revision.actorName} · {formatLocalDateTime(revision.changedAtUtc)}
                  </small>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}
    </Panel>
  )
}

function TextField({
  id: suppliedId,
  label,
  value,
  onChange,
  type = 'text',
  error,
  ...inputProps
}: {
  id?: string
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  error?: string[]
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) {
  const id = suppliedId ?? `quotation-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  const errorId = error?.length ? `${id}-error` : undefined
  return (
    <label className="p-form-label" htmlFor={id}>
      {label}
      <input
        {...inputProps}
        id={id}
        type={type}
        value={value}
        aria-invalid={Boolean(errorId)}
        aria-describedby={errorId}
        onChange={(event) => onChange(event.target.value)}
      />
      {errorId && (
        <span className="p-field-error" id={errorId}>
          {error!.join(' ')}
        </span>
      )}
    </label>
  )
}
