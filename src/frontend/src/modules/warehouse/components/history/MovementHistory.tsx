import { useWarehouse } from '../../data/warehouseStore'
import type { WarehouseAuditLog } from '../../types/warehouseTypes'
import type { Dispatch, SetStateAction } from 'react'

export function MovementHistory({
  typeTab,
  setTypeTab,
  movementLogs,
}: {
  typeTab: 'All' | 'Stock Movements' | 'Adjustments' | 'Storage Locations' | 'Exceptions'
  setTypeTab: Dispatch<
    SetStateAction<'All' | 'Stock Movements' | 'Adjustments' | 'Storage Locations' | 'Exceptions'>
  >
  movementLogs: WarehouseAuditLog[]
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
            {isRealMode && typeTab === 'All'
              ? 'Recent warehouse activity'
              : 'Stock Movement History'}
          </h3>
          <p>Incoming deliveries from Purchasing and outgoing stock to branches.</p>
        </div>
        <button
          type="button"
          className="wm-btn wm-btn--tint wm-btn--sm"
          onClick={() => setTypeTab('Stock Movements')}
        >
          View More →
        </button>
      </div>
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Movement ID</th>
              <th>Date & Time</th>
              <th>Movement Type</th>
              <th>Product / Detail</th>
              <th>Reference</th>
              <th>Performed By</th>
            </tr>
          </thead>
          <tbody>
            {isRealMode && movementLogs.length === 0 && (
              <tr>
                <td className="wm-empty-cell" colSpan={6}>
                  No activity records match this view.
                </td>
              </tr>
            )}
            {movementLogs.map((log) => (
              <tr key={log.id}>
                <td>
                  <strong>{log.id}</strong>
                </td>
                <td className="wm-td-muted">{log.timestamp}</td>
                <td>
                  <span
                    className={log.type === 'Receipt' ? 'wm-text-green' : 'wm-text-red'}
                    style={{ fontWeight: 600 }}
                  >
                    {log.type}
                  </span>
                </td>
                <td>{log.detail}</td>
                <td className="wm-td-muted">{log.reference}</td>
                <td>{log.actor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
