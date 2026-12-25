import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'

export function ReportControls({
  period,
  setPeriod,
  reportType,
  setReportType,
  category,
  setCategory,
  categoryOptions,
  handleExportCsv,
  handleExportPdf,
}: {
  period: string
  setPeriod: Dispatch<SetStateAction<string>>
  reportType: string
  setReportType: Dispatch<SetStateAction<string>>
  category: string
  setCategory: Dispatch<SetStateAction<string>>
  categoryOptions: string[]
  handleExportCsv: (filename: string, type?: string) => void
  handleExportPdf: (titleLabel: string) => void
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card" style={{ padding: '16px 20px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'end',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div className="wm-filter-grid" style={{ flex: 1, minWidth: '280px' }}>
          <div className="wm-filter-field">
            <label>REPORTING PERIOD</label>
            <select
              className="wm-select"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              {isRealMode ? (
                <>
                  <option value="Last 30 days">Last 30 days</option>
                  <option value="Last 7 days">Last 7 days</option>
                </>
              ) : (
                <>
                  <option value="01 Oct – 20 Oct 2026">01 Oct – 20 Oct 2026</option>
                  <option value="01 Sep – 30 Sep 2026">01 Sep – 30 Sep 2026</option>
                </>
              )}
            </select>
          </div>
          <div className="wm-filter-field">
            <label>Report Type</label>
            <select
              className="wm-select"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              <option value="All report types">All report types</option>
              <option value="Stock level">Stock level</option>
              <option value="Movement">Movement</option>
            </select>
          </div>
          <div className="wm-filter-field">
            <label>Category</label>
            <select
              className="wm-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            onClick={() => handleExportCsv('Central-Warehouse-Report.csv')}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => handleExportPdf('Central-Warehouse-Executive.pdf')}
          >
            Export PDF
          </button>
        </div>
      </div>
    </section>
  )
}
