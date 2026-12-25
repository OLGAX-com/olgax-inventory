import type { ManagerSopDeduction } from '../../types/warehouseTypes'

const pills: Record<ManagerSopDeduction['status'], { style: string; label: string }> = {
  'Verified & Restored': { style: 'approved', label: 'Restored' },
  'Restoration Requested': { style: 'blue', label: 'Pending Sign-off' },
  Warning: { style: 'warning', label: 'Warning' },
  'Pending Action': { style: 'error', label: 'Critical' },
}

export function FindingPill({ status }: { status: ManagerSopDeduction['status'] }) {
  const { style, label } = pills[status]
  return <span className={`wm-status-pill wm-status-pill--${style}`}>{label}</span>
}
