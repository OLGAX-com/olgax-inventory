import {
  AssignedTasks,
  PriorityBanner,
  QuickActions,
  RecentStockActivity,
  TaskButton,
} from '../../branch-staff/components/HomeSections'
import { StaffMetrics, StaffTitle } from '../../branch-staff/components/StaffUI'
import type { StaffPage } from '../../branch-staff/types/staffTypes'
import type { RealSession } from '../../../services/auth'
import { isException, isToday } from '../services/branchRules'
import { staffActivities } from '../services/branchViews'
import type { SaveBranchRecord, Workspace } from './branchApi'

export function RealStaffHome({
  data,
  user,
  navigate,
  save,
}: {
  data: Workspace
  user: RealSession['user']
  navigate: (page: StaffPage) => void
  save: SaveBranchRecord
}) {
  const doneToday = data.entries.filter(
    (entry) => entry.actorId === user.id && isToday(entry.createdUtc),
  )
  const countOf = (kind: string) => doneToday.filter((entry) => entry.kind === kind).length
  const tasks = data.entries.filter(
    (entry) => entry.kind === 'Task' && entry.recipientId === user.id,
  )
  const pending = tasks.filter((task) => task.status !== 'Completed').length
  return (
    <>
      <StaffTitle
        eyebrow="home"
        title={'Welcome, ' + (data.member.fullName ?? user.username)}
        description="Here is your branch work overview for today."
        branch={data.member.name}
      />
      <PriorityBanner onStart={() => navigate('scan')} />
      <StaffMetrics
        cards={[
          {
            title: 'ITEMS SCANNED',
            value: String(countOf('Scan')),
            detail: "Today's processed items",
          },
          {
            title: 'STOCK UPDATES',
            value: String(countOf('Count')),
            detail: 'Inventory adjustments',
          },
          {
            title: 'TASKS PENDING',
            value: String(pending).padStart(2, '0'),
            detail: 'Assigned branch tasks',
          },
          {
            title: 'ISSUES REPORTED',
            value: String(doneToday.filter(isException).length),
            detail: 'Damage / expiry reports',
          },
        ]}
      />
      <div className="bs-grid bs-home-cols">
        <AssignedTasks>
          {tasks.map((task) => (
            <TaskButton
              key={task.id}
              task={{
                id: task.id,
                title: task.note,
                detail: new Date(task.createdUtc).toLocaleDateString(),
                status: task.status,
                tone: 'blue',
              }}
              hint={task.status === 'Completed' ? undefined : 'Mark completed'}
              disabled={task.status === 'Completed'}
              onClick={() => void save('entries/' + task.id, 'PATCH', { status: 'Completed' })}
            />
          ))}
          {!tasks.length && <p>No assigned tasks.</p>}
        </AssignedTasks>
        <QuickActions navigate={navigate} />
      </div>
      <RecentStockActivity activities={staffActivities(data)} empty="No stock activity yet." />
    </>
  )
}
