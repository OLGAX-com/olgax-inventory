import { useState } from 'react'
import type { PurchasingData, PurchasingRoute, PurchasingWorkspaceService } from '../types/domain'
import type { DialogContent } from '../components/FeedbackDialog'
import { ActionBar, Information, Metrics, Panel, SelectField } from '../components/WorkspaceUI'
import { downloadCsv, dateLabel } from '../utils/workspace'
import { REPORT_PERIOD_DAYS, type ReportPeriodDays } from '../utils/reportPeriods'
import { filterDraftsByDatePeriod, getDraftActivityReport } from '../utils/draftReports'
import {
  filterQuotationActivity,
  getCompatibleQuotationGroups,
  getQuotationActivityReport,
  purchasingActivityCsvRows,
  quotationSupplierOptions,
  sumDecimalStrings,
} from '../utils/quotationActivity'
import { useRealQuotations } from '../hooks/useRealQuotations'

export function RealDraftReportsPage({
  data,
  search,
  onSearch: setSearch,
  navigate,
  notify,
  defaultReportPeriodDays,
  service,
}: {
  data: PurchasingData
  search: string
  onSearch: (value: string) => void
  navigate: (route: PurchasingRoute) => void
  notify: (content: DialogContent) => void
  defaultReportPeriodDays: ReportPeriodDays
  service: PurchasingWorkspaceService
}) {
  const [month, setMonth] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [periodDays, setPeriodDays] = useState<number | null>(defaultReportPeriodDays)
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const { state: quotationState, retry } = useRealQuotations(service)
  const reportData = filterDraftsByDatePeriod(data, periodDays)
  const report = getDraftActivityReport(reportData, { month, supplierId, search })
  const periodStart =
    periodDays === null
      ? undefined
      : new Date(Date.parse(`${today}T00:00:00Z`) - periodDays * 86_400_000)
          .toISOString()
          .slice(0, 10)
  const quotations =
    quotationState.status === 'ready'
      ? filterQuotationActivity(quotationState.quotations, {
          month,
          supplierId,
          search,
          periodStart,
        })
      : []
  const quotationReport = getQuotationActivityReport(quotations)
  const compatibleGroups = getCompatibleQuotationGroups(quotations)
  const suppliers = quotationSupplierOptions(
    quotationState.status === 'ready' ? quotationState.quotations : [],
    data,
  )
  const quotationsBySupplier = [
    ...quotations
      .reduce((groups, quotation) => {
        const key = quotation.supplierExternalId
        const existing = groups.get(key) ?? {
          id: key,
          name: quotation.supplierNameSnapshot,
          quotations: [] as typeof quotations,
        }
        existing.quotations.push(quotation)
        groups.set(key, existing)
        return groups
      }, new Map<string, { id: string; name: string; quotations: typeof quotations }>())
      .values(),
  ]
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
  const activity = new Map<string, number>()
  for (const date of [
    ...report.orders.map((order) => order.createdOn),
    ...quotations.map((quote) => quote.createdAtUtc),
  ]) {
    const key = date.slice(0, 7)
    activity.set(key, (activity.get(key) ?? 0) + 1)
  }
  const bars = [...activity].sort(([a], [b]) => a.localeCompare(b)).slice(-12)
  const peak = Math.max(1, ...bars.map(([, value]) => value))
  const exportCsv = () => {
    try {
      downloadCsv(
        'aurevix-real-purchasing-activity.csv',
        purchasingActivityCsvRows(report.orders, data, quotations),
      )
      notify({
        kind: 'success',
        title: 'Purchasing activity exported',
        message: `${report.orders.length} Drafts and ${quotations.length} saved quotations were included. No spend or savings were calculated.`,
      })
    } catch {
      notify({
        kind: 'error',
        title: 'Activity report export failed',
        message: 'The browser could not prepare the CSV download.',
      })
    }
  }

  return (
    <>
      <Metrics
        items={[
          {
            label: 'Matching Drafts',
            value: report.draftCount,
            note: 'Returned by the authenticated Purchasing API',
          },
          {
            label: 'Draft lines',
            value: report.lineCount,
            note: 'Across the filtered Draft records',
          },
          {
            label: 'Requested units',
            value: report.quantity,
            note: 'Recorded quantities; not received-stock totals',
          },
          {
            label: 'Saved quotations',
            value:
              quotationState.status === 'ready'
                ? quotationReport.quotationCount
                : quotationState.status === 'loading'
                  ? 'Loading…'
                  : 'Unavailable',
            note: 'Authenticated Purchasing quotation records',
          },
          {
            label: 'Quoted products / lines',
            value:
              quotationState.status === 'ready'
                ? `${quotationReport.productCount} / ${quotationReport.lineCount}`
                : quotationState.status === 'loading'
                  ? 'Loading…'
                  : 'Unavailable',
            note: 'Distinct product references and recorded lines',
          },
          {
            label: 'Quoted units',
            value:
              quotationState.status === 'ready'
                ? quotationReport.quantity
                : quotationState.status === 'loading'
                  ? 'Loading…'
                  : 'Unavailable',
            note: 'Quoted quantities; no value total inferred',
          },
        ]}
      />
      <div className="p-filter-bar">
        <label className="p-filter-field">
          <span className="p01-sr-only">Search saved Purchasing activity</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search order, quotation, supplier, product, or notes"
          />
        </label>
        <SelectField
          label="Date range"
          value={periodDays === null ? '' : String(periodDays)}
          onChange={(value) => setPeriodDays(value ? Number(value) : null)}
          all="All dates"
          options={REPORT_PERIOD_DAYS.map((days) => ({
            value: String(days),
            label: `Last ${days} days`,
          }))}
        />
        <SelectField
          label="Activity month"
          value={month}
          onChange={setMonth}
          options={months.map((value) => ({ value, label: value }))}
        />
        <SelectField
          label="Supplier"
          value={supplierId}
          onChange={setSupplierId}
          options={suppliers.map(([value, label]) => ({ value, label }))}
        />
      </div>
      {quotationState.status === 'loading' && (
        <p role="status">Loading saved quotation report data…</p>
      )}
      {quotationState.status === 'error' && (
        <div role="alert">
          <p>
            {quotationState.message} Quotation counts and exports are unavailable; no demo records
            were substituted.
          </p>
          <button type="button" onClick={retry}>
            Retry quotation request
          </button>
        </div>
      )}
      <div className="p01-columns p-two-column">
        <Panel
          title="Purchasing activity"
          subtitle="Drafts and quotations created in the latest 12 active months matching your filters."
        >
          {quotationState.status !== 'ready' ? (
            <p>Chart requires both activity sources.</p>
          ) : bars.length ? (
            <ol className="p-activity-chart">
              {bars.map(([label, count]) => (
                <li key={label}>
                  <strong>{count}</strong>
                  <span style={{ height: (count / peak) * 135 + 'px' }} />
                  <time dateTime={label}>{label}</time>
                </li>
              ))}
            </ol>
          ) : (
            <p>No activity in this period.</p>
          )}
        </Panel>
        <Panel
          title="Report options and export"
          subtitle="Download the filtered drafts and quotations, including line quantities."
        >
          <button
            type="button"
            className="p01-primary"
            disabled={
              (!report.orders.length && !quotations.length) || quotationState.status !== 'ready'
            }
            onClick={exportCsv}
          >
            Export CSV
          </button>
        </Panel>
      </div>
      <Panel
        title="Saved Draft activity"
        subtitle="This report contains only Drafts visible to your authenticated account. It does not represent approved spend or complete purchase history."
      >
        {report.orders.length === 0 ? (
          <p className="p01-empty" role="status">
            No saved Drafts match these filters.
          </p>
        ) : (
          <div className="p-table-wrap">
            <table className="p-table">
              <caption className="p01-sr-only">Filtered saved Draft activity</caption>
              <thead>
                <tr>
                  <th scope="col">PO reference</th>
                  <th scope="col">Supplier</th>
                  <th scope="col">Warehouse</th>
                  <th scope="col">Created</th>
                  <th scope="col">Lines</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {report.orders.map((order) => (
                  <tr key={order.id}>
                    <th scope="row">
                      <button
                        className="p-order-link"
                        onClick={() => navigate({ screen: 'P05', orderId: order.id })}
                      >
                        {order.reference}
                      </button>
                    </th>
                    <td>
                      {data.suppliers.find((item) => item.id === order.supplierId)?.name ??
                        'Saved supplier snapshot'}
                    </td>
                    <td>{order.warehouse}</td>
                    <td>{dateLabel(order.createdOn)}</td>
                    <td>{order.lines.length}</td>
                    <td>{order.lines.reduce((sum, line) => sum + line.quantity, 0)}</td>
                    <td>Draft</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel
        title="Saved quotation activity"
        subtitle="Counts, lines, and quantities come from the quotation API. Unit-price comparisons are grouped only for the same product reference, unit, and currency; no winner is selected."
      >
        {quotationState.status === 'ready' && quotations.length === 0 && (
          <p className="p01-empty" role="status">
            No saved quotations match these filters.
          </p>
        )}
        {quotationState.status === 'ready' && quotations.length > 0 && (
          <div className="p-table-wrap">
            <table className="p-table">
              <caption className="p01-sr-only">Saved supplier quotation activity</caption>
              <thead>
                <tr>
                  <th scope="col">Quotation</th>
                  <th scope="col">Supplier snapshot</th>
                  <th scope="col">Date</th>
                  <th scope="col">Products</th>
                  <th scope="col">Lines</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Currency</th>
                  <th scope="col">Open</th>
                </tr>
              </thead>
              <tbody>
                {quotations.map((quotation) => (
                  <tr key={quotation.id}>
                    <th scope="row">
                      {quotation.reference}
                      <small className="p-quote-secondary">
                        {quotation.externalQuotationReference || 'No external reference'}
                      </small>
                    </th>
                    <td>{quotation.supplierNameSnapshot}</td>
                    <td>{dateLabel(quotation.quotationDate)}</td>
                    <td>{new Set(quotation.lines.map((line) => line.productExternalId)).size}</td>
                    <td>{quotation.lines.length}</td>
                    <td>{sumDecimalStrings(quotation.lines.map((line) => line.quotedQuantity))}</td>
                    <td>{quotation.currencyCode}</td>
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
                        View comparison
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel
        title="Comparable quoted unit prices"
        subtitle="Rows appear only when quotations share an exact product reference, normalized unit, and currency. Values remain supplier-provided quotations."
      >
        {compatibleGroups.length === 0 ? (
          <p className="p01-empty" role="status">
            No compatible quotation pairs are present in this filtered report.
          </p>
        ) : (
          <div className="p-table-wrap">
            <table className="p-table">
              <caption className="p01-sr-only">Compatible quotation unit-price groups</caption>
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Unit</th>
                  <th scope="col">Currency</th>
                  <th scope="col">Supplier snapshot</th>
                  <th scope="col">Quote reference</th>
                  <th scope="col">Quoted unit price</th>
                </tr>
              </thead>
              <tbody>
                {compatibleGroups.flatMap((group) =>
                  group.offers.map(({ quotation, line }) => (
                    <tr key={`${quotation.id}-${line.lineNumber}`}>
                      <th scope="row">
                        {group.productNameSnapshot}
                        <small className="p-quote-secondary">{group.productCodeSnapshot}</small>
                      </th>
                      <td>{group.unitSnapshot}</td>
                      <td>{group.currencyCode}</td>
                      <td>{quotation.supplierNameSnapshot}</td>
                      <td>{quotation.reference}</td>
                      <td>{line.unitPrice}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel
        title="Quotation activity by supplier"
        subtitle="Supplier snapshots are labels recorded with the quotation. Counts and quantities do not rate supplier performance."
      >
        {quotationsBySupplier.length === 0 ? (
          <p className="p01-empty" role="status">
            No supplier quotation activity matches these filters.
          </p>
        ) : (
          <div className="p-table-wrap">
            <table className="p-table">
              <caption className="p01-sr-only">
                Quotation activity by saved supplier reference
              </caption>
              <thead>
                <tr>
                  <th scope="col">Supplier snapshot</th>
                  <th scope="col">Supplier reference</th>
                  <th scope="col">Quotations</th>
                  <th scope="col">Products</th>
                  <th scope="col">Lines</th>
                  <th scope="col">Quoted quantity</th>
                </tr>
              </thead>
              <tbody>
                {quotationsBySupplier.map((group) => {
                  const summary = getQuotationActivityReport(group.quotations)
                  return (
                    <tr key={group.id}>
                      <th scope="row">{group.name}</th>
                      <td>{group.id}</td>
                      <td>{summary.quotationCount}</td>
                      <td>{summary.productCount}</td>
                      <td>{summary.lineCount}</td>
                      <td>{summary.quantity}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className="p01-columns p-two-column">
        <Panel
          title="Drafts by saved supplier"
          subtitle="Counts and quantities are derived from the returned Draft records."
        >
          {report.suppliers.length ? (
            <div className="p-table-wrap">
              <table className="p-table">
                <thead>
                  <tr>
                    <th scope="col">Supplier snapshot</th>
                    <th scope="col">Drafts</th>
                    <th scope="col">Lines</th>
                    <th scope="col">Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  {report.suppliers.map((item) => (
                    <tr key={item.id}>
                      <th scope="row">{item.name}</th>
                      <td>{item.draftCount}</td>
                      <td>{item.lineCount}</td>
                      <td>{item.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p01-empty">No supplier Draft activity for these filters.</p>
          )}
        </Panel>
        <Information title="Report limits">
          <p>
            Quotation prices are shown as recorded in their own currency and compatible product
            units. No expenditure, savings, taxes, freight, discounts, received quantities, or
            supplier performance are inferred.
          </p>
        </Information>
      </div>
      <ActionBar
        title="Purchasing activity report"
        note={
          quotationState.status === 'ready'
            ? 'CSV contains filtered authenticated Draft and quotation API records.'
            : 'Quotation export is disabled until authenticated quotation data loads.'
        }
      >
        <button type="button" onClick={() => navigate({ screen: 'P08' })}>
          Review Purchasing history
        </button>
        <button type="button" onClick={() => navigate({ screen: 'P06' })}>
          Compare quotations
        </button>
        <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>
          Create Draft
        </button>
      </ActionBar>
    </>
  )
}
