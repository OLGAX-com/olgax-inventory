import { formatKpiValue } from '../../../warehouse/kpi/kpiCalculator'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { KpiComputedMetric } from '../../../warehouse/kpi/kpiTypes'
import { DetailRow } from '../DetailRow'
import { WarehouseConfirmModal } from '../WarehouseStaffPopups'
import { statusPillMeta } from './staffKpi'

type Props = { metric: KpiComputedMetric; onClose: () => void }

export function KpiDetailsModal({ metric, onClose }: Props) {
  const { profile } = useWarehouseStaff()
  const { definition } = metric
  return (
    <WarehouseConfirmModal
      title={definition.name}
      badgeText="SHIFT KPI DETAIL"
      description={definition.formulaText}
      summaryTitle="CURRENT PERIOD BREAKDOWN"
      summaryBadge={statusPillMeta[metric.status].label}
      details={
        <>
          <DetailRow label="Current Value">
            {formatKpiValue(metric.currentValue, definition.unit)}
          </DetailRow>
          <DetailRow label="Configured Target">
            {formatKpiValue(definition.targetValue, definition.unit)}
          </DetailRow>
          <DetailRow label="Previous Period">
            {formatKpiValue(definition.previousValue, definition.unit)}
          </DetailRow>
          <DetailRow label="Achievement %">
            {metric.achievementPct === null ? '—' : `${metric.achievementPct.toFixed(1)}%`}
          </DetailRow>
          <DetailRow label="Assigned Zone">{profile.assignedZones}</DetailRow>
          <DetailRow label="Last Updated">{definition.lastUpdated}</DetailRow>
        </>
      }
      backLabel="Back to Floor KPIs"
      onClose={onClose}
      tone={metric.status === 'critical' ? 'amber' : 'blue'}
    />
  )
}
