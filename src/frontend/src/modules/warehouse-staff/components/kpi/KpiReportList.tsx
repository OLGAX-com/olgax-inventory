import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { KpiReportType } from '../../../warehouse/kpi/kpiTypes'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

type Props = {
  reports: { value: KpiReportType; label: string }[]
  disabled: boolean
  onDownload: (type: KpiReportType) => void
  onPrint: (type: KpiReportType) => void
}

export function KpiReportList({ reports, disabled, onDownload, onPrint }: Props) {
  const { profile } = useWarehouseStaff()
  return (
    <WarehouseStaffPanel
      title="Shift & Warehouse KPI Exports"
      description="Download CSV data sheets or formatted PDF executive briefings."
    >
      <div className="ws-kpi-alert-list">
        {reports.map((report) => (
          <div key={report.value} className="ws-kpi-report-row">
            <div>
              <strong>{report.label}</strong>
              <small>
                {profile.facility} · {profile.shift}
              </small>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="ws-btn-secondary ws-kpi-xs-btn"
                disabled={disabled}
                onClick={() => onDownload(report.value)}
              >
                CSV
              </button>
              <button
                type="button"
                className="ws-btn-primary ws-kpi-xs-btn"
                disabled={disabled}
                onClick={() => onPrint(report.value)}
              >
                PDF
              </button>
            </div>
          </div>
        ))}
      </div>
    </WarehouseStaffPanel>
  )
}
