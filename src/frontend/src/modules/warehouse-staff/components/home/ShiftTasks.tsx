import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseTask } from '../../types/warehouseStaffTypes'
import { StatusPill } from '../StatusPill'
import { taskColours } from '../statusColours'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

type Props = { onSelect: (task: WarehouseTask) => void; onScan: () => void }

export function ShiftTasks({ onSelect, onScan }: Props) {
  const { tasks, isRealMode } = useWarehouseStaff()
  return (
    <WarehouseStaffPanel
      title={isRealMode ? 'Shift tasks' : 'My warehouse tasks'}
      description={isRealMode ? 'Shared warehouse duties' : 'Assigned work for your current shift'}
      extra={
        <button type="button" className="ws-pill ws-pill--blue ws-pending-tasks" onClick={onScan}>
          {tasks.filter((t) => t.status !== 'Completed').length} Pending
        </button>
      }
    >
      <div className="ws-task-list">
        {!tasks.length && <p>No shift tasks to display.</p>}
        {tasks.map((task) => (
          <button
            type="button"
            className="ws-task-item"
            key={task.id}
            onClick={() => onSelect(task)}
            title="Click to view task details or toggle status"
          >
            <div className="ws-task-info">
              <span
                className="ws-task-dot"
                style={{
                  backgroundColor: `var(--ws-${task.tone === 'blue' ? 'primary' : task.tone})`,
                }}
              />
              <div className="ws-task-text">
                <strong>{task.title}</strong>
                <small>{task.detail}</small>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <StatusPill colour={taskColours[task.status]}>{task.status}</StatusPill>
            </div>
          </button>
        ))}
      </div>
    </WarehouseStaffPanel>
  )
}
