import type { WarehouseException } from '../../types/warehouseTypes'

export function CaseDetails({ selectedExc }: { selectedExc: WarehouseException }) {
  return (
    <section className="wm-card">
      <div>
        <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Selected Exception Details</h3>
        <strong
          className="wm-text-primary wm-d-block"
          style={{ marginTop: '8px', fontSize: '14px' }}
        >
          {selectedExc.id} • {selectedExc.type}
        </strong>
        <small className="wm-text-amber wm-d-block" style={{ fontWeight: 600, marginTop: '2px' }}>
          {selectedExc.status} • {selectedExc.severity} Priority
        </small>
      </div>

      <div className="wm-kv-table">
        <div className="wm-kv-row">
          <span>Reported By</span>
          <strong>{selectedExc.reportedBy}</strong>
        </div>
        <div className="wm-kv-row">
          <span>Storage Location</span>
          <strong>Central Warehouse — {selectedExc.zone}</strong>
        </div>
        <div className="wm-kv-row">
          <span>Reported Date</span>
          <strong>{selectedExc.reportedDate}</strong>
        </div>
        <div className="wm-kv-row">
          <span>Product / SKU</span>
          <strong>
            {selectedExc.product} • {selectedExc.sku}
          </strong>
        </div>
        <div className="wm-kv-row">
          <span>Affected Quantity</span>
          <strong>{selectedExc.qty} units</strong>
        </div>
        <div className="wm-kv-row">
          <span>Action Required</span>
          <strong>{selectedExc.actionRequired}</strong>
        </div>
      </div>

      <span className="wm-td-muted" style={{ marginTop: 'auto' }}>
        Read-only case information. No direct stock editing.
      </span>
    </section>
  )
}
