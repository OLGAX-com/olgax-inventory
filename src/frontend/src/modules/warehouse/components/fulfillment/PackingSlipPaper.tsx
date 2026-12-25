import { useWarehouse } from '../../data/warehouseStore'
import type { PickingTask } from '../../types/warehouseTypes'
import { WarehouseIcon } from '../WarehouseIcons'

export function PackingSlipPaper({ packingSlipTask }: { packingSlipTask: PickingTask }) {
  const { isRealMode, requests } = useWarehouse()

  return (
    <div className="wm-packing-slip-paper">
      <div className="wm-slip-header">
        <div>
          <h2>AUREVIX LOGISTICS & WAREHOUSING</h2>
          <small>
            {isRealMode
              ? 'CENTRAL WAREHOUSE (WH_001)'
              : 'CENTRAL WAREHOUSE FACILITY (WH_001) · WELLAWATHTHA, COLOMBO'}
          </small>
        </div>
        <div className="wm-slip-meta">
          <strong className="wm-slip-id">
            {packingSlipTask.packingSlipId || packingSlipTask.id}
          </strong>
          <span>DATE: {new Date().toLocaleDateString()}</span>
        </div>
      </div>

      <div className="wm-slip-dest-grid">
        <div>
          <span className="wm-slip-label">DESTINATION BRANCH:</span>
          <strong>
            {packingSlipTask.branchCode} — {packingSlipTask.branchName}
          </strong>
          <span>
            {isRealMode
              ? requests.find((r) => r.id === packingSlipTask.requestId)?.destinationBay
              : 'Staging Bay: Dispatch Bay 02 · Route #04'}
          </span>
        </div>
        <div>
          <span className="wm-slip-label">REQUISITION REF:</span>
          <strong>{packingSlipTask.requestId}</strong>
          <span>Picking List: {packingSlipTask.id}</span>
        </div>
        <div>
          <span className="wm-slip-label">HANDLED BY:</span>
          <strong>{packingSlipTask.assignedStaff}</strong>
          <span>Warehouse Dispatch Operations</span>
        </div>
      </div>

      {/* Items Table */}
      <table className="wm-slip-table">
        <thead>
          <tr>
            <th>Item Description</th>
            <th>SKU</th>
            <th>Batch #</th>
            <th>Expiry Date</th>
            <th>Bin Location</th>
            <th>Packed Qty</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <strong>{packingSlipTask.productName}</strong>
            </td>
            <td>{packingSlipTask.sku}</td>
            <td>{packingSlipTask.batchNumber}</td>
            <td>
              {packingSlipTask.expiryDate || '—'}
              {!isRealMode && ' (FEFO ✓)'}
            </td>
            <td>{packingSlipTask.storageLocation}</td>
            <td>
              <strong>{packingSlipTask.approvedQty} Units</strong>
            </td>
          </tr>
        </tbody>
      </table>

      <div className="wm-slip-foot">
        {!isRealMode && (
          <div className="wm-slip-qr-box">
            <WarehouseIcon name="qr" size={54} />
            <small>Scan for Digital Consignment Trail</small>
          </div>
        )}
        <div className="wm-slip-signatures">
          <div className="wm-slip-sig-line">
            <span>
              {isRealMode ? 'Assigned to' : 'Picked by'}: {packingSlipTask.assignedStaff || '—'}
            </span>
          </div>
          <div className="wm-slip-sig-line">
            <span>
              {isRealMode ? 'Packing signature' : 'Packed by: Nimal Perera (Quality Lead)'}
            </span>
          </div>
          <div className="wm-slip-sig-line">
            <span>
              {isRealMode
                ? 'Authorization signature'
                : 'Authorized by: Sahiru Sheyan (Warehouse Manager)'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
