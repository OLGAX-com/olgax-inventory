import { exportKpiReportCsv, exportKpiReportPdf } from '../../kpi/kpiService'
import type { KpiDashboardResponse, KpiOperationalInputs, KpiReportType } from '../../kpi/kpiTypes'

export function KpiReportDownloads({
  availableReports,
  dashboard,
  inputs,
}: {
  availableReports: { value: KpiReportType; label: string }[]
  dashboard: KpiDashboardResponse
  inputs: KpiOperationalInputs | undefined
}) {
  return (
    <section className="wm-card">
      <div>
        <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Downloadable KPI Reports</h3>
        <p>Export executive PDF or raw CSV files across available warehouse KPI report domains.</p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {availableReports.map((rep) => (
          <div
            key={rep.value}
            className="wm-inline-review-card"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <strong style={{ fontSize: '13px' }}>{rep.label}</strong>
              <small className="wm-d-block wm-td-muted">{dashboard.warehouseName}</small>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="wm-btn wm-btn--outline wm-btn--xs"
                onClick={() =>
                  exportKpiReportCsv(
                    rep.value,
                    dashboard.metrics,
                    dashboard.trends,
                    inputs,
                    dashboard.warehouseName,
                  )
                }
              >
                CSV
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary wm-btn--xs"
                onClick={() =>
                  exportKpiReportPdf(
                    rep.value,
                    dashboard.metrics,
                    dashboard.overallScore,
                    dashboard.warehouseName,
                  )
                }
              >
                PDF
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
