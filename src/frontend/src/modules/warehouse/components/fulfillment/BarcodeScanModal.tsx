import { useWarehouse } from '../../data/warehouseStore'
import { useBarcodeScan } from './useBarcodeScan'
import { WarehouseIcon } from '../WarehouseIcons'

export function BarcodeScanModal({ scan }: { scan: ReturnType<typeof useBarcodeScan> }) {
  const { isRealMode } = useWarehouse()

  const { task } = scan
  if (!task) return null

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && scan.setTask(null)}
    >
      <div className="wm-modal-card wm-modal-card--md wm-scanner-modal">
        <button type="button" className="wm-modal-close" onClick={() => scan.setTask(null)}>
          ×
        </button>

        <div className="wm-modal-title-row">
          <div className="wm-modal-icon-badge">
            <WarehouseIcon name="barcode" size={22} />
          </div>
          <div>
            <h2>Barcode Product Scanner & FEFO Check</h2>
            <p className="wm-modal-sub">
              Picking Verification for {task.id} · {task.productName}
            </p>
          </div>
        </div>

        {/* Simulated Optical Viewfinder */}
        {isRealMode ? (
          <p>Use a keyboard scanner or enter the barcode printed on the item.</p>
        ) : (
          <div className="wm-scanner-viewfinder">
            <div className="wm-scanner-laser-line" />
            <div className="wm-scanner-target-corners" />
            <WarehouseIcon name="barcode" size={48} className="wm-scanner-watermark" />
            <span className="wm-scanner-hint-text">Position barcode within scanner frame</span>
          </div>
        )}

        {/* Product & FEFO Rule Card */}
        <div className="wm-scanner-info-card">
          <div className="wm-scanner-info-row">
            <span>SKU:</span>
            <strong>{task.sku}</strong>
          </div>
          <div className="wm-scanner-info-row">
            <span>Expected Barcode:</span>
            <code>{task.barcode}</code>
          </div>
          <div className="wm-scanner-info-row">
            <span>Earliest Batch (FEFO Rule):</span>
            <strong>
              {task.batchNumber} (Expires: {task.expiryDate})
            </strong>
          </div>
          <div className="wm-scanner-info-row">
            <span>Pick Location:</span>
            <span>
              {task.storageLocation} ({task.rackShelf})
            </span>
          </div>
          <div className="wm-scanner-info-row">
            <span>Quantity Needed:</span>
            <strong>{task.remainingQty > 0 ? task.remainingQty : task.approvedQty} units</strong>
          </div>
        </div>

        {/* Scan Simulation Controls */}
        <div className="wm-form-group">
          <label>Scanned Barcode Value</label>
          <div className="wm-scan-input-group">
            <input
              type="text"
              className="wm-input"
              placeholder="Enter or scan barcode…"
              value={scan.barcode}
              onChange={(e) => {
                scan.setBarcode(e.target.value)
                scan.setMessage(null)
              }}
            />
            <button type="button" className="wm-btn wm-btn--outline" onClick={() => scan.verify()}>
              {isRealMode ? 'Verify barcode' : 'Simulate Laser Scan'}
            </button>
          </div>
        </div>

        {scan.message && (
          <div className={`wm-scanner-alert wm-scanner-alert--${scan.message.tone} wm-fade-in`}>
            {scan.message.text}
          </div>
        )}

        <div className="wm-form-group">
          <label>Confirmed Picked Units</label>
          <input
            type="number"
            min={1}
            max={task.remainingQty > 0 ? task.remainingQty : task.approvedQty}
            className="wm-input"
            value={scan.quantity}
            onChange={(e) => scan.setQuantity(Number(e.target.value))}
          />
        </div>

        <div className="wm-modal-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            onClick={() => scan.setTask(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={scan.confirm}
            disabled={
              !scan.barcode ||
              scan.barcode !== task.barcode ||
              (isRealMode && scan.message?.tone !== 'green')
            }
          >
            Confirm & Pick Units
          </button>
        </div>
      </div>
    </div>
  )
}
