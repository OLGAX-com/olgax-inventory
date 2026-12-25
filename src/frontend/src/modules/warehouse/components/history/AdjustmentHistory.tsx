import { useWarehouse } from '../../data/warehouseStore'
import type { StockAdjustment } from '../../types/warehouseTypes'
import type { Dispatch, SetStateAction } from 'react'

export function AdjustmentHistory({
  setTypeTab,
  visibleAdjustments,
}: {
  setTypeTab: Dispatch<
    SetStateAction<'All' | 'Stock Movements' | 'Adjustments' | 'Storage Locations' | 'Exceptions'>
  >
  visibleAdjustments: StockAdjustment[]
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock Adjustment History</h3>
          <p>Approved corrections and manager decisions (no direct editing).</p>
        </div>
        <button
          type="button"
          className="wm-btn wm-btn--tint wm-btn--sm"
          onClick={() => setTypeTab('Adjustments')}
        >
          View More →
        </button>
      </div>
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Adjustment ID</th>
              <th>Product / SKU</th>
              <th>Quantity Change</th>
              <th>Reason</th>
              <th>Decision</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {isRealMode && visibleAdjustments.length === 0 && (
              <tr>
                <td className="wm-empty-cell" colSpan={6}>
                  No adjustments match this view.
                </td>
              </tr>
            )}
            {visibleAdjustments.map((adj) => (
              <tr key={adj.id}>
                <td>
                  <strong>{adj.id}</strong>
                </td>
                <td>
                  {adj.product} / {adj.sku}
                </td>
                <td>
                  <strong className={adj.variance < 0 ? 'wm-text-red' : 'wm-text-green'}>
                    {adj.variance > 0 ? `+${adj.variance}` : adj.variance}
                  </strong>
                </td>
                <td>{adj.reason}</td>
                <td>{adj.status}</td>
                <td className="wm-td-muted">{adj.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
