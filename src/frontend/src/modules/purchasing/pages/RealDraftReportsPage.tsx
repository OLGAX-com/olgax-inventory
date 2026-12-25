import { useState } from 'react'
import type { PurchasingData, PurchasingRoute, PurchasingWorkspaceService } from '../types/domain'
import type { DialogContent } from '../components/FeedbackDialog'
import { ActionBar, Information, Metrics, Panel, SelectField } from '../components/WorkspaceUI'
import { downloadCsv } from '../../../utils/csv'
import {
  REPORT_PERIOD_DAYS,
  type ReportPeriodDays,
  reportPeriodStart,
} from '../utils/reportPeriods'
import { filterDraftsByDatePeriod, getDraftActivityReport } from '../utils/draftReports'
import {
  filterQuotationActivity,
  activityMonths,
  getQuotationActivityReport,
  purchasingActivityCsvRows,
  quotationSupplierOptions,
} from '../utils/quotationActivity'
import { ActivityChart } from '../reports/ActivityChart'
import { DraftActivityTable, DraftsBySupplierTable } from '../reports/DraftReportTables'
import {
  ComparablePricesTable,
  QuotationActivityTable,
  QuotationsBySupplierTable,
} from '../reports/QuotationReportTables'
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
  const periodStart = reportPeriodStart(periodDays, today)
  const ready = quotationState.status === 'ready'
  const savedQuotations = ready ? quotationState.quotations : []
  const quotations = filterQuotationActivity(savedQuotations, {
    month,
    supplierId,
    search,
    periodStart,
  })
  const quotationReport = getQuotationActivityReport(quotations)
  const quotationsMissing = quotationState.status === 'loading' ? 'Loading…' : 'Unavailable'
  const quotationMetric = (value: string | number) => (ready ? value : quotationsMissing)
  const suppliers = quotationSupplierOptions(savedQuotations, data)
  const months = activityMonths(data, savedQuotations)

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
            value: quotationMetric(quotationReport.quotationCount),
            note: 'Authenticated Purchasing quotation records',
          },
          {
            label: 'Quoted products / lines',
            value: quotationMetric(
              `${quotationReport.productCount} / ${quotationReport.lineCount}`,
            ),
            note: 'Distinct product references and recorded lines',
          },
          {
            label: 'Quoted units',
            value: quotationMetric(quotationReport.quantity),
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
        <ActivityChart
          ready={ready}
          dates={[
            ...report.orders.map((order) => order.createdOn),
            ...quotations.map((quotation) => quotation.createdAtUtc),
          ]}
        />
        <Panel
          title="Report options and export"
          subtitle="Download the filtered drafts and quotations, including line quantities."
        >
          <button
            type="button"
            className="p01-primary"
            disabled={(!report.orders.length && !quotations.length) || !ready}
            onClick={exportCsv}
          >
            Export CSV
          </button>
        </Panel>
      </div>
      <DraftActivityTable data={data} report={report} navigate={navigate} />
      <QuotationActivityTable quotations={quotations} ready={ready} navigate={navigate} />
      <ComparablePricesTable quotations={quotations} />
      <QuotationsBySupplierTable quotations={quotations} />
      <div className="p01-columns p-two-column">
        <DraftsBySupplierTable report={report} />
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
          ready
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
