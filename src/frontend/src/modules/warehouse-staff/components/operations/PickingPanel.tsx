import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { PickingTaskCard } from './PickingTaskCard'

export function PickingPanel() {
  const { live, refreshStaffWarehouse } = useWarehouseStaff()
  if (!live) return null
  return (
    <WarehouseStaffPanel
      title="My picking & packing"
      description="Assigned request lines · Quantities are cumulative"
      extra={
        <button
          type="button"
          className="ws-btn-secondary"
          onClick={() => void refreshStaffWarehouse()}
        >
          Refresh
        </button>
      }
    >
      {!live.pickingTasks.length && <p>No picking tasks assigned.</p>}
      {live.pickingTasks.map((task) => (
        <PickingTaskCard key={task.id + task.status + task.pickedQty} task={task} live={live} />
      ))}
    </WarehouseStaffPanel>
  )
}
