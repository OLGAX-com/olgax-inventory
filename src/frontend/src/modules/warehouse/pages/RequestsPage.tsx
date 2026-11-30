import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type BranchRequest } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { RequestFulfillmentManagement } from '../components/RequestFulfillmentManagement'

const replenishmentRows = [
  { id: 'RPL-2042', items: 'Araliya Rice 5kg, Kotmale Milk 1L', qty: '150 units', date: '18 Oct 2026', to: 'Sakith Wijesinghe', status: 'Approved' },
  { id: 'RPL-2041', items: 'Brown Sugar 1kg, Watawala Tea 200g', qty: '120 units · 160 units', date: '17 Oct 2026', to: 'Sakith Wijesinghe', status: 'In Progress' },
  { id: 'RPL-2040', items: 'Flour 1kg, Eggs 10pk', qty: '180 units', date: '15 Oct 2026', to: 'Sakith Wijesinghe', status: 'Received' },
]

const receivedRows = [
  { ref: 'RCV-2042', linked: 'RPL-2042', items: 'Araliya Rice 5kg, Kotmale Milk 1L', qty: '150 units', date: '19 Oct 2026', status: 'Received' },
  { ref: 'RCV-2041', linked: 'RPL-2041', items: 'Brown Sugar 1kg, Watawala Tea 200g', qty: '120 units · 160 units', date: '19 Oct 2026', status: 'Partially Received' },
  { ref: 'RCV-2040', linked: 'RPL-2040', items: 'Flour 1kg, Eggs 10pk', qty: '180 units', date: '18 Oct 2026', status: 'Received' },
]

const dispatchRows = [
  { ref: 'DSP-1042', branch: 'BR-012 / Negombo', code: 'BR-012', items: 'Keeri Samba Rice 5kg, Rich Life Milk 1L', qty: '100 units, ...', date: '20 Oct 2026', linked: 'BRQ-1042', status: 'Dispatched' },
  { ref: 'DSP-1041', branch: 'BR-010 / Kandy', code: 'BR-010', items: 'White Sugar 1kg, Zesta Tea 200g', qty: '95 units · 60 units', date: '20 Oct 2026', linked: 'BRQ-1041', status: 'In Transit' },
  { ref: 'DSP-1040', branch: 'BR-007 / Galle', code: 'BR-007', items: 'Wheat Flour 1kg, Eggs 10pk', qty: '90 units, ...', date: '19 Oct 2026', linked: 'BRQ-1040', status: 'Delivered' },
]

