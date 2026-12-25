import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { StatusPill } from '../StatusPill'
import { exceptionColours } from '../statusColours'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

export function ExceptionHistory() {
  const { exceptions, isRealMode } = useWarehouseStaff()
  return (
    <WarehouseStaffPanel
      title="Submitted reports and Warehouse Manager decisions"
      description={
        isRealMode ? 'Your reports and review status' : 'Case history log for Central Warehouse'
      }
    >
      <div className="ws-table-container">
        <table className="ws-table">
          <thead>
            <tr>
              <th>CASE / PRODUCT</th>
              <th>TYPE</th>
              <th>BATCH</th>
              <th>QUANTITY</th>
              <th>DATE</th>
              <th>STATUS</th>
            </tr>
          </thead>
          <tbody>
            {!exceptions.length && (
              <tr>
                <td colSpan={6}>No exception reports.</td>
              </tr>
            )}
            {exceptions.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>
                    {item.id} · {item.product}
                  </strong>
                  {isRealMode && (
                    <details>
                      <summary>Case details</summary>
                      <p>{item.note}</p>
                      <p>{item.actionRequired}</p>
                    </details>
                  )}
                </td>
                <td>
                  <StatusPill
                    colour={item.type === 'Damaged' || item.type === 'Expired' ? 'red' : 'amber'}
                  >
                    {item.type}
                  </StatusPill>
                </td>
                <td>{item.batch}</td>
                <td>{item.qty} units</td>
                <td>{item.date}</td>
                <td>
                  <StatusPill colour={exceptionColours[item.status]}>{item.status}</StatusPill>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WarehouseStaffPanel>
  )
}
