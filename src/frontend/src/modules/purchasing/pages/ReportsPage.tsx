import { useState } from 'react'
import type { PageProps } from './pageTypes'
import { Metrics, Panel, SelectField, Information, ActionBar } from '../components/WorkspaceUI'
import { getWeeklyOrderCounts } from '../utils/dashboard'
import { downloadCsv } from '../../../utils/csv'
import { supplierName } from '../utils/workspace'
import { orderStatuses } from '../types/types'

export function ReportsPage({ data, navigate, notify }: PageProps) {
  const [supplier, setSupplier] = useState('')
  const [status, setStatus] = useState('')
  const [month, setMonth] = useState('')
  const [type, setType] = useState('orders')
  const orders = data.orders.filter(
    (order) =>
      (!supplier || order.supplierId === supplier) &&
      (!status || order.status === status) &&
      (!month || order.createdOn.startsWith(month)),
  )
  const weeks = getWeeklyOrderCounts({ ...data, orders })
  const max = Math.max(1, ...weeks.map((week) => week.count))
  const rows: (string | number | null)[][] =
    type === 'orders'
      ? [
          ['Status', 'Order count'],
          ...orderStatuses.map((value) => [
            value,
            orders.filter((order) => order.status === value).length,
          ]),
        ]
      : [
          ['Supplier', 'Recorded orders', 'Closed orders'],
          ...data.suppliers
            .filter((item) => !supplier || item.id === supplier)
            .map((item) => [
              item.name,
              orders.filter((order) => order.supplierId === item.id).length,
              orders.filter((order) => order.supplierId === item.id && order.status === 'Closed')
                .length,
            ]),
        ]
  const exportReport = () => {
    try {
      downloadCsv('aurevix-demo-purchasing-report.csv', [
        ['AUREVIX DEMO - fictional counts, not financial spend'],
        ...rows,
      ])
      notify({
        kind: 'success',
        title: 'Your report CSV is ready',
        message:
          'The filtered count report was prepared for download. It contains no calculated spend, tax, or supplier-performance scores.',
      })
    } catch {
      notify({
        kind: 'error',
        title: 'Report could not export',
        message: 'The browser could not prepare the CSV download.',
      })
    }
  }
  return (
    <>
      <Metrics
        items={[
          { label: 'Purchase spend', value: '-', note: 'Financial inclusion policy unresolved' },
          {
            label: 'Outstanding POs',
            value: orders.filter((order) => order.outstanding).length,
            note: 'Filtered fixture classifications',
          },
          {
            label: 'Supplier lead time',
            value: '-',
            note: 'Definition and receipt evidence required',
          },
        ]}
      />
      <div className="p-filter-bar">
        <label className="p-filter-field">
          <span className="p01-sr-only">Report type</span>
          <select
            aria-label="Report type"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="orders">Purchase order summary</option>
            <option value="suppliers">Supplier order counts</option>
          </select>
        </label>
        <SelectField
          label="Period"
          value={month}
          onChange={setMonth}
          options={[...new Set(data.orders.map((order) => order.createdOn.slice(0, 7)))]
            .sort()
            .reverse()
            .map((value) => ({ value, label: value }))}
        />
        <SelectField
          label="Report supplier"
          value={supplier}
          onChange={setSupplier}
          options={data.suppliers.map((item) => ({ value: item.id, label: item.name }))}
        />
        <SelectField
          label="Report status"
          value={status}
          onChange={setStatus}
          options={orderStatuses.map((value) => ({ value, label: value }))}
        />
      </div>
      <div className="p01-columns p-two-column">
        <Panel
          title="Purchasing activity"
          subtitle="Order counts by week; older records are grouped as Earlier. This is not a spend or demand chart."
        >
          <figure className="p-report-chart">
            <figcaption className="p01-sr-only">
              {orders.length} orders match the report filters.
            </figcaption>
            <div className="p-report-bars">
              {weeks.map((week) => (
                <div key={week.label}>
                  <strong>{week.count}</strong>
                  <span style={{ height: `${(week.count / max) * 180}px` }} />
                  <small>{week.label}</small>
                </div>
              ))}
            </div>
          </figure>
          {!orders.length && (
            <p className="p01-empty" role="status">
              No records in this period.
            </p>
          )}
        </Panel>
        <Panel
          title="Report options and export"
          subtitle="Only supported count reports can be exported."
        >
          <ul className="p-option-list">
            <li>
              <strong>Purchase order summary</strong>
              <p>Counts by status, supplier, and period.</p>
            </li>
            <li>
              <strong>Supplier comparison</strong>
              <p>
                <button onClick={() => navigate({ screen: 'P06' })}>
                  Review fictional quoted offers
                </button>
              </p>
            </li>
            <li>
              <strong>Delivery performance</strong>
              <p>Unavailable until receiving evidence and definitions are approved.</p>
            </li>
          </ul>
          <button className="p01-primary" disabled={!orders.length} onClick={exportReport}>
            Export report CSV
          </button>
          <div className="p-inline-actions">
            <button disabled title="Not implemented">
              PDF unavailable
            </button>
            <button disabled title="Not implemented">
              Excel unavailable
            </button>
          </div>
        </Panel>
      </div>
      <Panel
        className="p-report-preview"
        title="Report preview"
        subtitle={`${orders.length} filtered records; counts only. No financial total is inferred.`}
      >
        <div className="p-table-wrap">
          <table className="p-table">
            <thead>
              <tr>
                {rows[0].map((cell, index) => (
                  <th key={index}>{cell}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1).map((row, index) => (
                <tr key={index}>
                  {row.map((cell, column) => (
                    <td key={column}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Information title="Financial boundaries">
          <p>
            Fixture order amounts are not measured spend. Tax, freight, discounts, rounding, and
            reporting inclusion policies remain unresolved (TBD-12/21/22).
          </p>
          <p>
            {supplier ? supplierName(data, supplier) : 'All fictional suppliers'} are included in
            the selected filters.
          </p>
        </Information>
      </Panel>
      <ActionBar
        title="Reporting and analysis"
        note="CSV is supported; no pretend PDF or Excel export."
      >
        <button onClick={() => navigate({ screen: 'P08' })}>View purchase history</button>
        <button className="p01-primary" disabled={!orders.length} onClick={exportReport}>
          Export report CSV
        </button>
      </ActionBar>
    </>
  )
}
