import { useState } from 'react'
import { useWarehouse } from '../../data/warehouseStore'
import type { BranchRequest, PageNotice } from '../../types/warehouseTypes'
import { datedFileName, downloadWarehouseCsv } from '../../utils/warehouseExport'
import { WarehouseIcon } from '../WarehouseIcons'
import { filterBranchRequests } from './branchRequestFilter'

/** Requests that branches sent to the warehouse. */
export function BranchRequestsTable({
  onReview,
  notify,
}: {
  onReview: (request: BranchRequest) => void
  notify: (notice: PageNotice) => void
}) {
  const { requests, isRealMode } = useWarehouse()
  const [search, setSearch] = useState('')
  const [branch, setBranch] = useState('All')
  const [status, setStatus] = useState('All')
  const visibleRequests = filterBranchRequests(requests, { search, branch, status })

  const exportCsv = () => {
    downloadWarehouseCsv(
      datedFileName('warehouse-branch-requests'),
      ['Request ID', 'Branch Code', 'Branch', 'Items', 'Total Units', 'Date', 'Status'],
      visibleRequests.map((request) => [
        request.id,
        request.branchCode,
        request.branchName,
        request.items.map((item) => `${item.name} x ${item.qty}`).join('; '),
        request.totalUnits,
        request.requestedDate,
        request.status,
      ]),
    )
    notify({
      title: 'Requests CSV Exported',
      desc: 'Branch incoming request queue exported.',
    })
  }

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Branch Incoming Requests</h3>
          <p>Review requests from branches before approval and dispatch.</p>
        </div>
        <button type="button" className="wm-btn wm-btn--outline wm-btn--sm" onClick={exportCsv}>
          <WarehouseIcon name="download" size={14} />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="wm-filter-grid">
        <div className="wm-filter-field">
          <label>Search requests</label>
          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={15} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search request ID, branch or item…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="wm-filter-field">
          <label>Branch</label>
          <select className="wm-select" value={branch} onChange={(e) => setBranch(e.target.value)}>
            <option value="All">All branches</option>
            {Array.from(new Set(requests.map((r) => r.branchName))).map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div className="wm-filter-field">
          <label>Status</label>
          <select className="wm-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="All">All statuses</option>
            <option value="Pending">Pending Review</option>
            <option value="Approved">Approved</option>
            <option value="Dispatched">Dispatched</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>
      </div>

      <div className="wm-status-strip">
        <div className="wm-pill-tabs">
          {(['All', 'Pending', 'Approved', 'Dispatched', 'Rejected'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              className={`wm-pill-tab ${status === tab ? 'active' : ''}`}
              onClick={() => setStatus(tab)}
            >
              {tab === 'Pending' ? 'Pending Review' : tab}
            </button>
          ))}
        </div>
        <span className="wm-strip-note">Central Warehouse review queue</span>
      </div>

      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Request ID</th>
              <th>Branch ID / Name</th>
              <th>Requested Items</th>
              <th>Date</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {isRealMode && visibleRequests.length === 0 && (
              <tr>
                <td className="wm-empty-cell" colSpan={6}>
                  No branch requests match this view.
                </td>
              </tr>
            )}
            {visibleRequests.map((req) => (
              <tr key={req.id}>
                <td>
                  <strong>{req.id}</strong>
                </td>
                <td>
                  <strong>
                    {req.branchCode} / {req.branchName}
                  </strong>
                  <small className="wm-d-block wm-td-muted">{req.destinationBay}</small>
                </td>
                <td>
                  <strong>{req.items.map((i) => i.name).join(', ')}</strong>
                  <small className="wm-d-block wm-td-muted">{req.totalUnits} units total</small>
                </td>
                <td className="wm-td-muted">{req.requestedDate}</td>
                <td>
                  <span
                    className={`wm-status-pill ${
                      req.status === 'Approved'
                        ? 'wm-status-pill--approved'
                        : req.status === 'Dispatched'
                          ? 'wm-status-pill--blue'
                          : req.status === 'Pending'
                            ? 'wm-status-pill--pending'
                            : 'wm-status-pill--rejected'
                    }`}
                  >
                    <span className="wm-status-dot" />
                    {req.status === 'Pending' ? 'Pending Review' : req.status}
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    className="wm-eye-btn"
                    onClick={() => onReview(req)}
                    title="Review Request"
                  >
                    <WarehouseIcon name="eye" size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