export function RequestsPage() {
  const { requests, approveBranchRequest, rejectBranchRequest } = useWarehouse()

  const [incomingSearch, setIncomingSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('All')
  const [filterStatus, setFilterStatus] = useState<string>('All')
  const [rplStatus, setRplStatus] = useState('All')
  const [rcvStatus, setRcvStatus] = useState('All')
  const [dspStatus, setDspStatus] = useState('All')

  const [selectedRequest, setSelectedRequest] = useState<BranchRequest | null>(null)
  const [rejectingRequest, setRejectingRequest] = useState<BranchRequest | null>(null)
  const [rejectReason, setRejectReason] = useState('Stock balance insufficient in central staging.')
  const [confirmationNotice, setConfirmationNotice] = useState<{ title: string; desc: string } | null>(null)

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      const matchSearch =
        incomingSearch === '' ||
        r.id.toLowerCase().includes(incomingSearch.toLowerCase()) ||
        r.branchName.toLowerCase().includes(incomingSearch.toLowerCase())
      const matchBranch = branchFilter === 'All' || r.branchName === branchFilter
      const matchStatus = filterStatus === 'All' || r.status === filterStatus
      return matchSearch && matchBranch && matchStatus
    })
  }, [requests, incomingSearch, branchFilter, filterStatus])

  const pendingCount = requests.filter((r) => r.status === 'Pending').length

  const handleApprove = (req: BranchRequest) => {
    approveBranchRequest(req.id)
    setSelectedRequest(null)
    setConfirmationNotice({
      title: 'Branch Replenishment Approved',
      desc: `Dispatched ${req.totalUnits} units for ${req.branchName} (${req.id}) to ${req.destinationBay}.`,
    })
  }

  const handleConfirmReject = () => {
    if (!rejectingRequest) return
    rejectBranchRequest(rejectingRequest.id, rejectReason)
    setRejectingRequest(null)
    setConfirmationNotice({
      title: 'Requisition Rejected',
      desc: `Marked ${rejectingRequest.id} as rejected: ${rejectReason}`,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-breadcrumb-bar">
        <span className="wm-breadcrumb-left">
          <WarehouseIcon name="inventory" size={14} />
          AUREVIX Central Warehouse
        </span>
        <span className="wm-breadcrumb-right">Colombo, Sri Lanka</span>
      </div>

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Requests</h2>
          <p>
            Review branch requests, manage replenishment with Purchasing Manager, and track stock received and dispatched across branches.
          </p>
        </div>
      </div>

      {/* 8 KPI Cards in 2 rows of 4 (Figma 716:2903) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Total Stock SKUs</span>
            <img src="/figma-assets/warehouse/kpi-total-skus.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">442</span></div>
          <span className="wm-metric-foot">Product variants recorded in the warehouse</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">In Stock</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="box" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">411</span></div>
          <span className="wm-metric-foot">SKUs with adequate stock</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Low Stock</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber"><WarehouseIcon name="exceptions" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">26</span></div>
          <span className="wm-metric-foot">Below reorder threshold</span>
        </div>

        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Out of Stock</span>
            <img src="/figma-assets/warehouse/kpi-out-stock.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">05</span></div>
          <span className="wm-metric-foot">SKUs with zero available stock</span>
        </div>

        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Branch Requests</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue"><WarehouseIcon name="request" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{String(pendingCount + 10)}</span></div>
          <span className="wm-metric-foot">Incoming requests from branches</span>
        </div>

        <div className="wm-metric-card wm-metric-card--teal">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Replenishment Requests</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="staff" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">30</span></div>
          <span className="wm-metric-foot">Sent to Purchasing Manager</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Received Inventory</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="box" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">05</span></div>
          <span className="wm-metric-foot">Stock received via Purchasing Manager</span>
        </div>

        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Stock Sent</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue"><WarehouseIcon name="locations" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">09</span></div>
          <span className="wm-metric-foot">Dispatched to branch destinations</span>
        </div>
      </div>

      {/* Section 1: Branch Incoming Requests */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Branch Incoming Requests</h3>
            <p>Review requests from branches before approval and dispatch.</p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() =>
              setConfirmationNotice({ title: 'Requests CSV Exported', desc: 'Branch incoming request queue exported.' })
            }
          >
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
                value={incomingSearch}
                onChange={(e) => setIncomingSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Branch</label>
            <select className="wm-select" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
              <option value="All">All branches</option>
              {Array.from(new Set(requests.map((r) => r.branchName))).map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Status</label>
            <select className="wm-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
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
                className={`wm-pill-tab ${filterStatus === tab ? 'active' : ''}`}
                onClick={() => setFilterStatus(tab)}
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
              {filteredRequests.map((req) => (
                <tr key={req.id}>
                  <td><strong>{req.id}</strong></td>
                  <td>
                    <strong>{req.branchCode} / {req.branchName}</strong>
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
                      onClick={() => setSelectedRequest(req)}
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

      {/* Section 2: Replenishment Requests to Purchasing Manager */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Replenishment Requests to Purchasing Manager</h3>
            <p>Central Warehouse sends replenishment requests to Purchasing Manager.</p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() =>
              setConfirmationNotice({ title: 'Replenishment CSV Exported', desc: 'Replenishment log exported.' })
            }
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="wm-status-strip">
          <div className="wm-pill-tabs">
            {['All', 'Pending', 'Approved', 'In Progress', 'Received'].map((st) => (
              <button
                key={st}
                type="button"
                className={`wm-pill-tab ${rplStatus === st ? 'active' : ''}`}
                onClick={() => setRplStatus(st)}
              >
                {st}
              </button>
            ))}
          </div>
          <span className="wm-strip-note">Sent to Purchasing Manager</span>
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
              {replenishmentRows
                .filter((r) => rplStatus === 'All' || r.status === rplStatus)
                .map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.id}</strong></td>
                    <td>
                      <strong>{row.items}</strong>
                      <small className="wm-d-block wm-td-muted">{row.qty}</small>
                    </td>
                    <td className="wm-td-muted">{row.date}</td>
                    <td>{row.to}</td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          row.status === 'In Progress' ? 'wm-status-pill--pending' : 'wm-status-pill--approved'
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

      {/* Section 3: Received Inventory */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Received Inventory</h3>
            <p>Stock received from Purchasing Manager after replenishment approval.</p>
          </div>
          <div className="wm-pill-tabs">
            {['All', 'Received', 'Partially Received'].map((st) => (
              <button
                key={st}
                type="button"
                className={`wm-pill-tab ${rcvStatus === st ? 'active' : ''}`}
                onClick={() => setRcvStatus(st)}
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
                <th>Receiving Ref</th>
                <th>Linked Replenishment</th>
                <th>Received Items</th>
                <th>Received Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {receivedRows
                .filter((r) => rcvStatus === 'All' || r.status === rcvStatus)
                .map((row) => (
                  <tr key={row.ref}>
                    <td><strong>{row.ref}</strong></td>
                    <td className="wm-td-muted">{row.linked}</td>
                    <td>
                      <strong>{row.items}</strong>
                      <small className="wm-d-block wm-td-muted">{row.qty}</small>
                    </td>
                    <td className="wm-td-muted">{row.date}</td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          row.status === 'Received' ? 'wm-status-pill--approved' : 'wm-status-pill--pending'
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

      {/* Section 4: Stock Sent to Branches */}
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
                className={`wm-pill-tab ${dspStatus === st ? 'active' : ''}`}
                onClick={() => setDspStatus(st)}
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
                <th>Date</th>
                <th>Linked Request</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {dispatchRows
                .filter((r) => dspStatus === 'All' || r.status === dspStatus)
                .map((row) => (
                  <tr key={row.ref}>
                    <td><strong>{row.ref}</strong></td>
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
                          row.status === 'In Transit' ? 'wm-status-pill--pending' : 'wm-status-pill--approved'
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

      {/* Section 5: Request Fulfillment Management (Additive Enhancement) */}
      <RequestFulfillmentManagement />

      {/* Request Inspection Modal */}
      {selectedRequest && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedRequest(null)}
        >
          <div className="wm-modal-card" role="dialog" aria-label="Branch Request Details">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setSelectedRequest(null)}
            >
              ×
            </button>
            <div className="wm-modal-title-row">
              <div className="wm-modal-icon-badge">
                <WarehouseIcon name="request" size={20} />
              </div>
              <div>
                <h2>{selectedRequest.id} · {selectedRequest.branchName}</h2>
                <p className="wm-modal-sub">
                  {selectedRequest.branchCode} · {selectedRequest.destinationBay} · {selectedRequest.requestedDate}
                </p>
              </div>
            </div>

            <div className="wm-callout-box">
              {selectedRequest.items.map((item) => (
                <div key={item.sku} className="wm-callout-row">
                  <span>{item.name} ({item.sku})</span>
                  <strong>{item.qty} units</strong>
                </div>
              ))}
            </div>

            <div className="wm-modal-btn-row">
              {selectedRequest.status === 'Pending' && (
                <>
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline"
                    onClick={() => {
                      const req = selectedRequest
                      setSelectedRequest(null)
                      setRejectingRequest(req)
                    }}
                  >
                    Reject Request
                  </button>
                  <button
                    type="button"
                    className="wm-btn wm-btn--primary"
                    onClick={() => handleApprove(selectedRequest)}
                  >
                    Approve & Dispatch
                  </button>
                </>
              )}
              {selectedRequest.status !== 'Pending' && (
                <button
                  type="button"
                  className="wm-btn wm-btn--primary"
                  onClick={() => setSelectedRequest(null)}
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectingRequest && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setRejectingRequest(null)}
        >
          <div className="wm-modal-card wm-modal-card--sm" style={{ textAlign: 'left', alignItems: 'stretch' }}>
            <h2>Reject {rejectingRequest.id}</h2>
            <label className="wm-label">
              REJECTION REASON
              <textarea
                rows={3}
                className="wm-textarea"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </label>
            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setRejectingRequest(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--danger"
                onClick={handleConfirmReject}
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmationNotice && (
        <WarehouseConfirmModal
          title={confirmationNotice.title}
          description={confirmationNotice.desc}
          badgeText="Updated"
          backLabel="Done"
          onClose={() => setConfirmationNotice(null)}
        />
      )}
    </div>
  )
}
