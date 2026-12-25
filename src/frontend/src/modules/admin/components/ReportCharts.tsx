import { DashboardPanel, SummaryMeter } from '../../../components/dashboard/DashboardUI'
import type { AdminReport } from '../types/reportTypes'

export function ReportCharts({ report }: { report: AdminReport }) {
  const max = Math.max(
    100,
    Math.ceil(Math.max(0, ...report.trend.flatMap((row) => [row.stockIn, row.stockOut])) / 25) * 25,
  )
  const lowMax = Math.max(1, ...report.lowStock.map((row) => row.items))
  return (
    <div className="av-report-charts">
      <DashboardPanel
        title="Inventory movement trends"
        subtitle="Stock movement counts · illustrative data"
        className="av-report-movement"
      >
        <div className="av-report-legend">
          <span>Movements</span>
          <span>● Stock In</span>
          <span>● Stock Out</span>
        </div>
        <div className="av-report-plot" aria-hidden="true">
          {[100, 75, 50, 25, 0].map((percent) => (
            <div className="av-report-grid-line" key={percent} style={{ top: `${100 - percent}%` }}>
              <span>{(max * percent) / 100}</span>
            </div>
          ))}
          <div
            className="av-report-bar-groups"
            style={{ gridTemplateColumns: `repeat(${report.trend.length}, minmax(0, 1fr))` }}
          >
            {report.trend.map((row) => (
              <div key={row.start} className="av-report-bar-group">
                <div
                  className="av-report-bar av-report-bar--in"
                  style={{ height: `${(row.stockIn / max) * 100}%` }}
                  title={`${row.label}: ${row.stockIn} stock in`}
                />
                <div
                  className="av-report-bar av-report-bar--out"
                  style={{ height: `${(row.stockOut / max) * 100}%` }}
                  title={`${row.label}: ${row.stockOut} stock out`}
                />
                <span>{row.label}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="av-report-chart-note">Example counts; replace with recorded inventory data</p>
        <div className="av-dashboard-sr-only">
          <table>
            <caption>Fictional movement totals by reporting interval</caption>
            <thead>
              <tr>
                <th>Interval</th>
                <th>Start</th>
                <th>End</th>
                <th>Stock In</th>
                <th>Stock Out</th>
              </tr>
            </thead>
            <tbody>
              {report.trend.map((row) => (
                <tr key={row.start}>
                  <th scope="row">{row.label}</th>
                  <td>{row.start}</td>
                  <td>{row.end}</td>
                  <td>{row.stockIn}</td>
                  <td>{row.stockOut}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DashboardPanel>
      <DashboardPanel
        title="Low-stock by location"
        subtitle={`${report.kpis.lowStock} sample low-stock items · ${report.lowStock.length} sampled locations`}
        className="av-report-low-stock"
      >
        <div className="av-report-low-stock-list">
          {report.lowStock.map((row, index) => (
            <SummaryMeter
              key={row.id}
              label={row.name}
              value={row.items}
              max={lowMax}
              displayValue={`${row.items} items`}
              tone={index === 0 ? 'warning' : 'teal'}
            />
          ))}
        </div>
        <p className="av-report-chart-note">
          Fictional counts · storage grouped under its parent branch
        </p>
      </DashboardPanel>
    </div>
  )
}
