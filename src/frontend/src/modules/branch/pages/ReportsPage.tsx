import { useState } from 'react'
import { downloadCsv } from '../../../utils/csv'
import { showBranchPopup } from '../components/branchPopupEvents'
import { CategoryShare } from '../components/reports/CategoryShare'
import { BranchTable, PageFrame, Panel } from '../components/ui/BranchUI'
import { useBranchDemo } from '../data/branchDemoStore'
import {
  demoCategoryShares,
  demoHighlights,
  demoMovement,
  demoMovementScale,
  demoPeriods,
  demoReportCards,
  demoReportCategories,
  demoReports,
  demoReportTypes,
} from '../data/demo/reports'

const allTypes = 'All report types'
const allCategories = 'All categories'

function downloadReport(filename: string, rows: (string | number)[][]) {
  downloadCsv(filename, rows)
  showBranchPopup({ kind: 'report', filename })
}

export function ReportsPage() {
  const { requests } = useBranchDemo()
  const [type, setType] = useState(allTypes)
  const [category, setCategory] = useState(allCategories)
  const [printing, setPrinting] = useState(false)
  const reports = demoReports.filter(
    (report) =>
      (type === allTypes || report.type === type) &&
      (category === allCategories || report.name.toLowerCase().includes(category.toLowerCase())),
  )
  const exportList = () => {
    setPrinting(false)
    downloadReport('aurevix-branch-reports-demo.csv', [
      ['Report', 'Period', 'Type', 'Last updated'],
      ...reports.map((report) => [report.name, report.period, report.type, report.updated]),
    ])
  }
  const exportOne = (report: (typeof demoReports)[number]) => {
    setPrinting(false)
    downloadReport(`${report.name.toLowerCase().replaceAll(' ', '-')}.csv`, [
      ['Report', report.name],
      ['Period', report.period],
      ['Type', report.type],
      ['Branch', 'Moratuwa'],
      ['Requests recorded', requests.length],
    ])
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
          <select aria-label="Reporting period">
            {demoPeriods.map((period) => (
              <option key={period}>{period}</option>
            ))}
          </select>
        </label>
        <select
          value={type}
          onChange={(event) => setType(event.target.value)}
          aria-label="Report type"
        >
          {[allTypes, ...demoReportTypes].map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label="Report category"
        >
          {[allCategories, ...demoReportCategories].map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <div className="bp-actions-right">
          <button className="bp-secondary" onClick={exportList}>
            Export CSV
          </button>
          <button
            className="bp-primary"
            onClick={() => {
              setPrinting(true)
              window.print()
            }}
          >
            Export PDF
          </button>
        </div>
      </div>
      <div className="bp-stats bp-stats--four">
        {demoReportCards.map((card) => (
          <article className="bp-stat" key={card.label}>
            <span>{card.label}</span>
            <strong>{card.value}</strong>
            <small className={`bp-color-${card.tone}`}>{card.note}</small>
          </article>
        ))}
      </div>
      <div className="bp-report-charts">
        <MovementChart />
        <Panel title="Stock by category" subtitle="Distribution of inventory value">
          {demoCategoryShares.map(({ name, share, tone }) => (
            <CategoryShare key={name} name={name} label={`${share}%`} share={share} tone={tone} />
          ))}
        </Panel>
      </div>
      <Panel title="Report highlights" subtitle="Actionable insights for Moratuwa Branch">
        <div className="bp-stats bp-stats--three">
          {demoHighlights.map((highlight) => (
            <article className="bp-highlight-card" key={highlight.label}>
              <small>{highlight.label}</small>
              <strong className={`bp-color-${highlight.tone}`}>{highlight.value}</strong>
              <span>{highlight.note}</span>
            </article>
          ))}
        </div>
      </Panel>
      <Panel
        title="Reports and downloads"
        subtitle="Recent report snapshots and export-ready summaries"
        action={
          <button className="bp-primary bp-small" onClick={exportList}>
            Generate report
          </button>
        }
      >
        <div className="bp-table-scroll">
          <BranchTable
            columns={['REPORT NAME', 'PERIOD', 'TYPE', 'LAST UPDATED', 'STATUS', 'ACTION']}
          >
            {reports.map((report) => (
              <tr key={report.name}>
                <td>
                  <b>{report.name}</b>
                </td>
                <td>{report.period}</td>
                <td>{report.type}</td>
                <td>{report.updated}</td>
                <td>
                  <span className="bp-status bp-status--approved">Ready</span>
                </td>
                <td>
                  <button className="bp-secondary bp-small" onClick={() => exportOne(report)}>
                    Download
                  </button>
                </td>
              </tr>
            ))}
          </BranchTable>
        </div>
      </Panel>
      <p className="bp-info" role="status">
        ⓘ{' '}
        {printing
          ? 'Use the browser print dialog to save this report as a PDF.'
          : 'Sample data for UI review. Figures, downloads and filters are illustrative and require backend integration.'}
      </p>
    </PageFrame>
  )
}

function MovementChart() {
  const height = (units: number) => `${(units / demoMovementScale) * 100}%`
  return (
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
        {demoMovement.map(({ day, inbound, outbound }) => (
          <div className="bp-bar-group" key={day}>
            <div className="bp-bars">
              <div
                className="bp-bar bp-bar-in"
                style={{ height: height(inbound) }}
                title={`${day}: ${inbound} inbound units`}
              />
              <div
                className="bp-bar bp-bar-out"
                style={{ height: height(outbound) }}
                title={`${day}: ${outbound} outbound units`}
              />
            </div>
            <small>{day}</small>
          </div>
        ))}
      </div>
    </Panel>
  )
}
