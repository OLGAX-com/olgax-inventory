import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { RelocationTask } from '../../types/warehouseStaffTypes'
import { StatusPill } from '../StatusPill'
import { relocationColours } from '../statusColours'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

type Props = { onConfirm: (task: RelocationTask) => Promise<void> }

export function RelocationTasks({ onConfirm }: Props) {
  const { relocationTasks } = useWarehouseStaff()
  const openMoves = relocationTasks.filter((task) => task.status !== 'Completed').length
  return (
    <WarehouseStaffPanel
      title="Location change instructions"
      description="Active movement directives from the Warehouse Manager"
      extra={<span className="ws-pill ws-pill--amber">{openMoves} active tasks</span>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {!relocationTasks.length && <p>No assigned relocations.</p>}
        {relocationTasks.map((task) => (
          <article
            key={task.id}
            className={`ws-relocation-card ${task.status === 'Completed' ? 'completed' : ''}`}
          >
            <div
              className="ws-priority-bar"
              style={{
                backgroundColor:
                  task.priorityTone === 'blue' ? 'var(--ws-primary)' : 'var(--ws-amber)',
              }}
            />

            <div className="ws-relocation-info">
              <strong>{task.title}</strong>
              <p>
                Current: {task.sourceLocation} · Destination: {task.destLocation} · {task.qty} units
                (Batch: {task.batch})
              </p>
              <small style={{ color: 'var(--ws-muted)' }}>Reference Directive ID: {task.id}</small>
            </div>

            <div className="ws-relocation-actions">
              <StatusPill colour={relocationColours[task.status]}>{task.status}</StatusPill>

              <button
                type="button"
                className={task.status === 'Completed' ? 'ws-btn-secondary' : 'ws-btn-primary'}
                style={{ minHeight: '38px', fontSize: '12px' }}
                onClick={() => void onConfirm(task)}
                disabled={task.status === 'Completed'}
              >
                {task.status === 'Completed'
                  ? '✓ Move Confirmed'
                  : `✓ Confirm Moved to ${task.destLocation.split('/').pop()?.trim() || 'Bin'}`}
              </button>
            </div>
          </article>
        ))}
      </div>
    </WarehouseStaffPanel>
  )
}
