import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActionBar, Metrics, Panel, SearchField, SelectField } from '../components/WorkspaceUI'
import { useQuotationHistory } from '../hooks/useQuotationHistory'
import { QuotationDetails } from '../quotations/QuotationDetails'
import { QuotationForm } from '../quotations/QuotationForm'
import { QuotationHistory } from '../quotations/QuotationHistory'
import { QuotationTable, SelectedQuotationTable } from '../quotations/QuotationTables'
import { SupplierOffers } from '../quotations/SupplierOffers'
import type { PurchasingQuotation, PurchasingQuotationDraft } from '../types/domain'
import { newQuotationForm, toQuotationForm } from '../utils/quotationForm'
import { SEARCH_DELAY_MS } from '../utils/workspace'
import type { PageProps } from './pageTypes'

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
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [supplierId, setSupplierId] = useState(route.supplierId ?? '')
  const [productId, setProductId] = useState('')
  const [currency, setCurrency] = useState('')
  const [compared, setCompared] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState(route.quotationId ?? '')
  const history = useQuotationHistory(service)
  const [editing, setEditing] = useState<PurchasingQuotationDraft | null>(null)
  const requestId = useRef(0)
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
      // A slow answer for older filters must not replace the newest result.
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
      search ? SEARCH_DELAY_MS : 0,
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
  const rows = quotations.flatMap((quotation) =>
    quotation.lines
      .filter((line) => !productId || line.productExternalId === productId)
      .map((line) => ({ quotation, line })),
  )
  const selected = quotations.find((item) => item.id === selectedId)
  const comparedRows = rows.filter((item) => compared.includes(item.quotation.id))

  const focusForm = () => document.querySelector<HTMLElement>('.p-quotation-form input')?.focus()
  const beginEdit = (quotation?: PurchasingQuotation) => {
    // Only one form can be open. Opening a second one would lose the typed values.
    if (editing) {
      focusForm()
      return
    }
    onDirty(true)
    requestAnimationFrame(focusForm)
    setEditing(quotation ? toQuotationForm(quotation) : newQuotationForm())
  }
  const closeForm = () => {
    onDirty(false)
    setEditing(null)
  }
  const showSavedQuotation = async (saved: PurchasingQuotation) => {
    history.close()
    setSelectedId(saved.id)
    if (search || productId || supplierId || currency) {
      // The filters could hide the saved record. Clearing them also loads the list again.
      setSearch('')
      setProductId('')
      setSupplierId('')
      setCurrency('')
    } else await load()
  }
  const save = async (draft: PurchasingQuotationDraft) => {
    if (!service.saveQuotation) return
    const saved = await service.saveQuotation(draft)
    closeForm()
    await showSavedQuotation(saved)
    notify({
      kind: 'success',
      title: draft.id ? 'Quotation record updated' : 'Quotation recorded',
      message: `${saved.reference} was saved. This records the supplied quote values; it does not confirm the Supplier issued them.`,
    })
  }
  const openDetails = (quotation: PurchasingQuotation) => {
    history.close()
    setSelectedId(quotation.id)
  }
  const changeCompared = (quotationId: string, isCompared: boolean) =>
    setCompared((current) =>
      isCompared
        ? [...new Set([...current, quotationId])]
        : current.filter((id) => id !== quotationId),
    )

  return (
    <>
      <SupplierOffers data={data} service={service} />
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
          <QuotationTable
            rows={rows}
            compared={compared}
            editDisabled={!!editing}
            onCompare={changeCompared}
            onOpen={openDetails}
            onEdit={beginEdit}
          />
        )}
      </Panel>

      {compared.length > 0 && (
        <Panel
          title="Selected comparison"
          subtitle="Values remain in their quoted currency. Different units or currencies are not converted or ranked."
        >
          {comparedRows.length ? (
            <SelectedQuotationTable rows={comparedRows} />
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
          <QuotationDetails
            quotation={selected}
            data={data}
            navigate={navigate}
            editDisabled={!!editing}
            onEdit={() => beginEdit(selected)}
            onOpenHistory={() => void history.open(selected.id)}
          />
          <QuotationHistory
            key={history.attempt}
            quotation={selected}
            history={history.history}
            error={history.error}
            loading={history.loading}
            onRetry={() => void history.open(selected.id)}
          />
        </div>
      )}

      {editing && (
        <Panel
          title={editing.id ? 'Edit quotation record' : 'Record an external quotation'}
          subtitle="Choose catalog matches or enter external references. Check names, units and quantities against the original quotation."
        >
          <QuotationForm
            initial={editing}
            suppliers={data.suppliers}
            products={data.products}
            onSave={save}
            onCancel={closeForm}
          />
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
