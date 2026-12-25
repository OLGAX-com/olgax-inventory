import { useMemo, useState } from 'react'
import { saveCsv } from '../data/portalData'
import { useBranchDemo } from '../data/branchDemoStore'
import { PageFrame, Panel } from './Shared'
import { showBranchPopup } from '../components/branchPopupEvents'
import { InventoryTrendChart } from '../components/InventoryTrendChart'
const periods = ['14 Oct', '15 Oct', '16 Oct', '17 Oct', '18 Oct', '19 Oct', '20 Oct'],
  inbound = [1560, 1840, 1760, 2200, 2070, 2370, 2250],
  outbound = [1150, 1390, 1520, 1290, 1830, 1650, 1980]
const reports = [
  ['Inventory stock summary', 'Oct 2026', 'Stock level', '20 Oct, 10:00'],
  ['Stock movement analysis', '14–20 Oct', 'Movement', '20 Oct, 09:30'],
  ['Expiry & wastage report', 'Oct 2026', 'Exceptions', '20 Oct, 08:00'],
  ['Low-stock replenishment', 'Oct 2026', 'Alerts', '19 Oct, 16:20'],
]
export function ReportsPage() {
  const { requests } = useBranchDemo()
  const [period, setPeriod] = useState('01 Oct – 20 Oct 2026'),
    [type, setType] = useState('All report types'),
    [category, setCategory] = useState('All categories'),
    [feedback, setFeedback] = useState('')
  const filtered = useMemo(
    () =>
      reports.filter(
        (r) =>
          (type === 'All report types' || r[2] === type) &&
          (category === 'All categories' || r[0].toLowerCase().includes(category.toLowerCase())),
      ),
    [type, category],
  )
  const exportFile = (name = 'aurevix-branch-reports-demo.csv') => {
    saveCsv(name, [['Report', 'Period', 'Type', 'Last updated'], ...filtered])
    setFeedback('')
    showBranchPopup({ kind: 'report', filename: name })
  }
  return (
    <PageFrame
      title="Reports"
      subtitle="Review stock performance, branch activity and inventory trends."
      tag="Moratuwa Branch · BR_001"
    >
      <div className="bp-toolbar bp-report-filters">
        <label>
          REPORTING PERIOD
          <select
            aria-label="Reporting period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option>01 Oct – 20 Oct 2026</option>
            <option>Last 7 Days</option>
            <option>Last 30 Days</option>
          </select>
        </label>
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Report type">
          <option>All report types</option>
          <option>Stock level</option>
          <option>Movement</option>
          <option>Exceptions</option>
          <option>Alerts</option>
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Report category"
        >
          <option>All categories</option>
          <option>Inventory</option>
          <option>Stock</option>
          <option>Expiry</option>
          <option>Low-stock</option>
        </select>
        <div className="bp-actions-right">
          <button className="bp-secondary" onClick={() => exportFile()}>
            Export CSV
          </button>
          <button
            className="bp-primary"
            onClick={() => {
              setFeedback('Use the browser print dialog to save this report as a PDF.')
              window.print()
            }}
          >
            Export PDF
          </button>
        </div>
      </div>
      <div className="bp-stats bp-stats--four">
        <article className="bp-stat">
          <span>TOTAL STOCK UNITS</span>
          <strong>18,420</strong>
          <small className="bp-color-blue">+8.2% vs last month</small>
        </article>
        <article className="bp-stat">
          <span>INVENTORY VALUE</span>
          <strong>LKR 4.82M</strong>
          <small className="bp-color-green">+5.4% vs last month</small>
        </article>
        <article className="bp-stat">
          <span>LOW-STOCK ITEMS</span>
          <strong>24 SKUs</strong>
          <small className="bp-color-orange">7 need urgent review</small>
        </article>
        <article className="bp-stat">
          <span>EXPIRED UNITS</span>
          <strong>14 units</strong>
          <small className="bp-color-red">2 affected batches</small>
        </article>
      </div>
      <div className="bp-report-charts">
        <Panel
          title="Inventory movement"
          subtitle="Inbound vs outbound stock units · last 7 reporting periods"
          action={
            <div className="bp-key">
              <span>■ Inbound</span>
              <span>■ Outbound</span>
            </div>
          }
        >
          <div className="bp-bar-chart" aria-label="Stock inbound and outbound units chart">
            {periods.map((p, i) => (
              <div className="bp-bar-group" key={p}>
                <div className="bp-bars">
                  <div
                    className="bp-bar bp-bar-in"
                    style={{ height: `${inbound[i] / 26}%` }}
                    title={`${p}: ${inbound[i]} inbound units`}
                  />
                  <div
                    className="bp-bar bp-bar-out"
                    style={{ height: `${outbound[i] / 26}%` }}
                    title={`${p}: ${outbound[i]} outbound units`}
                  />
                </div>
                <small>{p}</small>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Stock by category" subtitle="Distribution of inventory value">
          {[
            ['Grocery & daily essentials', 42, 'blue'],
            ['Dairy & chilled', 27, 'green'],
            ['Household goods', 18, 'orange'],
            ['Other categories', 13, 'slate'],
          ].map(([name, n, color]) => (
            <div className="bp-category" key={name}>
              <div>
                <span>{name}</span>
                <b>{n}%</b>
              </div>
              <div className="bp-progress">
                <i className={`bp-bg-${color}`} style={{ width: `${n}%` }} />
              </div>
            </div>
          ))}
        </Panel>
      </div>
      <Panel title="Report highlights" subtitle="Actionable insights for Moratuwa Branch">
        <div className="bp-stats bp-stats--three">
          <article className="bp-highlight-card">
            <small>Stock availability</small>
            <strong className="bp-color-blue">98.4%</strong>
            <span>Core products are consistently available</span>
          </article>
          <article className="bp-highlight-card">
            <small>Stock movement</small>
            <strong className="bp-color-green">+12.6%</strong>
            <span>Higher movement compared with last period</span>
          </article>
          <article className="bp-highlight-card">
            <small>Expiry exposure</small>
            <strong className="bp-color-orange">LKR 16,800</strong>
            <span>Estimated value of near-expiry stock</span>
          </article>
        </div>
      </Panel>
      <Panel
        title="Reports and downloads"
        subtitle="Recent report snapshots and export-ready summaries"
        action={
          <button className="bp-primary bp-small" onClick={() => exportFile()}>
            Generate report
          </button>
        }
      >
        <div className="bp-table-scroll">
          <table className="bp-native-table">
            <thead>
              <tr>
                <th>REPORT NAME</th>
                <th>PERIOD</th>
                <th>TYPE</th>
                <th>LAST UPDATED</th>
                <th>STATUS</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r[0]}>
                  <td>
                    <b>{r[0]}</b>
                  </td>
                  <td>{r[1]}</td>
                  <td>{r[2]}</td>
                  <td>{r[3]}</td>
                  <td>
                    <span className="bp-status bp-status--approved">Ready</span>
                  </td>
                  <td>
                    <button
                      className="bp-secondary bp-small"
                      onClick={() => {
                        saveCsv(`${r[0].toLowerCase().replaceAll(' ', '-')}.csv`, [
                          ['Report', r[0]],
                          ['Period', r[1]],
                          ['Type', r[2]],
                          ['Branch', 'Moratuwa'],
                          ['Requests recorded', requests.length],
                        ])
                        setFeedback('')
                        showBranchPopup({
                          kind: 'report',
                          filename: `${r[0].toLowerCase().replaceAll(' ', '-')}.csv`,
                        })
                      }}
                    >
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <p className="bp-info" role="status">
        ⓘ{' '}
        {feedback ||
          'Sample data for UI review. Figures, downloads and filters are illustrative and require backend integration.'}
      </p>
    </PageFrame>
  )
}

export function BranchReports({
  data,
  onExport,
}: {
  data: import('../real/branchApi').Workspace
  onExport: (report: string, format: string) => Promise<boolean>
}) {
  const [period, setPeriod] = useState(30),
    [category, setCategory] = useState(''),
    [type, setType] = useState('Inventory')
  const [asOf] = useState(() => Date.now())
  const catalog = new Map(data.catalog.map((x) => [x.id, x]))
  const stocks = data.stocks.filter((x) => !category || catalog.get(x.skuId)?.category === category)
  const entries = data.entries.filter(
    (e) =>
      e.kind !== 'Message' &&
      e.productSkuId &&
      Date.parse(e.createdUtc) >= asOf - period * 86400000 &&
      (!category || catalog.get(e.productSkuId)?.category === category),
  )
  const types = ['Inventory', 'Low stock', 'Movement', 'Exceptions']
  const headers =
    type === 'Inventory' || type === 'Low stock'
      ? ['SKU', 'Product', 'Category', 'Quantity', 'Threshold']
      : ['Date', 'SKU', 'Activity', 'Quantity', 'Status']
  const rows =
    type === 'Inventory' || type === 'Low stock'
      ? stocks
          .filter((s) => type === 'Inventory' || s.quantity <= s.threshold)
          .map((s) => {
            const item = catalog.get(s.skuId)!
            return [item.sku, item.name, item.category, s.quantity, s.threshold]
          })
      : entries
          .filter((e) =>
            type === 'Movement'
              ? e.kind === 'Count'
              : ['Damage', 'Expiry', 'Near expiry'].includes(e.kind),
          )
          .map((e) => [
            new Date(e.createdUtc).toLocaleString(),
            catalog.get(e.productSkuId!)?.sku ?? '',
            e.kind,
            e.quantity,
            e.status,
          ])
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
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {types.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {[...new Set(data.catalog.map((x) => x.category))].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {['Movement', 'Exceptions'].includes(type) && (
          <label>
            Period
            <select value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
              {[7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  Last {n} days
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="bp-actions-right">
          <button
            className="bp-secondary"
            onClick={async () =>
              (await onExport(type, 'CSV')) &&
              saveCsv('branch-report.csv', [
                headers,
                ...rows.map((row) =>
                  row.map((v) => (typeof v === 'string' && /^\s*[=+@-]/.test(v) ? "'" + v : v)),
                ),
              ])
            }
          >
            Export CSV
          </button>
          <button
            className="bp-primary"
            onClick={async () => {
              if (await onExport(type, 'Print')) window.print()
            }}
          >
            Print / save PDF
          </button>
        </div>
      </div>
      <div className="bp-stats bp-stats--four">
        {[
          ['Tracked SKUs', stocks.length],
          ['Stock units', stocks.reduce((n, s) => n + s.quantity, 0)],
          ['Low or out of stock', stocks.filter((s) => s.quantity <= s.threshold).length],
          [
            'Reported exceptions',
            entries.filter((e) => ['Damage', 'Expiry', 'Near expiry'].includes(e.kind)).length,
          ],
        ].map(([label, n]) => (
          <article className="bp-stat" key={label}>
            <span>{label}</span>
            <strong>{n}</strong>
          </article>
        ))}
      </div>
      <div className="bp-report-charts">
        <InventoryTrendChart
          entries={data.entries.filter(
            (e) =>
              !category || (e.productSkuId && catalog.get(e.productSkuId)?.category === category),
          )}
        />
        <Panel title="Stock by category" subtitle="Current units from branch stock records">
          {[...new Set(data.catalog.map((item) => item.category))].map((name) => {
            const categoryItems = data.catalog.filter((item) => item.category === name)
            const units = stocks
              .filter((stock) => categoryItems.some((item) => item.id === stock.skuId))
              .reduce((sum, stock) => sum + stock.quantity, 0)
            const totalUnits = stocks.reduce((sum, stock) => sum + stock.quantity, 0)
            const share = totalUnits ? Math.round((units / totalUnits) * 100) : 0
            return (
              <div className="bp-category" key={name}>
                <div>
                  <span>{name}</span>
                  <b>
                    {units} units · {share}%
                  </b>
                </div>
                <div className="bp-progress">
                  <i className="bp-bg-blue" style={{ width: `${share}%` }} />
                </div>
              </div>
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
                ? Math.round((stocks.filter((s) => s.quantity > 0).length / stocks.length) * 100) +
                  '%'
                : '—',
            ],
            ['Count adjustments', entries.filter((e) => e.kind === 'Count').length],
            [
              'Pending exceptions',
              entries.filter(
                (e) =>
                  ['Damage', 'Expiry', 'Near expiry'].includes(e.kind) && e.status === 'Pending',
              ).length,
            ],
          ].map(([label, value]) => (
            <article className="bp-highlight-card" key={label}>
              <small>{label}</small>
              <strong className="bp-color-blue">{value}</strong>
            </article>
          ))}
        </div>
      </Panel>
      <Panel title={type}>
        <div className="bp-table-scroll">
          <table className="bp-native-table">
            <thead>
              <tr>
                {headers.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {row.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p>No matching records.</p>}
        </div>
      </Panel>
      <Panel
        title="Reports and downloads"
        subtitle="Export requests are recorded in branch history; download current API data from History."
      >
        <div className="bp-table-scroll">
          <table className="bp-native-table">
            <thead>
              <tr>
                <th>Report</th>
                <th>Rows</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {types.map((report) => (
                <tr key={report}>
                  <td>{report}</td>
                  <td>
                    {report === 'Inventory'
                      ? stocks.length
                      : report === 'Low stock'
                        ? stocks.filter((s) => s.quantity <= s.threshold).length
                        : entries.filter((entry) =>
                            report === 'Movement'
                              ? entry.kind === 'Count'
                              : ['Damage', 'Expiry', 'Near expiry'].includes(entry.kind),
                          ).length}
                  </td>
                  <td>Available from current records</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </PageFrame>
  )
}
