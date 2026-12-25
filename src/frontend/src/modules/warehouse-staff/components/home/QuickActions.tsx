import { PortalIcon } from '../../../shared/navigation/PortalIcon'
import type { WarehouseStaffPage } from '../../types/warehouseStaffTypes'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

const quickActions = [
  {
    page: 'scan',
    icon: 'scan',
    title: 'Scan Product',
    detail: 'Scan inbound or stored product',
  },
  {
    page: 'exceptions',
    icon: 'exceptions',
    title: 'Report an Exception',
    detail: 'Flag damage, expiry or missing stock',
  },
  {
    page: 'sop',
    icon: 'requests',
    title: 'SOP Audits & Checklists',
    detail: 'Review scorecards and submit evidence',
  },
  {
    page: 'locations',
    icon: 'inventory',
    title: 'View My Tasks',
    detail: 'Check pending relocation tasks',
  },
] as const

export function QuickActions({ navigate }: { navigate: (page: WarehouseStaffPage) => void }) {
  return (
    <WarehouseStaffPanel title="Quick actions" description="Common warehouse operations">
      <div className="ws-action-list">
        {quickActions.map(({ page, icon, title, detail }) => (
          <button key={page} type="button" className="ws-action-btn" onClick={() => navigate(page)}>
            <div
              className="ws-action-icon-wrap"
              style={
                page === 'exceptions'
                  ? { background: 'var(--ws-red-light)', color: 'var(--ws-red)' }
                  : { background: 'var(--ws-tint)', color: 'var(--ws-primary)' }
              }
            >
              <PortalIcon name={icon} />
            </div>
            <div className="ws-action-text">
              <strong>{title}</strong>
              <small>{detail}</small>
            </div>
            <span className="ws-action-arrow">›</span>
          </button>
        ))}
      </div>
    </WarehouseStaffPanel>
  )
}
