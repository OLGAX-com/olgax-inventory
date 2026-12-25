import { useWarehouse } from '../../data/warehouseStore'
import type { WarehouseAuditLog } from '../../types/warehouseTypes'
import type { Dispatch, SetStateAction } from 'react'

export function RelocationHistory({
  setTypeTab,
  relocationLogs,
}: {
  setTypeTab: Dispatch<
    SetStateAction<'All' | 'Stock Movements' | 'Adjustments' | 'Storage Locations' | 'Exceptions'>
  >
  relocationLogs: WarehouseAuditLog[]
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Storage Location Update History</h3>
          <p>Track product relocations and zone, rack or shelf changes.</p>
        </div>
        <button
          type="button"
          className="wm-btn wm-btn--tint wm-btn--sm"
          onClick={() => setTypeTab('Storage Locations')}
        >
          View More →
        </button>
      </div>
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Location Event</th>
              <th>Reference</th>
              <th>Movement Detail</th>
              <th>Updated By</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {isRealMode && relocationLogs.length === 0 && (
              <tr>
                <td className="wm-empty-cell" colSpan={5}>
                  No relocations match this view.
                </td>
              </tr>
            )}
            {relocationLogs.map((log) => (
              <tr key={log.id}>
                <td>
                  <strong>{log.id}</strong>
                </td>
                <td className="wm-td-muted">{log.reference}</td>
                <td>{log.detail}</td>
                <td>{log.actor}</td>
                <td className="wm-td-muted">{log.timestamp}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
