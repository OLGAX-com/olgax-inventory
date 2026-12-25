import { useWarehouse } from '../../data/warehouseStore'

export function ReportDownloads({
  handleExportPdf,
  displaySnapshots,
  handleExportCsv,
}: {
  handleExportPdf: (titleLabel: string) => void
  displaySnapshots: {
    name: string
    period: string
    type: string
    updated: string
    status: string
  }[]
  handleExportCsv: (filename: string, type?: string) => void
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Reports and downloads</h3>
          <p>Recent report snapshots and export-ready summaries</p>
        </div>
        <button
          type="button"
          className="wm-btn wm-btn--primary wm-btn--sm"
          onClick={() => handleExportPdf('Generated-Warehouse-Snapshot.pdf')}
        >
          Generate report
        </button>
      </div>

      <div className="wm-table-wrap">
        <table className="wm-table">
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
            {isRealMode && displaySnapshots.length === 0 && (
              <tr>
                <td className="wm-empty-cell" colSpan={6}>
                  No report snapshots match this view.
                </td>
              </tr>
            )}
            {displaySnapshots.map((rep) => (
              <tr key={rep.name}>
                <td>
                  <strong>{rep.name}</strong>
                </td>
                <td className="wm-td-muted">{rep.period}</td>
                <td className="wm-td-muted">{rep.type}</td>
                <td className="wm-td-muted">{rep.updated}</td>
                <td>
                  <span className="wm-status-pill wm-status-pill--approved">{rep.status}</span>
                </td>
                <td>
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline wm-btn--xs"
                    onClick={() =>
                      handleExportCsv(
                        `${rep.name.toLowerCase().replace(/\s+/g, '-')}.csv`,
                        rep.type,
                      )
                    }
                  >
                    Download
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
