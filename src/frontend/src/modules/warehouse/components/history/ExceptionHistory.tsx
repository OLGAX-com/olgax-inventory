import { useWarehouse } from '../../data/warehouseStore'
import type { WarehouseException } from '../../types/warehouseTypes'
import type { Dispatch, SetStateAction } from 'react'

export function ExceptionHistory({
  setTypeTab,
  visibleExceptions,
}: {
  setTypeTab: Dispatch<
    SetStateAction<'All' | 'Stock Movements' | 'Adjustments' | 'Storage Locations' | 'Exceptions'>
  >
  visibleExceptions: WarehouseException[]
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Exceptions History</h3>
          <p>Warehouse and branch-reported damages, expiry and transfer issues.</p>
        </div>
        <button
          type="button"
          className="wm-btn wm-btn--tint wm-btn--sm"
          onClick={() => setTypeTab('Exceptions')}
        >
          View More →
        </button>
      </div>
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Exception ID</th>
              <th>Issue / Product</th>
              <th>Reported From</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {isRealMode && visibleExceptions.length === 0 && (
              <tr>
                <td className="wm-empty-cell" colSpan={6}>
                  No exceptions match this view.
                </td>
              </tr>
            )}
            {visibleExceptions.map((exc) => (
              <tr key={exc.id}>
                <td>
                  <strong>{exc.id}</strong>
                </td>
                <td>
                  {exc.type} · {exc.product}
                </td>
                <td className="wm-td-muted">{exc.reportedBy}</td>
                <td>
                  <strong className={exc.severity === 'High' ? 'wm-text-red' : 'wm-text-amber'}>
                    {exc.severity}
                  </strong>
                </td>
                <td>{exc.status}</td>
                <td className="wm-td-muted">{exc.reportedDate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
