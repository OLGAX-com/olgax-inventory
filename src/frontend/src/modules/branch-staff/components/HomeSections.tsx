import type { ReactNode } from 'react'
import type { StaffActivity, StaffPage, StaffTask } from '../types/staffTypes'
import { ActivityTable, StaffPanel, StaffPill } from './StaffUI'

export function PriorityBanner({ onStart }: { onStart: () => void }) {
  return (
    <div className="bs-priority">
      <div>
        <small>TODAY'S PRIORITY</small>
        <strong>Complete stock scans and review items that need attention.</strong>
      </div>
      <button className="bs-primary" onClick={onStart}>
        Start Scanning →
      </button>
    </div>
  )
}

export function AssignedTasks({ children }: { children: ReactNode }) {
  return (
    <StaffPanel title="My assigned tasks" description="Your priority actions for today">
      <div className="bs-list">{children}</div>
    </StaffPanel>
  )
}

export function TaskButton({
  task,
  hint,
  disabled = false,
  onClick,
}: {
  task: StaffTask
  hint?: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button type="button" className="bs-task" disabled={disabled} onClick={onClick}>
      <span className={`bs-task-dot bs-${task.tone}`} />
      <span>
        <strong>{task.title}</strong>
        {hint && <small>{hint}</small>}
        <small>{task.detail}</small>
      </span>
      <StaffPill status={task.status} />
    </button>
  )
}

const quickActions: { name: string; description: string; page: StaffPage; icon: string }[] = [
  { name: 'Scan Product', description: 'Scan barcode or QR code', page: 'scan', icon: '▣' },
  { name: 'Update Stock', description: 'Record quantity changes', page: 'scan', icon: '◇' },
  { name: 'Report Damage', description: 'Log damaged products', page: 'exceptions', icon: '!' },
  { name: 'Report Expiry', description: 'Flag expired products', page: 'exceptions', icon: '⌛' },
]

export function QuickActions({ navigate }: { navigate: (page: StaffPage) => void }) {
  return (
    <StaffPanel title="Quick actions" description="Common staff operations">
      <div className="bs-action-list">
        {quickActions.map(({ name, description, page, icon }) => (
          <button type="button" key={name} onClick={() => navigate(page)}>
            <i>{icon}</i>
            <span>
              <strong>{name}</strong>
              <small>{description}</small>
            </span>
            <b>›</b>
          </button>
        ))}
      </div>
    </StaffPanel>
  )
}

export function RecentStockActivity({
  activities,
  empty,
}: {
  activities: StaffActivity[]
  empty?: string
}) {
  return (
    <>
      <StaffPanel
        title="Recent stock activity"
        description="Latest operations recorded in your branch"
      >
        <ActivityTable activities={activities} rows={6} actionTitle="ACTIVITY" empty={empty} />
      </StaffPanel>
      <div className="bs-info">
        BRANCH STAFF ACCESS{' '}
        <p>
          Scan products, update stock, view requests and report damaged or expired items. Manager
          approvals are restricted.
        </p>
      </div>
    </>
  )
}
