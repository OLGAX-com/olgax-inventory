import { demoMovements } from '../../data/demo/work'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { StatusPill } from '../StatusPill'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

export function MovementTable() {
  const { relocationTasks, isRealMode } = useWarehouseStaff()
  return (
    <WarehouseStaffPanel
      title="Recent product movements"
      description={
        isRealMode
          ? 'Your assigned moves and their current status'
          : 'Historical relocation records confirmed by warehouse staff'
      }
    >
      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>PRODUCT / REFERENCE</th>
              <th>MOVEMENT</th>
              <th>QUANTITY</th>
              <th>STATUS</th>
            </tr>
          </thead>
          <tbody>
            {isRealMode ? (
              relocationTasks.length > 0 ? (
                relocationTasks.map((task) => (
                  <tr key={task.id}>
                    <td>
                      <strong>
                        {task.sku} · {task.product}
                      </strong>
                    </td>
                    <td>
                      {task.sourceLocation} → {task.destLocation}
                    </td>
                    <td>{task.qty} units</td>
                    <td>
                      <StatusPill colour={task.status === 'Completed' ? 'green' : 'amber'}>
                        {task.status === 'Completed' ? 'Confirmed' : task.status}
                      </StatusPill>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={4}
                    style={{ textAlign: 'center', color: 'var(--ws-muted)', padding: '16px' }}
                  >
                    No recent location movements recorded yet.
                  </td>
                </tr>
              )
            ) : (
              demoMovements.map((move) => (
                <tr key={move.product}>
                  <td>
                    <strong>{move.product}</strong>
                  </td>
                  <td>{move.movement}</td>
                  <td>{move.quantity}</td>
                  <td>
                    <StatusPill colour="green">Confirmed</StatusPill>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </WarehouseStaffPanel>
  )
}
