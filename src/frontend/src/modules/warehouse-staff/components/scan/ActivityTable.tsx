import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { StatusPill } from '../StatusPill'
import { activityColours } from '../statusColours'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

export function ActivityTable() {
  const { activities, isRealMode } = useWarehouseStaff()
  return (
    <WarehouseStaffPanel
      title={isRealMode ? 'Warehouse activity' : 'Recent warehouse scans & movements'}
      description={
        isRealMode ? 'Your recent activity' : 'Latest scanned items at Central Warehouse'
      }
    >
      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>{isRealMode ? 'DETAIL / REFERENCE' : 'PRODUCT / SKU'}</th>
              <th>{isRealMode ? 'ACTIVITY' : 'SCAN TYPE'}</th>
              {!isRealMode && <th>QUANTITY</th>}
              <th>LOCATION</th>
              <th>TIME</th>
              <th>STATUS</th>
            </tr>
          </thead>
          <tbody>
            {!activities.length && (
              <tr>
                <td colSpan={isRealMode ? 5 : 6}>No recorded movements.</td>
              </tr>
            )}
            {activities.map((activity) => (
              <tr key={activity.id}>
                <td>
                  <strong>
                    {activity.product} · {activity.sku}
                  </strong>
                </td>
                <td>{activity.action}</td>
                {!isRealMode && <td>{activity.qty} units</td>}
                <td>{activity.location}</td>
                <td>{activity.time}</td>
                <td>
                  <StatusPill colour={activityColours[activity.status]}>
                    {activity.status}
                  </StatusPill>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WarehouseStaffPanel>
  )
}
