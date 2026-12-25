import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseSopFinding } from '../../types/warehouseStaffTypes'
import type { FindingActions } from './findingActions'
import { isOpenWarning } from './findingRules'

const statusStyles: Record<WarehouseSopFinding['status'], string> = {
  Critical: 'critical',
  Assigned: 'assigned',
  Warning: 'warning',
  'Awaiting admin review': 'review',
  'Verified correction': 'verified',
}

type Props = FindingActions & {
  findings: WarehouseSopFinding[]
  firstColumn: string
  emptyText: string
}

export function FindingsTable({
  findings,
  firstColumn,
  emptyText,
  onSubmitEvidence,
  onViewRecord,
}: Props) {
  return (
    <div className="ws-sop-table-wrap">
      <div className="ws-sop-table-header">
        <span className="ws-sop-col-main">{firstColumn}</span>
        <span className="ws-sop-col-dept">DEPARTMENT / ZONE</span>
        <span className="ws-sop-col-marks">MARKS</span>
        <span className="ws-sop-col-status">STATUS</span>
        <span className="ws-sop-col-action">NEXT ACTION</span>
      </div>

      <div className="ws-sop-rows-list">
        {!findings.length && <p>{emptyText}</p>}
        {findings.map((finding) => (
          <div key={finding.id} className="ws-sop-finding-row">
            <div className="ws-sop-col-main">
              <strong>{finding.title}</strong>
              <small>{finding.reference}</small>
            </div>
            <div className="ws-sop-col-dept">
              <strong>{finding.department}</strong>
              <small>{finding.zone}</small>
            </div>
            <div className="ws-sop-col-marks">
              <span className="ws-sop-points">{finding.points}</span>
            </div>
            <div className="ws-sop-col-status">
              <span
                className={`ws-sop-status-pill ws-sop-status-pill--${statusStyles[finding.status]}`}
              >
                {finding.status}
              </span>
            </div>
            <div className="ws-sop-col-action">
              <NextAction
                finding={finding}
                onSubmitEvidence={onSubmitEvidence}
                onViewRecord={onViewRecord}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function NextAction({
  finding,
  onSubmitEvidence,
  onViewRecord,
}: FindingActions & { finding: WarehouseSopFinding }) {
  const { acknowledgeSopFinding } = useWarehouseStaff()

  if (finding.status === 'Verified correction' || finding.status === 'Awaiting admin review') {
    return (
      <button
        type="button"
        className="ws-sop-action-link ws-sop-action-link--blue"
        onClick={() => onViewRecord(finding)}
      >
        {finding.status === 'Verified correction' ? 'View verification →' : 'View submission →'}
      </button>
    )
  }
  return (
    <div
      style={{
        display: 'flex',
        gap: '8px',
        alignItems: 'center',
        justifyContent: 'flex-end',
        flexWrap: 'wrap',
      }}
    >
      {isOpenWarning(finding) && (
        <button
          type="button"
          className="ws-sop-action-link ws-sop-action-link--blue"
          onClick={() => void acknowledgeSopFinding(finding.id)}
        >
          Acknowledge
        </button>
      )}
      <button
        type="button"
        className="ws-sop-action-link"
        onClick={() => onSubmitEvidence(finding)}
      >
        {finding.actionLabel || 'Fix & submit →'}
      </button>
    </div>
  )
}
