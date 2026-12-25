import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { ManagerInstruction } from '../../types/warehouseStaffTypes'
import { StatusPill } from '../StatusPill'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

type Props = { onAcknowledge: (instruction: ManagerInstruction) => Promise<void> }

const needsRemoval = ({ tag }: ManagerInstruction) =>
  tag.includes('Return') || tag.includes('Dispose')

export function ManagerInstructions({ onAcknowledge }: Props) {
  const { managerInstructions, isRealMode } = useWarehouseStaff()
  const waiting = managerInstructions.filter((item) => !item.acknowledged).length
  return (
    <WarehouseStaffPanel
      title="Instructions from Warehouse Manager"
      description={
        isRealMode
          ? 'Review shared warehouse instructions and acknowledge them once.'
          : 'Acknowledge your assigned tasks, then record the completed action separately.'
      }
      extra={<span className="ws-pill ws-pill--amber">{waiting} to review</span>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {!managerInstructions.length && <p>No manager instructions.</p>}
        {managerInstructions.map((instruction) => (
          <article
            key={instruction.id}
            className={`ws-instruction-card ${
              instruction.tone === 'red' ? 'ws-instruction-card--red' : 'ws-instruction-card--blue'
            }`}
          >
            <div className="ws-instruction-info">
              <strong>{instruction.title}</strong>
              <small>
                {instruction.product} · {instruction.detail}
              </small>
              <p>{instruction.note}</p>
            </div>

            <div className="ws-instruction-actions">
              <StatusPill colour={needsRemoval(instruction) ? 'red' : 'blue'}>
                {instruction.tag}
              </StatusPill>
              <button
                type="button"
                className={instruction.acknowledged ? 'ws-btn-secondary' : 'ws-btn-primary'}
                style={{ minHeight: '34px', fontSize: '12px' }}
                onClick={() => void onAcknowledge(instruction)}
                disabled={instruction.acknowledged}
              >
                {instruction.acknowledged ? '✓ Acknowledged' : instruction.actionLabel}
              </button>
            </div>
          </article>
        ))}
      </div>
    </WarehouseStaffPanel>
  )
}
