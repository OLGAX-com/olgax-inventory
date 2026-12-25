import { useState } from 'react'
import { useWarehouse } from '../../data/warehouseStore'
import type { PageNotice } from '../../types/warehouseTypes'
import { datedFileName, downloadWarehouseCsv } from '../../utils/warehouseExport'
import { WarehouseIcon } from '../WarehouseIcons'

/** Stock requests that the warehouse sent to Purchasing. */
export function ReplenishmentTable({
  onCreate,
  notify,
}: {
  onCreate: () => void
  notify: (notice: PageNotice) => void
}) {
  const { replenishments, isRealMode } = useWarehouse()
  const [status, setStatus] = useState('All')
  const visibleRows = replenishments.filter((row) => status === 'All' || row.status === status)

  const exportCsv = () => {
    downloadWarehouseCsv(
      datedFileName('warehouse-replenishments'),
      ['Replenishment ID', 'Items', 'Qty', 'Date', 'Purchasing Officer', 'Status'],
      visibleRows.map((row) => [row.id, row.items, row.qty, row.date, row.to, row.status]),
    )
    notify({
      title: 'Replenishment CSV Exported',
      desc: 'Replenishment log exported to CSV.',
    })
  }

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
            Replenishment Requests to Purchasing Manager
          </h3>
          <p>Record warehouse requirements for purchasing review.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="wm-btn wm-btn--outline wm-btn--sm" onClick={exportCsv}>
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
          <button type="button" className="wm-btn wm-btn--primary wm-btn--sm" onClick={onCreate}>
            + New Replenishment
          </button>
        </div>
      </div>

      <div className="wm-status-strip">
        <div className="wm-pill-tabs">
          {['All', 'Pending', 'Approved', 'In Progress', 'Received'].map((st) => (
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
        <span className="wm-strip-note">
          {isRealMode ? 'Recorded for purchasing' : 'Sent to Purchasing Manager'}
        </span>
      </div>

      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Replenishment ID</th>
              <th>Items / Qty</th>
              <th>Date</th>
              <th>To Purchasing Manager</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {isRealMode && visibleRows.length === 0 && (
              <tr>
                <td className="wm-empty-cell" colSpan={5}>
                  No replenishment requests match this view.
                </td>
              </tr>
            )}
            {visibleRows.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{row.id}</strong>
                </td>
                <td>
                  <strong>{row.items}</strong>
                  <small className="wm-d-block wm-td-muted">{row.qty}</small>
                </td>
                <td className="wm-td-muted">{row.date}</td>
                <td>{row.to || 'Unassigned'}</td>
                <td>
                  <span
                    className={`wm-status-pill ${
                      row.status === 'In Progress'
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
