import { useState } from 'react'
import { downloadCsv } from '../../../utils/csv'
import { InventoryTrendChart } from '../components/InventoryTrendChart'
import { CategoryShare } from '../components/reports/CategoryShare'
import { BranchTable, PageFrame, Panel } from '../components/ui/BranchUI'
import {
  branchReport,
  isStockReport,
  reportTypes,
  type ReportType,
} from '../services/branchReports'
import { isException, isLowStock, isWithinDays, reportPeriods } from '../services/branchRules'
import { categoriesOf, productById } from '../services/branchViews'
import type { SaveBranchRecord, Workspace } from './branchApi'

const totalUnits = (stocks: Workspace['stocks']) =>
  stocks.reduce((sum, stock) => sum + stock.quantity, 0)

export function RealManagerReports({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const [report, setReport] = useState<ReportType>('Inventory')
  const [category, setCategory] = useState('')
  const [days, setDays] = useState(30)
  const [openedAt] = useState(() => Date.now())

  const inCategory = (productId: string | null) =>
    !category || productById(data, productId)?.category === category
  const stocks = data.stocks.filter((stock) => inCategory(stock.skuId))
  const productEntries = data.entries.filter(
    (entry) => entry.productSkuId && inCategory(entry.productSkuId),
  )
  const entries = productEntries.filter((entry) => isWithinDays(entry.createdUtc, days, openedAt))
  const exceptions = entries.filter(isException)
  const tableOf = (type: ReportType) => branchReport(type, { ...data, stocks }, entries)
  const { columns, rows } = tableOf(report)

  /** Every export is recorded in the branch history before the file is made. */
  const recordExport = (format: 'CSV' | 'Print') =>
    save('report-exports', 'POST', { report, format })

  return (
    <PageFrame
      workspace={data}
      title="Reports"
      subtitle="Review stock performance, branch activity and inventory trends."
      tag={data.member.name}
    >
      <div className="bp-toolbar bp-report-filters">
        <label>
          Report
          <select value={report} onChange={(event) => setReport(event.target.value as ReportType)}>
            {reportTypes.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </label>
        <label>
          Category
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {categoriesOf(data).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        {!isStockReport(report) && (
          <label>
            Period
            <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
              {reportPeriods.map((period) => (
                <option key={period} value={period}>
                  Last {period} days
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="bp-actions-right">
          <button
            className="bp-secondary"
            onClick={async () => {
              if (await recordExport('CSV')) downloadCsv('branch-report.csv', [columns, ...rows])
            }}
          >
            Export CSV
          </button>
          <button
            className="bp-primary"
            onClick={async () => {
              if (await recordExport('Print')) window.print()
            }}
          >
            Print / save PDF
          </button>
        </div>
      </div>
      <div className="bp-stats bp-stats--four">
        {[
          ['Tracked SKUs', stocks.length],
          ['Stock units', totalUnits(stocks)],
          ['Low or out of stock', stocks.filter(isLowStock).length],
          ['Reported exceptions', exceptions.length],
        ].map(([label, value]) => (
          <article className="bp-stat" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </article>
        ))}
      </div>
      <div className="bp-report-charts">
        <InventoryTrendChart entries={productEntries} />
        <Panel title="Stock by category" subtitle="Current units from branch stock records">
          {categoriesOf(data).map((name) => {
            const units = totalUnits(
              stocks.filter((stock) => productById(data, stock.skuId)?.category === name),
            )
            const share = Math.round((units / (totalUnits(stocks) || 1)) * 100)
            return (
              <CategoryShare
                key={name}
                name={name}
                label={`${units} units · ${share}%`}
                share={share}
              />
            )
          })}
          {!data.catalog.length && <p>No category data is available.</p>}
        </Panel>
      </div>
      <Panel title="Report highlights">
        <div className="bp-stats bp-stats--three">
          {[
            [
              'Stock availability',
              stocks.length
                ? Math.round(
                    (stocks.filter((stock) => stock.quantity > 0).length / stocks.length) * 100,
                  ) + '%'
                : '—',
            ],
            ['Count adjustments', entries.filter((entry) => entry.kind === 'Count').length],
            ['Pending exceptions', exceptions.filter((entry) => entry.status === 'Pending').length],
          ].map(([label, value]) => (
            <article className="bp-highlight-card" key={label}>
              <small>{label}</small>
              <strong className="bp-color-blue">{value}</strong>
            </article>
          ))}
        </div>
      </Panel>
      <Panel title={report}>
        <div className="bp-table-scroll">
          <BranchTable columns={columns}>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((value, columnIndex) => (
                  <td key={columnIndex}>{value}</td>
                ))}
              </tr>
            ))}
          </BranchTable>
          {!rows.length && <p>No matching records.</p>}
        </div>
      </Panel>
      <Panel
        title="Reports and downloads"
        subtitle="Export requests are recorded in branch history; download current API data from History."
      >
        <div className="bp-table-scroll">
          <BranchTable columns={['Report', 'Rows', 'Status']}>
            {reportTypes.map((type) => (
              <tr key={type}>
                <td>{type}</td>
                <td>{tableOf(type).rows.length}</td>
                <td>Available from current records</td>
              </tr>
            ))}
          </BranchTable>
        </div>
      </Panel>
    </PageFrame>
  )
}
