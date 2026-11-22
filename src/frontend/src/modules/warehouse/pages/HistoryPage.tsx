import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse } from '../data/warehouseDemo'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

export function HistoryPage() {
  const { logs } = useWarehouse()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [downloadModal, setDownloadModal] = useState(false)

  const types = ['All', 'Receipt', 'Dispatch', 'Adjustment', 'Relocation', 'Exception']

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const matchSearch =
        search === '' ||
        log.reference.toLowerCase().includes(search.toLowerCase()) ||
        log.detail.toLowerCase().includes(search.toLowerCase()) ||
        log.actor.toLowerCase().includes(search.toLowerCase()) ||
        log.location.toLowerCase().includes(search.toLowerCase())
      const matchType = typeFilter === 'All' || log.type === typeFilter
      return matchSearch && matchType
    })
  }, [logs, search, typeFilter])

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Activity & Audit History</h2>
          <p>Chronological transaction log for all inbound, outbound and bin adjustment operations.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            onClick={() => setDownloadModal(true)}
          >
            <WarehouseIcon name="download" size={16} />
            <span>Export Audit Trail (CSV)</span>
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="wm-filter-card">
        <div className="wm-search-wrap">
          <WarehouseIcon name="search" size={16} className="wm-search-icon" />
          <input
            type="text"
            placeholder="Search audit trail by reference, operator name, bay or item description…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="wm-input wm-input--search"
          />
        </div>

        <div className="wm-category-tabs">
          {types.map((t) => (
            <button
              key={t}
              type="button"
              className={`wm-cat-tab ${typeFilter === t ? 'active' : ''}`}
              onClick={() => setTypeFilter(t)}
            >
              {t === 'All' ? 'All Activity Types' : `${t}s`}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>LOG ID</th>
              <th>TIMESTAMP</th>
              <th>TRANSACTION TYPE</th>
              <th>REFERENCE NUMBER</th>
              <th>OPERATION DETAIL</th>
              <th>OPERATOR / ACTOR</th>
              <th>WAREHOUSE LOCATION</th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.map((log) => (
              <tr key={log.id}>
                <td>
                  <span className="wm-sku-badge">{log.id}</span>
                </td>
                <td className="wm-td-muted">{log.timestamp}</td>
                <td>
                  <span
                    className={`wm-status-pill ${
                      log.type === 'Receipt'
                        ? 'wm-status-pill--active'
                        : log.type === 'Dispatch'
                        ? 'wm-status-pill--blue'
                        : log.type === 'Adjustment'
                        ? 'wm-status-pill--warning'
                        : log.type === 'Relocation'
                        ? 'wm-status-pill--blue'
                        : 'wm-status-pill--error'
                    }`}
                  >
                    {log.type}
                  </span>
                </td>
                <td>
                  <strong>{log.reference}</strong>
                </td>
                <td>{log.detail}</td>
                <td>
                  <div className="wm-actor-cell">
                    <span className="wm-actor-avatar">{log.actor.slice(0, 2).toUpperCase()}</span>
                    <span>{log.actor}</span>
                  </div>
                </td>
                <td className="wm-td-muted">{log.location}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {downloadModal && (
        <WarehouseConfirmModal
          title="Audit Trail Exported"
          description="A CSV archive of central warehouse transactions has been generated and ready for your records."
          badgeText="CSV Exported"
          backLabel="Done"
          onClose={() => setDownloadModal(false)}
        />
      )}
    </div>
  )
}
