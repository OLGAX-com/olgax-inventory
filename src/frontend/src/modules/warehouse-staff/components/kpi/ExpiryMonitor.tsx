import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { StatusPill } from '../StatusPill'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { reportedBatches, storedBatches } from './staffKpi'

export function ExpiryMonitor({ sourceAvailable }: { sourceAvailable: boolean }) {
  const { exceptions, products, isRealMode } = useWarehouseStaff()
  const reported = reportedBatches(exceptions)
  const items = isRealMode || reported.length > 0 ? reported : storedBatches(products)
  return (
    <WarehouseStaffPanel
      title="6. Expired & Near-Expiry Shelf Monitor"
      description="Batch watch inside Cold & Dry bays"
    >
      {isRealMode && !sourceAvailable ? (
        <div className="ws-info-box">
          <span>ℹ</span>
          <div>
            <strong>Batch Expiry Source Pending</strong>
            <p>
              Live shelf expiry batch telemetry will appear once inventory batch tables are
              connected.
            </p>
          </div>
        </div>
      ) : (
        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>SKU / Product</th>
                <th>Batch</th>
                <th>Flag / Expiry</th>
                <th>Qty</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.key}>
                  <td>
                    <strong>{item.sku}</strong> · {item.name}
                  </td>
                  <td>{item.batch}</td>
                  <td>
                    <StatusPill colour={item.colour}>{item.status}</StatusPill>
                  </td>
                  <td>{item.quantity} units</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WarehouseStaffPanel>
  )
}
