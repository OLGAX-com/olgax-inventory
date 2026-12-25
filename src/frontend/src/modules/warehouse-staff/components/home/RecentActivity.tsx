import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { StatusPill } from '../StatusPill'
import { activityColours } from '../statusColours'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

export function RecentActivity() {
  const { activities, isRealMode } = useWarehouseStaff()
  return (
    <WarehouseStaffPanel
      title="Recent warehouse activity"
      description={
        isRealMode
          ? 'Live scans, movements and exception records'
          : 'Latest sample scans, movements and exception records'
      }
    >
      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>PRODUCT / REFERENCE</th>
              <th>ACTIVITY</th>
              <th>{isRealMode ? 'RECORDED AT' : 'QUANTITY'}</th>
              <th>LOCATION</th>
              <th>STATUS</th>
            </tr>
          </thead>
          <tbody>
            {!activities.length && (
              <tr>
                <td colSpan={5}>No activity recorded.</td>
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
                <td>{isRealMode ? activity.time : activity.qty + ' units'}</td>
                <td>{activity.location}</td>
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
