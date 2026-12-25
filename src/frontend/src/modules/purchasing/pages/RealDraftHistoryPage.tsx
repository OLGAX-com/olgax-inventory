import { useCallback, useEffect, useState } from 'react'
import type { DialogContent } from '../components/FeedbackDialog'
import { ActionBar, Metrics, Panel, SearchField, SelectField } from '../components/WorkspaceUI'
import { DraftList, DraftsPerSupplier } from '../history/DraftHistoryPanels'
import { DraftTimeline } from '../history/DraftTimeline'
import { QuotationHistoryTable } from '../history/QuotationHistoryTable'
import { QuotationTimeline } from '../history/QuotationTimeline'
import { useRevisions } from '../history/useRevisions'
import { useRealQuotations } from '../hooks/useRealQuotations'
import type { PurchasingData, PurchasingRoute, PurchasingWorkspaceService } from '../types/domain'
import { downloadCsv } from '../../../utils/csv'
import {
  draftHistoryCsvRows,
  getDraftHistory,
  quotationHistoryCsvRows,
} from '../utils/draftHistory'
import {
  activityMonths,
  filterQuotationActivity,
  quotationSupplierOptions,
} from '../utils/quotationActivity'

export function RealDraftHistoryPage({
  data,
  search,
  onSearch,
  navigate,
  notify,
  routeOrderId,
  routeQuotationId,
  service,
}: {
  data: PurchasingData
  search: string
  onSearch: (value: string) => void
  navigate: (route: PurchasingRoute) => void
  notify: (content: DialogContent) => void
  routeOrderId?: string
  routeQuotationId?: string
  service: PurchasingWorkspaceService
}) {
  const [month, setMonth] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const loadDraftRevisions = useCallback(
    async (orderId: string) => {
      if (!service.getRevisionHistory) throw new Error('Revision history API is unavailable.')
      return service.getRevisionHistory(orderId)
    },
    [service],
  )
  const loadQuotationRevisions = useCallback(
    async (quotationId: string) => {
      if (!service.getQuotationHistory) throw new Error('Quotation history API is unavailable.')
      return service.getQuotationHistory(quotationId)
    },
    [service],
  )
  const draftHistory = useRevisions(loadDraftRevisions, routeOrderId)
  const quotationHistory = useRevisions(loadQuotationRevisions, routeQuotationId)
  const { load: loadDraft } = draftHistory
  const { load: loadQuotation } = quotationHistory
  const { state: quotationState, retry: retryQuotations } = useRealQuotations(service)
  const savedQuotations = quotationState.status === 'ready' ? quotationState.quotations : []
  const filters = { month, supplierId, search }
  const records = getDraftHistory(data, filters)
  const quotations = filterQuotationActivity(savedQuotations, filters)
  const suppliers = quotationSupplierOptions(savedQuotations, data)
  const months = activityMonths(data, savedQuotations)

  useEffect(() => {
    if (routeOrderId) queueMicrotask(() => void loadDraft(routeOrderId))
  }, [routeOrderId, loadDraft])

  const linkedQuotationExists =
    !!routeQuotationId && savedQuotations.some((item) => item.id === routeQuotationId)
  useEffect(() => {
    if (routeQuotationId && linkedQuotationExists)
      queueMicrotask(() => void loadQuotation(routeQuotationId))
  }, [routeQuotationId, linkedQuotationExists, loadQuotation])

  const selectedOrderId = draftHistory.recordId
  const selected = records.find((order) => order.id === selectedOrderId) ?? records[0]
  const supplierCounts = new Map<string, number>()
  for (const order of records)
    supplierCounts.set(order.supplierId, (supplierCounts.get(order.supplierId) ?? 0) + 1)

  // An issued order is no longer in the draft list, but a link can still open its draft revisions.
  const issuedHistory =
    routeOrderId === selectedOrderId && !data.orders.some((order) => order.id === selectedOrderId)
  const showingTimeline = !!selectedOrderId && (selected?.id === selectedOrderId || issuedHistory)
  const visibleRevisions = showingTimeline ? draftHistory.revisions : []
  useEffect(() => {
    if (routeOrderId && showingTimeline && draftHistory.state === 'ready')
      document.getElementById('p-revisions')?.scrollIntoView({ block: 'start' })
  }, [draftHistory.state, routeOrderId, showingTimeline])
  const selectedQuotation = quotations.find((item) => item.id === quotationHistory.recordId)
  const visibleQuotationRevisions = selectedQuotation ? quotationHistory.revisions : []

  const exportCsv = () => {
    try {
      downloadCsv('aurevix-real-purchasing-history.csv', [
        ...draftHistoryCsvRows(records, data, visibleRevisions),
        ...quotationHistoryCsvRows(selectedQuotation?.reference ?? '', visibleQuotationRevisions),
      ])
      notify({
        kind: 'success',
        title: 'Purchasing history exported',
        message: `${records.length} Drafts, ${visibleRevisions.length} Draft revisions, and ${visibleQuotationRevisions.length} loaded quotation revisions were included. No financial metrics were calculated.`,
      })
    } catch {
      notify({
        kind: 'error',
        title: 'Draft history export failed',
        message: 'The browser could not prepare the CSV download.',
      })
    }
  }

  return (
    <>
      <Metrics
        items={[
          { label: 'Saved drafts', value: records.length, note: 'Matching purchase orders' },
          {
            label: 'Suppliers in records',
            value: supplierCounts.size,
            note: 'Distinct suppliers in these drafts',
          },
          { label: 'On-time delivery rate', value: '—', note: 'Requires confirmed delivery dates' },
        ]}
      />
      <div className="p-filter-bar">
        <SearchField
          label="Search saved Draft history"
          value={search}
          onChange={onSearch}
          placeholder="Search PO / supplier..."
        />
        <SelectField
          label="Supplier"
          value={supplierId}
          onChange={setSupplierId}
          options={suppliers.map(([value, label]) => ({ value, label }))}
        />
        <SelectField
          label="Created month"
          value={month}
          onChange={setMonth}
          options={months.map((value) => ({ value, label: value }))}
        />
      </div>
      <div className="p01-columns p-two-column">
        <DraftList
          data={data}
          records={records}
          selected={selected}
          filterKey={[search, supplierId, month].join('|')}
          onSelect={(orderId) => void loadDraft(orderId)}
          navigate={navigate}
        />
        <DraftsPerSupplier
          data={data}
          counts={supplierCounts}
          canExport={records.length > 0 || visibleQuotationRevisions.length > 0}
          onExport={exportCsv}
        />
      </div>
      <Panel title="Quotation history" subtitle="Review supplier quotations, prices and revisions.">
        {quotationState.status === 'loading' && <p role="status">Loading saved quotations…</p>}
        {quotationState.status === 'error' && (
          <div role="alert">
            <p>{quotationState.message} No demo quotation history was substituted.</p>
            <button type="button" onClick={retryQuotations}>
              Retry quotation request
            </button>
          </div>
        )}
        {quotationState.status === 'ready' && quotations.length === 0 && (
          <p className="p01-empty" role="status">
            No saved quotations match these filters.
          </p>
        )}
        {quotationState.status === 'ready' && quotations.length > 0 && (
          <QuotationHistoryTable
            quotations={quotations}
            selectedId={quotationHistory.recordId}
            onSelect={(quotationId) => void loadQuotation(quotationId)}
            navigate={navigate}
          />
        )}
      </Panel>
      {selectedQuotation && <QuotationTimeline history={quotationHistory} />}
      {showingTimeline && (
        <div id="p-revisions">
          <DraftTimeline
            title={
              issuedHistory && draftHistory.revisions.length
                ? `Draft revisions · ${draftHistory.revisions[0].reference}`
                : 'Revision timeline'
            }
            history={draftHistory}
          />
        </div>
      )}
      <ActionBar
        title="Purchase history and performance"
        note="Exports include filtered drafts and their loaded revisions, plus loaded quotation revisions."
      >
        <button type="button" onClick={() => navigate({ screen: 'P03' })}>
          View purchasing reports
        </button>
        <button type="button" onClick={() => navigate({ screen: 'P04' })}>
          Create Draft
        </button>
        <button
          className="p01-primary"
          disabled={!selected}
          onClick={() => navigate({ screen: 'P05', orderId: selected?.id })}
        >
          Open selected order
        </button>
      </ActionBar>
    </>
  )
}
