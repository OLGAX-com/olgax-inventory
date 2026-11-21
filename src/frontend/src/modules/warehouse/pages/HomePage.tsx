import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import {
  useWarehouse,
  type WarehousePage,
  type StockAdjustment,
} from '../data/warehouseDemo'
import {
  AllZonesModal,
  NewAdjustmentModal,
  WarehouseConfirmModal,
} from '../components/WarehousePopups'

export function HomePage({ onNavigate }: { onNavigate: (p: WarehousePage) => void }) {
  const {
    products,
    requests,
    adjustments,
    logs,
    approveBranchRequest,
    approveStockAdjustment,
  } = useWarehouse()

  const [allZonesOpen, setAllZonesOpen] = useState(false)
  const [newAdjOpen, setNewAdjOpen] = useState(false)
  const [actionNotice, setActionNotice] = useState<{ title: string; desc: string } | null>(null)

  const pendingRequestsCount = requests.filter((r) => r.status === 'Pending').length
  const lowStockCount = products.filter((p) => p.status === 'Low Stock').length
  const outOfStockCount = products.filter((p) => p.stock === 0).length

  const handleQuickApproveRequest = (id: string, name: string) => {
    approveBranchRequest(id)
    setActionNotice({
      title: 'Branch Replenishment Approved',
      desc: `Dispatched items for ${name} (${id}) to staging bay.`,
    })
  }

  const handleQuickApproveAdj = (adj: StockAdjustment) => {
    approveStockAdjustment(adj.id)
    setActionNotice({
      title: 'Stock Adjustment Approved',
      desc: `Applied count adjustment for ${adj.product} (${adj.variance > 0 ? '+' : ''}${adj.variance} units).`,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      {/* 1. Central Warehouse Facility Banner */}
      <WarehouseBanner />

      {/* 2. Top Summary KPI Metrics (Matching Figma 572:2488) */}
      <div className="wm-metrics-grid">
        <div
          className="wm-metric-card wm-metric-card--blue"
          onClick={() => onNavigate('requests')}
          style={{ cursor: 'pointer' }}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">PENDING BRANCH REQUESTS</span>
            <div className="wm-metric-icon-box">
              <WarehouseIcon name="request" size={18} />
            </div>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{pendingRequestsCount}</span>
            <span className="wm-metric-trend wm-metric-trend--up">↑ 12% vs last month</span>
          </div>
          <span className="wm-metric-foot">Awaiting warehouse review & bay allocation</span>
        </div>

        <div
          className="wm-metric-card wm-metric-card--red"
          onClick={() => onNavigate('inventory')}
          style={{ cursor: 'pointer' }}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">OUT OF STOCK</span>
            <div className="wm-metric-icon-box">
              <WarehouseIcon name="alert" size={18} />
            </div>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{outOfStockCount}</span>
            <span className="wm-metric-trend wm-metric-trend--down">↓ 7% vs last month</span>
          </div>
          <span className="wm-metric-foot">Product variants depleted in primary bins</span>
        </div>

        <div
          className="wm-metric-card wm-metric-card--amber"
          onClick={() => onNavigate('inventory')}
          style={{ cursor: 'pointer' }}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">LOW STOCK ITEMS</span>
            <div className="wm-metric-icon-box">
              <WarehouseIcon name="inventory" size={18} />
            </div>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{lowStockCount}</span>
            <span className="wm-metric-trend wm-metric-trend--up">↑ 8% vs last month</span>
          </div>
          <span className="wm-metric-foot">Stock level below automated reorder threshold</span>
        </div>

        <div
          className="wm-metric-card wm-metric-card--green"
          onClick={() => onNavigate('inventory')}
          style={{ cursor: 'pointer' }}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">TOTAL STOCK SKUS</span>
            <div className="wm-metric-icon-box">
              <WarehouseIcon name="box" size={18} />
            </div>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">442</span>
            <span className="wm-metric-trend wm-metric-trend--up">↑ 11% vs last month</span>
          </div>
          <span className="wm-metric-foot">Central warehouse pallet inventory catalog</span>
        </div>
      </div>

      {/* 3. Critical Stock Alerts & Approvals (Figma Section) */}
      <div className="wm-section-box">
        <div className="wm-section-head">
          <div>
            <h3>Warehouse Alerts & Urgent Approvals</h3>
            <p>Immediate operational actions required for today's dispatch and receiving cycles.</p>
          </div>
          <span className="wm-badge-live">Live Sync</span>
        </div>

        <div className="wm-alerts-grid">
          {/* Card 1: Adjustments */}
          <div className="wm-alert-card wm-alert-card--amber">
            <div className="wm-alert-top">
              <span className="wm-alert-badge wm-alert-badge--amber">Stock Adjustment</span>
              <small>45 min ago</small>
            </div>
            <h4>Damaged Goods Reported · Zone D</h4>
            <p>Kapila G. logged -4 units of Fresh Milk 1L due to punctured carton corner.</p>
            <div className="wm-alert-foot">
              <span className="wm-alert-ref">Ref: ADJ-WH-081</span>
              {adjustments[0]?.status === 'Pending Review' ? (
                <button
                  type="button"
                  className="wm-btn wm-btn--primary wm-btn--xs"
                  onClick={() => handleQuickApproveAdj(adjustments[0])}
                >
                  Approve Sign-off →
                </button>
              ) : (
                <span className="wm-status-pill wm-status-pill--active">Approved</span>
              )}
            </div>
          </div>

          {/* Card 2: Branch Replenishment */}
          <div className="wm-alert-card wm-alert-card--blue">
            <div className="wm-alert-top">
              <span className="wm-alert-badge wm-alert-badge--blue">Urgent Request</span>
              <small>18 min ago</small>
            </div>
            <h4>Moratuwa Branch Replenishment</h4>
            <p>95 units requested across rice, milk and cooking oil for morning dispatch.</p>
            <div className="wm-alert-foot">
              <span className="wm-alert-ref">Ref: BREQ-1048</span>
              {requests[0]?.status === 'Pending' ? (
                <button
                  type="button"
                  className="wm-btn wm-btn--primary wm-btn--xs"
                  onClick={() => handleQuickApproveRequest(requests[0].id, requests[0].branchName)}
                >
                  Approve Dispatch →
                </button>
              ) : (
                <span className="wm-status-pill wm-status-pill--active">Dispatched</span>
              )}
            </div>
          </div>

          {/* Card 3: Supplier Inbound Confirmation */}
          <div className="wm-alert-card wm-alert-card--green">
            <div className="wm-alert-top">
              <span className="wm-alert-badge wm-alert-badge--green">Supplier Inbound</span>
              <small>3 hours ago</small>
            </div>
            <h4>PO-2901 Received & Verified</h4>
            <p>Lanka Foods 80 cartons of Keeri Samba Rice verified at Receiving Bay J-01.</p>
            <div className="wm-alert-foot">
              <span className="wm-alert-ref">Ref: PO-2901</span>
              <button
                type="button"
                className="wm-btn wm-btn--outline wm-btn--xs"
                onClick={() => onNavigate('inventory')}
              >
                View Stock →
              </button>
            </div>
          </div>

          {/* Card 4: Open Exceptions */}
          <div className="wm-alert-card wm-alert-card--red">
            <div className="wm-alert-top">
              <span className="wm-alert-badge wm-alert-badge--red">Critical Warning</span>
              <small>Yesterday</small>
            </div>
            <h4>Chiller Door Seal Breach Flagged</h4>
            <p>Chiller B1 recorded temperature +7°C. Core inspection pending before dispatch.</p>
            <div className="wm-alert-foot">
              <span className="wm-alert-ref">Ref: EXC-0910</span>
              <button
                type="button"
                className="wm-btn wm-btn--outline wm-btn--xs"
                onClick={() => onNavigate('exceptions')}
              >
                Inspect Case →
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Quick Operational Shortcuts */}
      <div className="wm-quick-actions-bar">
        <strong>Quick Operations:</strong>
        <div className="wm-quick-actions-buttons">
          <button
            type="button"
            className="wm-quick-action-btn"
            onClick={() => onNavigate('requests')}
          >
            <WarehouseIcon name="request" size={16} />
            <span>Branch Requests ({pendingRequestsCount})</span>
          </button>
          <button
            type="button"
            className="wm-quick-action-btn"
            onClick={() => setNewAdjOpen(true)}
          >
            <WarehouseIcon name="adjustments" size={16} />
            <span>New Stock Adjustment</span>
          </button>
          <button
            type="button"
            className="wm-quick-action-btn"
            onClick={() => setAllZonesOpen(true)}
          >
            <WarehouseIcon name="locations" size={16} />
            <span>All 10 Storage Zones</span>
          </button>
          <button
            type="button"
            className="wm-quick-action-btn"
            onClick={() => onNavigate('sop')}
          >
            <WarehouseIcon name="sop" size={16} />
            <span>SOP Audits (80/100)</span>
          </button>
          <button
            type="button"
            className="wm-quick-action-btn"
            onClick={() => onNavigate('chat')}
          >
            <WarehouseIcon name="chat" size={16} />
            <span>Coordinate with Team</span>
          </button>
        </div>
      </div>

      {/* 5. Recent Warehouse Activity & Audit Logs */}
      <div className="wm-section-box">
        <div className="wm-section-head">
          <div>
            <h3>Recent Warehouse Activity Trail</h3>
            <p>Audit logging of receipts, dispatches, adjustments and exceptions.</p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => onNavigate('history')}
          >
            View Full Audit Log →
          </button>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>TIMESTAMP</th>
                <th>TYPE</th>
                <th>REFERENCE</th>
                <th>ACTIVITY DETAIL</th>
                <th>OPERATOR / ACTOR</th>
                <th>LOCATION</th>
              </tr>
            </thead>
            <tbody>
              {logs.slice(0, 5).map((log) => (
                <tr key={log.id}>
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
      </div>

      {/* Popups */}
      {allZonesOpen && <AllZonesModal onClose={() => setAllZonesOpen(false)} />}
      {newAdjOpen && <NewAdjustmentModal onClose={() => setNewAdjOpen(false)} />}
      {actionNotice && (
        <WarehouseConfirmModal
          title={actionNotice.title}
          description={actionNotice.desc}
          badgeText="Warehouse Sign-off Complete"
          onClose={() => setActionNotice(null)}
        />
      )}
    </div>
  )
}
