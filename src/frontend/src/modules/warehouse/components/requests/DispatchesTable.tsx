import { useState } from 'react'
import type { DispatchRow } from './dispatches'
import { useWarehouse } from '../../data/warehouseStore'

/** Stock that left the warehouse for a branch. */
export function DispatchesTable({ dispatches }: { dispatches: DispatchRow[] }) {
  const { isRealMode } = useWarehouse()
  const [status, setStatus] = useState('All')
  const visibleRows = dispatches.filter((row) => status === 'All' || row.status === status)

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock Sent to Branches</h3>
          <p>Dispatched stock with linked branch request and destination branches.</p>
        </div>
        <div className="wm-pill-tabs">
          {['All', 'Dispatched', 'In Transit', 'Delivered'].map((st) => (
            <button
              key={st}
              type="button"
              className={`wm-pill-tab ${status === st ? 'active' : ''}`}
              onClick={() => setStatus(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Dispatch Ref</th>
              <th>Destination Branch</th>
              <th>Sent Items</th>
              <th>{isRealMode ? 'Requested' : 'Date'}</th>
              <th>Linked Request</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {isRealMode && visibleRows.length === 0 && (
              <tr>
                <td className="wm-empty-cell" colSpan={6}>
                  No dispatches match this view.
                </td>
              </tr>
            )}
            {visibleRows.map((row) => (
              <tr key={row.ref}>
                <td>
                  <strong>{row.ref}</strong>
                </td>
                <td>
                  <strong>{row.branch}</strong>
                  <small className="wm-d-block wm-td-muted">{row.code}</small>
                </td>
                <td>
                  <strong>{row.items}</strong>
                  <small className="wm-d-block wm-td-muted">{row.qty}</small>
                </td>
                <td className="wm-td-muted">{row.date}</td>
                <td className="wm-td-muted">{row.linked}</td>
                <td>
                  <span
                    className={`wm-status-pill ${
                      row.status === 'In Transit'
                        ? 'wm-status-pill--pending'
                        : 'wm-status-pill--approved'
                    }`}
                  >
                    <span className="wm-status-dot" />
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
