import type { WarehouseSopFinding } from '../../types/warehouseStaffTypes'

/** The windows that a row in the SOP lists can open. The page shows them. */
export type FindingActions = {
  onSubmitEvidence: (finding: WarehouseSopFinding) => void
  onViewRecord: (finding: WarehouseSopFinding) => void
}
