import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  PurchaseOrderRevision,
  PurchasingData,
  PurchasingQuotation,
  PurchasingQuotationHistory,
  PurchasingRoute,
  PurchasingWorkspaceService,
} from '../types/domain'
import type { DialogContent } from '../components/FeedbackDialog'
import {
  ActionBar,
  Information,
  Metrics,
  Panel,
  RecordButton,
  RecordList,
  SearchField,
  SelectField,
} from '../components/WorkspaceUI'
import { dateLabel, downloadCsv, supplierName } from '../utils/workspace'
import { draftHistoryCsvRows, getDraftHistory } from '../utils/draftHistory'
import { filterQuotationActivity, quotationSupplierOptions } from '../utils/quotationActivity'
import { useRealQuotations } from '../hooks/useRealQuotations'
import { PurchasingApiError } from '../services/realPurchasingService'

type HistoryState = 'idle' | 'loading' | 'ready' | 'error'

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
  const [selectedOrderId, setSelectedOrderId] = useState(routeOrderId ?? '')
  const [revisions, setRevisions] = useState<PurchaseOrderRevision[]>([])
  const [historyState, setHistoryState] = useState<HistoryState>('idle')
  const [olderRevision, setOlderRevision] = useState('')
  const [newerRevision, setNewerRevision] = useState('')
  const historyRequest = useRef(0)
  const { state: quotationState, retry: retryQuotations } = useRealQuotations(service)
  const [selectedQuotationId, setSelectedQuotationId] = useState(routeQuotationId ?? '')
  const [quotationHistory, setQuotationHistory] = useState<PurchasingQuotationHistory[]>([])
  const [quotationHistoryState, setQuotationHistoryState] = useState<HistoryState>('idle')
  const [quotationHistoryError, setQuotationHistoryError] = useState('')
  const [olderQuotationRevision, setOlderQuotationRevision] = useState('')
  const [newerQuotationRevision, setNewerQuotationRevision] = useState('')
  const quotationHistoryRequest = useRef(0)
  const records = getDraftHistory(data, { month, supplierId, search })
  const quotations =
    quotationState.status === 'ready'
      ? filterQuotationActivity(quotationState.quotations, { month, supplierId, search })
      : []
  const suppliers = quotationSupplierOptions(
    quotationState.status === 'ready' ? quotationState.quotations : [],
    data,
  )
  const months = [
    ...new Set([
      ...data.orders
        .filter((order) => order.status === 'Draft')
        .map((order) => order.createdOn.slice(0, 7)),
      ...(quotationState.status === 'ready'
        ? quotationState.quotations.map((quotation) => quotation.createdAtUtc.slice(0, 7))
        : []),
    ]),
  ]
    .sort()
    .reverse()

  const loadHistory = useCallback(
    async (orderId: string) => {
      const requestId = ++historyRequest.current
      setSelectedOrderId(orderId)
      setRevisions([])
      setHistoryState('loading')
      try {
        if (!service.getRevisionHistory) throw new Error('Revision history API is unavailable.')
        const result = await service.getRevisionHistory(orderId)
        if (requestId !== historyRequest.current) return
        setRevisions(result)
        setOlderRevision(result.length > 1 ? String(result[result.length - 2].revision) : '')
        setNewerRevision(result.length ? String(result[result.length - 1].revision) : '')
        setHistoryState('ready')
      } catch {
        if (requestId !== historyRequest.current) return
        setHistoryState('error')
      }
    },
    [service],
  )

  useEffect(() => {
    if (routeOrderId)
      queueMicrotask(() => {
        void loadHistory(routeOrderId)
      })
  }, [routeOrderId, loadHistory])

  const loadQuotationHistory = useCallback(
    async (quotation: PurchasingQuotation) => {
      const requestId = ++quotationHistoryRequest.current
      setSelectedQuotationId(quotation.id)
      setQuotationHistory([])
      setQuotationHistoryError('')
      setQuotationHistoryState('loading')
      try {
        if (!service.getQuotationHistory) throw new Error('Quotation history API is unavailable.')
        const result = await service.getQuotationHistory(quotation.id)
        if (requestId !== quotationHistoryRequest.current) return
        setQuotationHistory(result)
        setOlderQuotationRevision(
          result.length > 1 ? String(result[result.length - 2].revision) : '',
        )
        setNewerQuotationRevision(result.length ? String(result[result.length - 1].revision) : '')
        setQuotationHistoryState('ready')
      } catch (error: unknown) {
        if (requestId === quotationHistoryRequest.current) {
          setQuotationHistoryError(
            error instanceof PurchasingApiError && error.status === 401
              ? 'Your session may have expired. Sign in again to view quotation history.'
              : error instanceof PurchasingApiError && error.status === 403
                ? 'Your account is not authorized to view this quotation history.'
                : 'Quotation revision history could not be loaded. No demo history was substituted.',
          )
          setQuotationHistoryState('error')
        }
      }
    },
    [service],
  )

  useEffect(() => {
    if (routeQuotationId && quotationState.status === 'ready') {
      const quotation = quotationState.quotations.find((item) => item.id === routeQuotationId)
      if (quotation)
        queueMicrotask(() => {
          void loadQuotationHistory(quotation)
        })
    }
  }, [routeQuotationId, quotationState, loadQuotationHistory])

  const selected = records.find((order) => order.id === selectedOrderId) ?? records[0]
  const supplierCounts = new Map<string, number>()
  for (const order of records) {
    supplierCounts.set(order.supplierId, (supplierCounts.get(order.supplierId) ?? 0) + 1)
  }
  const issuedHistory =
    routeOrderId === selectedOrderId && !data.orders.some((order) => order.id === selectedOrderId)
  const showingTimeline = !!selectedOrderId && (selected?.id === selectedOrderId || issuedHistory)
  const visibleRevisions = showingTimeline ? revisions : []
  useEffect(() => {
    if (routeOrderId && showingTimeline && historyState === 'ready')
      document.getElementById('p-revisions')?.scrollIntoView({ block: 'start' })
  }, [historyState, routeOrderId, showingTimeline])
  const selectedQuotation = quotations.find((item) => item.id === selectedQuotationId)
  const visibleQuotationHistory = selectedQuotation ? quotationHistory : []
  const exportCsv = () => {
    try {
      downloadCsv('aurevix-real-purchasing-history.csv', [
        ...draftHistoryCsvRows(records, data, visibleRevisions),
        ['Quotation history snapshots'],
        [
          'Quotation reference',
          'Revision',
          'Supplier snapshot',
          'External reference',
          'Actor',
          'Changed at UTC',
          'Date',
          'Valid from',
          'Valid until',
          'Currency',
          'Notes',
          'Line number',
          'Product',
          'Product code',
          'Unit',
          'Quoted quantity',
          'Quoted unit price',
          'Available quantity',
        ],
        ...visibleQuotationHistory.flatMap((snapshot) =>
          snapshot.lines.map((line, index) => [
            selectedQuotation?.reference ?? '',
            snapshot.revision,
            snapshot.supplierNameSnapshot,
            snapshot.externalQuotationReference,
            snapshot.changedByUsername,
            snapshot.changedAtUtc,
            snapshot.quotationDate,
            snapshot.validFrom,
            snapshot.validUntil,
            snapshot.currencyCode,
            snapshot.notes,
            index + 1,
            line.productNameSnapshot,
            line.productCodeSnapshot,
            line.unitSnapshot,
            line.quotedQuantity,
            line.unitPrice,
            line.availableQuantity,
          ]),
        ),
      ])
      notify({
        kind: 'success',
        title: 'Purchasing history exported',
        message: `${records.length} Drafts, ${visibleRevisions.length} Draft revisions, and ${visibleQuotationHistory.length} loaded quotation revisions were included. No financial metrics were calculated.`,
      })
    } catch {
      notify({
        kind: 'error',
        title: 'Draft history export failed',
        message: 'The browser could not prepare the CSV download.',
      })
    }
  }

  const older = revisions.find((item) => String(item.revision) === olderRevision)
  const newer = revisions.find((item) => String(item.revision) === newerRevision)
  const options = revisions.map((item) => ({
    value: String(item.revision),
    label: `Revision ${item.revision}`,
  }))
  const quotationRevisionOptions = quotationHistory.map((item) => ({
    value: String(item.revision),
    label: `Revision ${item.revision}`,
  }))
  const olderQuotation = quotationHistory.find(
    (item) => String(item.revision) === olderQuotationRevision,
  )
  const newerQuotation = quotationHistory.find(
    (item) => String(item.revision) === newerQuotationRevision,
  )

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
        <Panel
          title="Purchase order history"
          subtitle="Select a saved draft to review its revisions."
        >
          <RecordList
            key={[search, supplierId, month].join('|')}
            records={records}
            empty={
              data.orders.length ? 'No saved drafts match these filters.' : 'No saved drafts yet.'
            }
            render={(order) => (
              <RecordButton
                selected={order.id === selected?.id}
                title={order.reference + ' - ' + supplierName(data, order.supplierId)}
                note={[
                  order.warehouse,
                  dateLabel(order.createdOn),
                  'Revision ' + (order.revision ?? 1),
                ].join(' / ')}
                status={order.status}
                onClick={() => void loadHistory(order.id)}
              />
            )}
          />
          {selected && (
            <Information title={'Selected record - ' + selected.reference}>
              <p>
                {selected.lines.length} {selected.lines.length === 1 ? 'line' : 'lines'}. Last saved{' '}
                {dateLabel(selected.updatedAtUtc?.slice(0, 10) ?? selected.createdOn)}.
              </p>
              <button
                type="button"
                onClick={() => navigate({ screen: 'P05', orderId: selected.id })}
              >
                View PO details
              </button>
              <button type="button" onClick={() => void loadHistory(selected.id)}>
                View revisions
              </button>
            </Information>
          )}
        </Panel>
        <Panel title="Supplier performance" subtitle="Drafts grouped by supplier">
          {!supplierCounts.size && <p>No suppliers in the matching drafts.</p>}
          <ul className="p-record-list">
            {Array.from(supplierCounts, ([id, count]) => (
              <li className="p-stat-record" key={id}>
                <strong>{supplierName(data, id)}</strong>
                <p>
                  {count} {count === 1 ? 'draft' : 'drafts'}
                </p>
              </li>
            ))}
          </ul>
          <Information title="Delivery performance">
            <p>
              Measuring reliability requires agreed delivery dates and confirmed receipts for
              completed orders.
            </p>
          </Information>
          <button
            type="button"
            className="p01-primary"
            disabled={!records.length && !visibleQuotationHistory.length}
            onClick={exportCsv}
          >
            Export purchase history CSV
          </button>
        </Panel>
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
          <div className="p-table-wrap">
            <table className="p-table">
              <caption className="p01-sr-only">
                Saved quotation records available for history inspection
              </caption>
              <thead>
                <tr>
                  <th scope="col">Quotation</th>
                  <th scope="col">Supplier snapshot</th>
                  <th scope="col">Saved</th>
                  <th scope="col">Current revision</th>
                  <th scope="col">Lines</th>
                  <th scope="col">History</th>
                  <th scope="col">Comparison</th>
                </tr>
              </thead>
              <tbody>
                {quotations.map((quotation) => (
                  <tr key={quotation.id}>
                    <th scope="row">{quotation.reference}</th>
                    <td>{quotation.supplierNameSnapshot}</td>
                    <td>{utcLabel(quotation.updatedAtUtc)}</td>
                    <td>{quotation.revision}</td>
                    <td>{quotation.lines.length}</td>
                    <td>
                      <button
                        type="button"
                        aria-pressed={selectedQuotationId === quotation.id}
                        onClick={() => void loadQuotationHistory(quotation)}
                      >
                        View revisions
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() =>
                          navigate({
                            screen: 'P06',
                            quotationId: quotation.id,
                            supplierId: quotation.supplierExternalId,
                          })
                        }
                      >
                        Open quotation
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {selectedQuotation && (
        <Panel
          title="Quotation revision timeline"
          subtitle="History snapshots are immutable records returned by the Purchasing quotation history API."
        >
          {quotationHistoryState === 'loading' && <p role="status">Loading quotation revisions…</p>}
          {quotationHistoryState === 'error' && (
            <div role="alert">
              <p>{quotationHistoryError}</p>
              <button
                type="button"
                onClick={() => {
                  const quotation = quotations.find((item) => item.id === selectedQuotationId)
                  if (quotation) void loadQuotationHistory(quotation)
                }}
              >
                Retry history request
              </button>
            </div>
          )}
          {quotationHistoryState === 'ready' && quotationHistory.length === 0 && (
            <p className="p01-empty" role="status">
              The API returned no saved quotation revisions.
            </p>
          )}
          {quotationHistoryState === 'ready' && quotationHistory.length > 0 && (
            <>
              <ol className="p-revision-timeline">
                {quotationHistory.map((revision) => (
                  <li key={`${selectedQuotationId}-${revision.revision}`}>
                    <h3>Revision {revision.revision}</h3>
                    <p>
                      <strong>{revision.changedByUsername}</strong> |{' '}
                      {utcLabel(revision.changedAtUtc)}
                    </p>
                    <p>
                      {revision.supplierNameSnapshot} · {revision.currencyCode} ·{' '}
                      {revision.lines.length} lines · dated {dateLabel(revision.quotationDate)}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOlderQuotationRevision(String(revision.revision))
                        if (quotationHistory.length > 1)
                          setNewerQuotationRevision(
                            String(quotationHistory[quotationHistory.length - 1].revision),
                          )
                      }}
                    >
                      Inspect snapshot
                    </button>
                  </li>
                ))}
              </ol>
              {quotationHistory.length === 1 && olderQuotation && (
                <QuotationSnapshot revision={olderQuotation} />
              )}
              {quotationHistory.length > 1 && (
                <section className="p-revision-comparison" aria-label="Compare quotation revisions">
                  <h3>Compare quotation revisions</h3>
                  <div className="p-filter-bar">
                    <SelectField
                      label="Revision A"
                      value={olderQuotationRevision}
                      onChange={setOlderQuotationRevision}
                      options={quotationRevisionOptions}
                    />
                    <SelectField
                      label="Revision B"
                      value={newerQuotationRevision}
                      onChange={setNewerQuotationRevision}
                      options={quotationRevisionOptions}
                    />
                  </div>
                  {olderQuotation && newerQuotation && (
                    <div className="p01-columns p-two-column">
                      <QuotationSnapshot revision={olderQuotation} />
                      <QuotationSnapshot revision={newerQuotation} />
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </Panel>
      )}
      {showingTimeline && (
        <div id="p-revisions">
          <Panel
            title={
              issuedHistory && revisions.length
                ? `Draft revisions · ${revisions[0].reference}`
                : 'Revision timeline'
            }
            subtitle="Each snapshot records the state saved by its authenticated user at the displayed UTC timestamp."
          >
            {historyState === 'idle' && (
              <p>Choose "View revisions" for this Draft to load its saved history.</p>
            )}
            {historyState === 'loading' && <p role="status">Loading revision history…</p>}
            {historyState === 'error' && (
              <div role="alert">
                <p>Revision history could not be loaded. No sample history was substituted.</p>
                <button type="button" onClick={() => void loadHistory(selectedOrderId)}>
                  Retry
                </button>
              </div>
            )}
            {historyState === 'ready' && revisions.length === 0 && (
              <p className="p01-empty" role="status">
                No revisions were recorded for this Draft. Existing records are not backfilled with
                invented actor or change data.
              </p>
            )}
            {historyState === 'ready' && revisions.length > 0 && (
              <>
                <ol className="p-revision-timeline">
                  {revisions.map((revision) => (
                    <li key={revision.id}>
                      <h3>Revision {revision.revision}</h3>
                      <p>
                        <strong>{revision.changedByUsername}</strong> |{' '}
                        {utcLabel(revision.changedAtUtc)}
                      </p>
                      <ul>
                        {revision.changes.map((change) => (
                          <li key={change}>{change}</li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        onClick={() => {
                          setOlderRevision(String(revision.revision))
                          if (revisions.length > 1)
                            setNewerRevision(String(revisions[revisions.length - 1].revision))
                        }}
                      >
                        Inspect snapshot
                      </button>
                    </li>
                  ))}
                </ol>
                {revisions.length === 1 && older && <RevisionSnapshot revision={older} />}
                {revisions.length > 1 && (
                  <section className="p-revision-comparison" aria-label="Compare Draft revisions">
                    <h3>Compare revisions</h3>
                    <div className="p-filter-bar">
                      <SelectField
                        label="Revision A"
                        value={olderRevision}
                        onChange={setOlderRevision}
                        options={options}
                      />
                      <SelectField
                        label="Revision B"
                        value={newerRevision}
                        onChange={setNewerRevision}
                        options={options}
                      />
                    </div>
                    {older && newer && (
                      <div className="p01-columns p-two-column">
                        <RevisionSnapshot revision={older} />
                        <RevisionSnapshot revision={newer} />
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </Panel>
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

function RevisionSnapshot({ revision }: { revision: PurchaseOrderRevision }) {
  return (
    <Panel title={`Revision ${revision.revision} snapshot`}>
      <dl className="p-definitions">
        <div>
          <dt>Supplier</dt>
          <dd>{revision.supplierName}</dd>
        </div>
        <div>
          <dt>Warehouse</dt>
          <dd>{revision.warehouseName}</dd>
        </div>
        <div>
          <dt>Order created UTC</dt>
          <dd>{utcLabel(revision.orderCreatedAtUtc)}</dd>
        </div>
        <div>
          <dt>Expected delivery</dt>
          <dd>
            {revision.expectedDeliveryDate
              ? dateLabel(revision.expectedDeliveryDate)
              : 'Not specified'}
          </dd>
        </div>
        <div>
          <dt>Notes</dt>
          <dd>{revision.notes || 'No notes recorded'}</dd>
        </div>
        <div>
          <dt>Saved by</dt>
          <dd>{revision.changedByUsername}</dd>
        </div>
      </dl>
      <div className="p-table-wrap">
        <table className="p-table">
          <caption className="p01-sr-only">Lines in revision {revision.revision}</caption>
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col">Code</th>
              <th scope="col">Quantity</th>
              <th scope="col">Unit</th>
            </tr>
          </thead>
          <tbody>
            {revision.lines.map((line) => (
              <tr key={`${revision.id}-${line.lineNumber}`}>
                <th scope="row">{line.productName}</th>
                <td>{line.productCode}</td>
                <td>{line.quantity}</td>
                <td>{line.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function QuotationSnapshot({ revision }: { revision: PurchasingQuotationHistory }) {
  return (
    <Panel title={`Quotation revision ${revision.revision}`}>
      <dl className="p-definitions">
        <div>
          <dt>Supplier snapshot</dt>
          <dd>
            {revision.supplierNameSnapshot} ({revision.supplierExternalId})
          </dd>
        </div>
        <div>
          <dt>External quotation reference</dt>
          <dd>{revision.externalQuotationReference || 'Not stated'}</dd>
        </div>
        <div>
          <dt>Quotation date</dt>
          <dd>{dateLabel(revision.quotationDate)}</dd>
        </div>
        <div>
          <dt>Validity</dt>
          <dd>
            {revision.validFrom || revision.validUntil
              ? `${revision.validFrom ? dateLabel(revision.validFrom) : 'Start not stated'} – ${revision.validUntil ? dateLabel(revision.validUntil) : 'End not stated'}`
              : 'Not stated'}
          </dd>
        </div>
        <div>
          <dt>Currency</dt>
          <dd>{revision.currencyCode}</dd>
        </div>
        <div>
          <dt>Notes</dt>
          <dd>{revision.notes || 'No notes recorded'}</dd>
        </div>
        <div>
          <dt>Saved by</dt>
          <dd>{revision.changedByUsername}</dd>
        </div>
        <div>
          <dt>Changed at</dt>
          <dd>{utcLabel(revision.changedAtUtc)}</dd>
        </div>
      </dl>
      <div className="p-table-wrap">
        <table className="p-table">
          <caption className="p01-sr-only">Lines in quotation revision {revision.revision}</caption>
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col">Code</th>
              <th scope="col">Unit</th>
              <th scope="col">Quoted quantity</th>
              <th scope="col">Unit price</th>
              <th scope="col">Available quantity</th>
            </tr>
          </thead>
          <tbody>
            {revision.lines.map((line, index) => (
              <tr key={`${revision.revision}-${line.productExternalId}-${index}`}>
                <th scope="row">{line.productNameSnapshot}</th>
                <td>{line.productCodeSnapshot}</td>
                <td>{line.unitSnapshot}</td>
                <td>{line.quotedQuantity}</td>
                <td>
                  {revision.currencyCode} {line.unitPrice}
                </td>
                <td>{line.availableQuantity ?? 'Not stated'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function utcLabel(value: string): string {
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.valueOf())
    ? 'Invalid timestamp'
    : `${new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      }).format(timestamp)} UTC`
}
