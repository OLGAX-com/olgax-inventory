import {
  AssignedTasks,
  PriorityBanner,
  QuickActions,
  RecentStockActivity,
  TaskButton,
} from '../components/HomeSections'
import { StaffMetrics, StaffTitle } from '../components/StaffUI'
import { scanTaskId } from '../data/demo/workspace'
import { useStaff } from '../data/staffStore'
import type { StaffPage, StaffTask } from '../types/staffTypes'

export function Home({ navigate }: { navigate: (page: StaffPage) => void }) {
  const { tasks, activities, changeTask } = useStaff()
  // Two more sample tasks are counted on the card but are not in the list.
  const pending = tasks.filter((task) => task.status !== 'Completed').length + 2

  function openTask(task: StaffTask) {
    if (task.status === 'Completed') changeTask(task.id)
    else navigate(task.id === scanTaskId ? 'scan' : 'exceptions')
  }

  return (
    <>
      <StaffTitle
        eyebrow="home"
        title="Good morning, Nimal!"
        description="Here is your branch work overview for today."
      />
      <PriorityBanner onStart={() => navigate('scan')} />
      <StaffMetrics
        cards={[
          { title: 'ITEMS SCANNED', value: '48', detail: "Today's processed items" },
          { title: 'STOCK UPDATES', value: '16', detail: 'Inventory adjustments' },
          {
            title: 'TASKS PENDING',
            value: String(pending).padStart(2, '0'),
            detail: 'Assigned branch tasks',
          },
          { title: 'ISSUES REPORTED', value: '03', detail: 'Damage / expiry reports' },
        ]}
      />
      <div className="bs-grid bs-home-cols">
        <AssignedTasks>
          {tasks.map((task) => (
            <TaskButton key={task.id} task={task} onClick={() => openTask(task)} />
          ))}
        </AssignedTasks>
        <QuickActions navigate={navigate} />
      </div>
      <RecentStockActivity activities={activities} />
    </>
  )
}
