import { useState, useMemo } from 'react'
import { WarehouseIcon } from './WarehouseIcons'
import { formatWarehouseLocalDateTime } from '../data/expiryRulesAndSpecs'
import { downloadPackingSlipPdf } from '../utils/warehouseExport'
import { isWithinLastTwoDays } from './fulfillment/pickingRules'
import {
  useWarehouse,
  type PickingTask,
} from '../data/warehouseStore'

/**
 * Resolves a stored @username or @pool key into a readable staff member display name.
 */
function resolvePickingStaffName(
  rawStaff: string | undefined,
  assignableStaff: { username: string; displayName: string }[],
  demoStaff: { username?: string; name: string }[]
): string {
  const trimmed = rawStaff?.trim() ?? ''
  if (!trimmed || trimmed.toLowerCase() === '@pool') return 'Awaiting Staff Claim'
  const lookupKey = trimmed.replace(/^@/, '').toLowerCase()
  const matchedAssignable = assignableStaff.find(
    (m) => m.username.trim().toLowerCase() === lookupKey
  )
  if (matchedAssignable?.displayName) return matchedAssignable.displayName
  const matchedDemo = demoStaff.find(
    (m) =>
      m.username?.trim().toLowerCase() === lookupKey ||
      m.name.trim().toLowerCase() === lookupKey
  )
  if (matchedDemo?.name) return matchedDemo.name
  return trimmed.startsWith('@') ? trimmed.slice(1) : trimmed
}

type FulfillmentStageInfo = {
  label: string
  pillClass: string
  targetTab: 'picking' | 'dispatch' | 'completed' | null
  buttonLabel: string
}

const PICKING_STAGE_STATUSES = new Set([
  'Pending',
  'In Progress',
  'Picked',
  'Packing',
  'Packed',
  'Discrepancy',
])

const DISPATCH_STAGE_STATUSES = new Set(['Ready for Dispatch', 'On Hold'])

/** Active Picking & Packing rows remain visible only while progress is below 100%. */
const isActivePickingTask = (t: PickingTask): boolean =>
  PICKING_STAGE_STATUSES.has(t.status) && t.progress < 100

/**
 * Resolves which fulfillment stage tab an approved/dispatched branch request
 * currently sits in and provides the matching pill + direct navigation label.
 */
function resolveApprovedRequestStage(
  reqStatus: string,
  reqTasks: PickingTask[]
): FulfillmentStageInfo {
  if (reqStatus === 'Dispatched') {
    return {
      label: 'Completed Requests',
      pillClass: 'wm-status-pill--approved',
      targetTab: 'completed',
      buttonLabel: 'Go to Completed →',
    }
  }
  if (reqTasks.length === 0) {
    return {
      label: 'Awaiting Picking List',
      pillClass: 'wm-status-pill--pending',
      targetTab: null,
      buttonLabel: 'Create Picking List',
    }
  }
  if (reqTasks.every((t) => t.status === 'Completed')) {
    return {
      label: 'Completed Requests',
      pillClass: 'wm-status-pill--approved',
      targetTab: 'completed',
      buttonLabel: 'Go to Completed →',
    }
  }
  if (reqTasks.some(isActivePickingTask)) {
    return {
      label: 'Picking & Packing',
      pillClass: 'wm-status-pill--pending',
      targetTab: 'picking',
      buttonLabel: 'Go to Picking & Packing →',
    }
  }
  if (reqTasks.some((t) => DISPATCH_STAGE_STATUSES.has(t.status))) {
    return {
      label: 'Ready for Dispatch',
      pillClass: 'wm-status-pill--blue',
      targetTab: 'dispatch',
      buttonLabel: 'Go to Ready for Dispatch →',
    }
  }
  if (reqTasks.some((t) => PICKING_STAGE_STATUSES.has(t.status) && t.progress >= 100)) {
    return {
      label: 'Ready for Dispatch',
      pillClass: 'wm-status-pill--blue',
      targetTab: 'dispatch',
      buttonLabel: 'Go to Ready for Dispatch →',
    }
  }
  return {
    label: 'Picking & Packing',
    pillClass: 'wm-status-pill--pending',
    targetTab: 'picking',
    buttonLabel: 'Go to Picking & Packing →',
  }
}

export function RequestFulfillmentManagement() {
  const {
    requests, isRealMode,
    staff, assignableStaff = [],
    pickingTasks,
    createPickingList,
    holdDispatchTask,
    rejectDispatchTask,
    completeFulfillmentTask,
  } = useWarehouse()

  const [activeTab, setActiveTab] = useState<
    'approved' | 'picking' | 'dispatch' | 'completed'
  >('picking')

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All')

  // Modals state
  const [packingSlipTask, setPackingSlipTask] = useState<PickingTask | null>(null)
  const [dispatchInspectTask, setDispatchInspectTask] = useState<PickingTask | null>(null)
  const [rejectingDispatchTask, setRejectingDispatchTask] = useState<PickingTask | null>(null)
  const [dispatchRejectReason, setDispatchRejectReason] = useState('')
  const [holdingDispatchTask, setHoldingDispatchTask] = useState<PickingTask | null>(null)
  const [dispatchHoldReason, setDispatchHoldReason] = useState('')
  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null)

  const switchTab = (nextTab: 'approved' | 'picking' | 'dispatch' | 'completed') => {
    setSearchQuery('')
    setDepartmentFilter('All')
    setActiveTab(nextTab)
  }

  // Approved Requests stay in this active list for 2 days before rolling into History only.
  const approvedRequests = useMemo(() => {
    return requests.filter(
      (r) =>
        (r.status === 'Approved' || r.status === 'Dispatched') &&
        isWithinLastTwoDays(r.approvedAtUtc)
    )
  }, [requests])

  // Derived counts for tabs (aligned with visible 2-day operational window)
  const approvedCount = approvedRequests.length
  const activePickingCount = pickingTasks.filter(isActivePickingTask).length
  const readyDispatchCount = pickingTasks.filter(
    (t) =>
      t.status === 'Ready for Dispatch' ||
      t.status === 'On Hold' ||
      (PICKING_STAGE_STATUSES.has(t.status) && t.progress >= 100)
  ).length
  const completedCount = pickingTasks.filter(
    (t) => t.status === 'Completed' && isWithinLastTwoDays(t.dispatchedAtUtc || t.completedAtUtc)
  ).length

  // Departments list for filter
  const departments = isRealMode ? ['All', ...new Set(pickingTasks.map(t => t.department).filter(Boolean))] : [
    'All',
    'Zone A · Fruits & Vegetables',
    'Zone B · Meat & Seafood',
    'Zone C · Grocery & Dry Products',
    'Zone D · Dairy & Chilled Products',
    'Zone E · Frozen Products',
    'Zone F · Bakery & Prepared Food',
    'Zone G · Beverages',
    'Zone H · Personal Care & Health',
    'Zone I · Household Products',
    'Zone J · Other Products',
  ]

  // Filtered picking tasks
  const filteredTasks = useMemo(() => {
    return pickingTasks.filter((task) => {
      // Tab matching
      if (activeTab === 'picking') {
        if (!isActivePickingTask(task)) return false
      } else if (activeTab === 'dispatch') {
        const isReadyOrPacked100 =
          task.status === 'Ready for Dispatch' ||
          task.status === 'On Hold' ||
          (PICKING_STAGE_STATUSES.has(task.status) && task.progress >= 100)
        if (!isReadyOrPacked100) return false
      } else if (activeTab === 'completed') {
        if (task.status !== 'Completed') return false
        if (!isWithinLastTwoDays(task.dispatchedAtUtc || task.completedAtUtc)) return false
      }

      // Department filter (Picking & Packing only)
      if (activeTab === 'picking' && departmentFilter !== 'All' && (isRealMode
        ? task.department !== departmentFilter : !task.department.includes(departmentFilter.slice(0, 6)))) {
        return false
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const resolvedStaffName = resolvePickingStaffName(task.assignedStaff, assignableStaff, staff).toLowerCase()
        const match =
          task.id.toLowerCase().includes(q) ||
          task.requestId.toLowerCase().includes(q) ||
          task.branchName.toLowerCase().includes(q) ||
          task.productName.toLowerCase().includes(q) ||
          task.sku.toLowerCase().includes(q) ||
          task.barcode.includes(q) ||
          task.batchNumber.toLowerCase().includes(q) ||
          task.assignedStaff.toLowerCase().includes(q) ||
          resolvedStaffName.includes(q)
        if (!match) return false
      }

      return true
    })
  }, [pickingTasks, activeTab, departmentFilter, searchQuery, isRealMode, assignableStaff, staff])

  return (
    <section id="wm-section-requests-dispatch" className="wm-card wm-fulfillment-section" style={{ scrollMarginTop: '16px' }}>
      {/* Section Head */}
      <div className="wm-card-head">
        <div>
          <div className="wm-fulfillment-badge-title">
            <WarehouseIcon name="truck" size={18} />
            <h3 style={{ fontSize: '17px', fontWeight: 700, margin: 0 }}>
              Request Fulfillment Management
            </h3>
            <span className="wm-badge-pill">Picking & Packing</span>
          </div>
          <p style={{ marginTop: '4px' }}>
            Non-destructive extension for end-to-end stock reservation, staff assignment, FIFO/FEFO
            barcode scanning, verification, packing slips, and dispatch staging.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="wm-fulfillment-tabs-bar">
        <button
          type="button"
          className={`wm-fulfillment-tab ${activeTab === 'approved' ? 'active' : ''}`}
          onClick={() => switchTab('approved')}
        >
          <span>Approved Requests</span>
          <span className="wm-tab-count-badge">{approvedCount}</span>
        </button>

        <button
          type="button"
          className={`wm-fulfillment-tab ${activeTab === 'picking' ? 'active' : ''}`}
          onClick={() => switchTab('picking')}
        >
          <span>Picking & Packing</span>
          <span className="wm-tab-count-badge wm-tab-count-badge--blue">{activePickingCount}</span>
        </button>

        <button
          type="button"
          className={`wm-fulfillment-tab ${activeTab === 'dispatch' ? 'active' : ''}`}
          onClick={() => switchTab('dispatch')}
        >
          <span>Ready for Dispatch</span>
          <span className="wm-tab-count-badge wm-tab-count-badge--amber">
            {readyDispatchCount}
          </span>
        </button>

        <button
          type="button"
          className={`wm-fulfillment-tab ${activeTab === 'completed' ? 'active' : ''}`}
          onClick={() => switchTab('completed')}
        >
          <span>Completed Requests</span>
          <span className="wm-tab-count-badge wm-tab-count-badge--green">{completedCount}</span>
        </button>
      </div>

      {/* Action Notification Toast */}
      {actionSuccessNotice && (
        <div className="wm-fulfillment-notice wm-fade-in">
          <span>✓ {actionSuccessNotice}</span>
          <button
            type="button"
            className="wm-notice-close"
            onClick={() => setActionSuccessNotice(null)}
          >
            ×
          </button>
        </div>
      )}

      {/* TAB 1: Approved Requests */}
      {activeTab === 'approved' && (
        <div className="wm-fulfillment-content wm-fade-in">
          <div className="wm-subhead-banner">
            <div>
              <strong>Approved Branch Requisitions Ready for Picking Assignment</strong>
              <p>
                Stock is reserved in Central Warehouse bins. Assign warehouse staff to generate and
                release picking orders to the floor.
              </p>
            </div>
          </div>

          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Destination Branch</th>
                  <th>Units Approved</th>
                  <th>Approved Date &amp; Time</th>
                  <th>Fulfillment Stage</th>
                  <th>Stage Navigation</th>
                </tr>
              </thead>
              <tbody>
                {approvedRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="wm-empty-cell">
                      No approved requests awaiting picking allocation.
                    </td>
                  </tr>
                ) : (
                  approvedRequests.map((req) => {
                    const reqTasks = pickingTasks.filter((t) => t.requestId === req.id)
                    const stage = resolveApprovedRequestStage(req.status, reqTasks)
                    const approvedDisplay = req.approvedAtUtc
                      ? formatWarehouseLocalDateTime(req.approvedAtUtc)
                      : req.approvedAt || req.requestedDate
                    return (
                      <tr key={req.id}>
                        <td>
                          <strong>{req.id}</strong>
                          <small className="wm-d-block wm-td-muted">{req.requestedDate}</small>
                        </td>
                        <td>
                          <strong>
                            {req.branchCode} / {req.branchName}
                          </strong>
                        </td>
                        <td>
                          <strong>{req.totalUnits} units</strong>
                        </td>
                        <td>
                          <strong>{approvedDisplay}</strong>
                        </td>
                        <td>
                          <span className={`wm-status-pill ${stage.pillClass}`}>
                            {stage.label}
                          </span>
                        </td>
                        <td>
                          {stage.targetTab ? (
                            <button
                              type="button"
                              className="wm-btn wm-btn--outline wm-btn--xs"
                              onClick={() => {
                                setDepartmentFilter('All')
                                setSearchQuery(req.id)
                                setActiveTab(stage.targetTab!)
                              }}
                            >
                              {stage.buttonLabel}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="wm-btn wm-btn--primary wm-btn--xs"
                              onClick={async () => {
                                if ((await createPickingList(req.id, '@pool')) === false) return
                                setActionSuccessNotice(
                                  `Created Picking List for ${req.id}. Released to warehouse floor.`
                                )
                                setDepartmentFilter('All')
                                setSearchQuery(req.id)
                                setActiveTab('picking')
                              }}
                            >
                              {stage.buttonLabel}
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Picking & Packing (Read-only Monitoring Workspace for Manager) */}
      {activeTab === 'picking' && (
        <div className="wm-fulfillment-content wm-fade-in">
          {/* Filters Bar */}
          <div className="wm-filter-grid wm-fulfillment-filter-grid">
            <div className="wm-filter-field">
              <label>Search Picking & Packing</label>
              <div className="wm-search-wrap">
                <WarehouseIcon name="search" size={15} className="wm-search-icon" />
                <input
                  type="text"
                  placeholder="Search Picking ID, branch, product, SKU or staff…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="wm-filter-field">
              <label>Department</label>
              <select
                className="wm-select"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Picking ID</th>
                  <th>Destination Branch</th>
                  <th>Product &amp; SKU</th>
                  <th>Staff Member</th>
                  <th>Qty (Req / Packed / Rem)</th>
                  <th>Progress</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="wm-empty-cell">
                      No picking tasks match the selected criteria.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => {
                    const staffName = resolvePickingStaffName(task.assignedStaff, assignableStaff, staff)
                    const isUnclaimed = !task.assignedStaff || task.assignedStaff.toLowerCase() === '@pool'
                    return (
                      <tr key={task.id}>
                        <td>
                          <strong>{task.id}</strong>
                        </td>
                        <td>
                          <strong>{task.branchName}</strong>
                          <small className="wm-d-block wm-td-muted">{task.branchCode}</small>
                        </td>
                        <td>
                          <strong>{task.productName}</strong>
                          <small className="wm-d-block wm-td-muted">SKU: {task.sku}</small>
                        </td>
                        <td>
                          {isUnclaimed ? (
                            <span className="wm-td-muted">Awaiting Staff Claim</span>
                          ) : (
                            <span className="wm-staff-chip-btn" style={{ cursor: 'default' }}>
                              <WarehouseIcon name="user" size={13} />
                              <span>{staffName}</span>
                            </span>
                          )}
                        </td>
                        <td>
                          <strong>
                            {task.approvedQty} / {task.pickedQty} / {task.remainingQty}
                          </strong>
                          <small className="wm-d-block wm-td-muted">units</small>
                        </td>
                        <td>
                          <div className="wm-progress-bar-wrap">
                            <div className="wm-progress-bar">
                              <div
                                className="wm-progress-fill wm-progress-fill--blue"
                                style={{ width: `${task.progress}%` }}
                              />
                            </div>
                            <small>{task.progress}%</small>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Ready for Dispatch */}
      {activeTab === 'dispatch' && (
        <div className="wm-fulfillment-content wm-fade-in">
          <div className="wm-subhead-banner">
            <div>
              <strong>Staged Packages in Central Warehouse Dispatch Bays</strong>
              <p>
                Parcels packed with verified packing slips, staged at outbound bays awaiting delivery
                truck departure.
              </p>
            </div>
            {searchQuery.trim() && (
              <button
                type="button"
                className="wm-btn wm-btn--outline wm-btn--xs"
                onClick={() => setSearchQuery('')}
              >
                Filtered: {searchQuery} · Show All
              </button>
            )}
          </div>

          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Packing Slip ID</th>
                  <th>Destination Branch</th>
                  <th>Product</th>
                  <th>Quantity</th>
                  <th>Staff Member</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="wm-empty-cell">
                      No packages currently staged in dispatch bays.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => {
                    const staffName = resolvePickingStaffName(task.assignedStaff, assignableStaff, staff)
                    return (
                      <tr key={task.id}>
                        <td>
                          <strong>{task.packingSlipId || task.id}</strong>
                          {task.status === 'On Hold' && (
                            <small className="wm-d-block wm-text-danger">On Hold</small>
                          )}
                        </td>
                        <td>
                          <strong>{task.branchName}</strong>
                        </td>
                        <td>
                          <strong>{task.productName}</strong>
                          <small className="wm-d-block wm-td-muted">SKU: {task.sku}</small>
                        </td>
                        <td>
                          <strong>{task.approvedQty} units</strong>
                        </td>
                        <td>
                          <span className="wm-staff-chip-btn" style={{ cursor: 'default' }}>
                            <WarehouseIcon name="user" size={13} />
                            <span>{staffName}</span>
                          </span>
                        </td>
                        <td>
                          <div className="wm-btn-cluster">
                            <button
                              type="button"
                              className="wm-btn wm-btn--outline wm-btn--xs"
                              onClick={() => setDispatchInspectTask(task)}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="wm-btn wm-btn--success wm-btn--xs"
                              onClick={async () => {
                                if (await completeFulfillmentTask(task.id) === false) return
                                setActionSuccessNotice(
                                  `Approved & dispatched ${task.id} (${task.productName}) to ${task.branchName}.`
                                )
                                setActiveTab('completed')
                              }}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="wm-btn wm-btn--warning wm-btn--xs"
                              onClick={async () => {
                                if (task.status === 'On Hold') {
                                  if (await holdDispatchTask?.(task.id, '') === false) return
                                  setActionSuccessNotice(`Resumed dispatch readiness for ${task.id}.`)
                                } else {
                                  setDispatchHoldReason('')
                                  setHoldingDispatchTask(task)
                                }
                              }}
                            >
                              {task.status === 'On Hold' ? 'Resume' : 'Hold'}
                            </button>
                            <button
                              type="button"
                              className="wm-btn wm-btn--danger wm-btn--xs"
                              onClick={() => {
                                setDispatchRejectReason('')
                                setRejectingDispatchTask(task)
                              }}
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: Completed Requests */}
      {activeTab === 'completed' && (
        <div className="wm-fulfillment-content wm-fade-in">
          <div className="wm-subhead-banner">
            <div>
              <strong>Fulfilled & Completed Branch Shipments</strong>
              <p>
                Successfully picked, packed, dispatched and acknowledged branch transfers within the active 2-day window (older records remain in History).
              </p>
            </div>
            {searchQuery.trim() && (
              <button
                type="button"
                className="wm-btn wm-btn--outline wm-btn--xs"
                onClick={() => setSearchQuery('')}
              >
                Filtered: {searchQuery} · Show All
              </button>
            )}
          </div>

          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Fulfillment Ref</th>
                  <th>Request ID</th>
                  <th>Destination Branch</th>
                  <th>Product Delivered</th>
                  <th>Units</th>
                  <th>Fulfilled By</th>
                  <th>Packing Slip</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="wm-empty-cell">
                      No completed fulfillments logged.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => (
                    <tr key={task.id}>
                      <td>
                        <strong>{task.id}</strong>
                      </td>
                      <td>{task.requestId}</td>
                      <td>
                        <strong>{task.branchName}</strong>
                      </td>
                      <td>{task.productName}</td>
                      <td>
                        <strong>{task.approvedQty} units</strong>
                      </td>
                      <td>{resolvePickingStaffName(task.assignedStaff, assignableStaff, staff)}</td>
                      <td>
                        <button
                          type="button"
                          className="wm-link-text-btn"
                          onClick={() => setPackingSlipTask(task)}
                        >
                          {task.packingSlipId || task.id}
                        </button>
                      </td>
                      <td>
                        <span className="wm-status-pill wm-status-pill--approved">
                          <span className="wm-status-dot" />
                          Delivered & Completed
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 4: Packing Slip Modal */}
      {packingSlipTask && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setPackingSlipTask(null)}
        >
          <div className="wm-modal-card wm-modal-card--lg wm-packing-slip-modal">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setPackingSlipTask(null)}
            >
              ×
            </button>

            {/* Official Slip Printable Format */}
            <div className="wm-packing-slip-paper">
              <div className="wm-slip-header">
                <div>
                  <h2>AUREVIX LOGISTICS & WAREHOUSING</h2>
                  <small>{isRealMode ? 'CENTRAL WAREHOUSE (WH_001)' : 'CENTRAL WAREHOUSE FACILITY (WH_001) · WELLAWATHTHA, COLOMBO'}</small>
                </div>
                <div className="wm-slip-meta">
                  <strong className="wm-slip-id">
                    {packingSlipTask.packingSlipId || packingSlipTask.id}
                  </strong>
                  <span>DATE: {new Date().toLocaleDateString()}</span>
                </div>
              </div>

              <div className="wm-slip-dest-grid">
                <div>
                  <span className="wm-slip-label">DESTINATION BRANCH:</span>
                  <strong>{packingSlipTask.branchName}</strong>
                  <span>{isRealMode ? requests.find(r => r.id === packingSlipTask.requestId)?.destinationBay : 'Central Dispatch Allocation'}</span>
                </div>
                <div>
                  <span className="wm-slip-label">TIMELINE (STARTED / FINISHED):</span>
                  <strong>
                    Started: {packingSlipTask.startedAtUtc
                      ? formatWarehouseLocalDateTime(packingSlipTask.startedAtUtc)
                      : packingSlipTask.startedAt || 'Recorded'}
                  </strong>
                  <span>
                    Finished: {packingSlipTask.completedAtUtc
                      ? formatWarehouseLocalDateTime(packingSlipTask.completedAtUtc)
                      : packingSlipTask.completedAt || 'Recorded'}
                  </span>
                </div>
                <div>
                  <span className="wm-slip-label">HANDLED BY:</span>
                  <strong>{resolvePickingStaffName(packingSlipTask.assignedStaff, assignableStaff, staff)}</strong>
                  <span>Ref: {packingSlipTask.requestId}</span>
                </div>
              </div>

              {/* Items Table */}
              <table className="wm-slip-table">
                <thead>
                  <tr>
                    <th>Item Description</th>
                    <th>SKU</th>
                    <th>Expiry Date</th>
                    <th>Storage Location</th>
                    <th>Packed Qty</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>{packingSlipTask.productName}</strong>
                    </td>
                    <td>{packingSlipTask.sku}</td>
                    <td>{packingSlipTask.expiryDate || '—'}</td>
                    <td>{packingSlipTask.storageLocation || 'Central Warehouse'}</td>
                    <td>
                      <strong>{packingSlipTask.approvedQty} Units</strong>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="wm-slip-foot">
                {!isRealMode && <div className="wm-slip-qr-box">
                  <WarehouseIcon name="qr" size={54} />
                  <small>Scan for Digital Consignment Trail</small>
                </div>}
                <div className="wm-slip-signatures">
                  <div className="wm-slip-sig-line">
                    <span>{isRealMode ? 'Handled by' : 'Picked by'}: {resolvePickingStaffName(packingSlipTask.assignedStaff, assignableStaff, staff)}</span>
                  </div>
                  <div className="wm-slip-sig-line">
                    <span>{isRealMode ? 'Packing signature' : 'Packed by: Warehouse Fulfillment Staff'}</span>
                  </div>
                  <div className="wm-slip-sig-line">
                    <span>{isRealMode ? 'Authorization signature' : 'Authorized by: Sahiru Sheyan (Warehouse Manager)'}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="wm-modal-actions">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setPackingSlipTask(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                onClick={() => {
                  downloadPackingSlipPdf({
                    slipId: packingSlipTask.packingSlipId || packingSlipTask.id,
                    requestId: packingSlipTask.requestId,
                    branchName: packingSlipTask.branchName,
                    productName: packingSlipTask.productName,
                    sku: packingSlipTask.sku,
                    quantity: packingSlipTask.approvedQty,
                    pickedQty: packingSlipTask.pickedQty,
                    expiryDate: packingSlipTask.expiryDate || undefined,
                    staffName: resolvePickingStaffName(packingSlipTask.assignedStaff, assignableStaff, staff),
                    startedAt: packingSlipTask.startedAtUtc
                      ? formatWarehouseLocalDateTime(packingSlipTask.startedAtUtc)
                      : packingSlipTask.startedAt || undefined,
                    completedAt: packingSlipTask.completedAtUtc
                      ? formatWarehouseLocalDateTime(packingSlipTask.completedAtUtc)
                      : packingSlipTask.completedAt || undefined,
                    status: packingSlipTask.status,
                  })
                  setActionSuccessNotice(
                    `Downloaded PDF Packing Slip for ${packingSlipTask.packingSlipId || packingSlipTask.id}.`
                  )
                }}
              >
                <WarehouseIcon name="download" size={14} />
                <span>Download Packing Slip PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Ready Dispatch View & Manager Decision Modal */}
      {dispatchInspectTask && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setDispatchInspectTask(null)}
        >
          <div className="wm-modal-card" role="dialog" aria-label="Dispatch Review Details">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setDispatchInspectTask(null)}
            >
              ×
            </button>
            <div className="wm-modal-title-row">
              <div className="wm-modal-icon-badge">
                <WarehouseIcon name="request" size={20} />
              </div>
              <div>
                <h2>{dispatchInspectTask.requestId} · {dispatchInspectTask.branchName}</h2>
                <p className="wm-modal-sub">
                  Packing Slip: {dispatchInspectTask.packingSlipId || dispatchInspectTask.id} · Staff: {resolvePickingStaffName(dispatchInspectTask.assignedStaff, assignableStaff, staff)}
                </p>
              </div>
            </div>

            <div className="wm-callout-box">
              <div className="wm-callout-row">
                <span>Destination Branch</span>
                <strong>{dispatchInspectTask.branchName}</strong>
              </div>
              <div className="wm-callout-row">
                <span>Product &amp; SKU</span>
                <strong>{dispatchInspectTask.productName} ({dispatchInspectTask.sku})</strong>
              </div>
              <div className="wm-callout-row">
                <span>Packed Quantity</span>
                <strong>{dispatchInspectTask.approvedQty} units ({dispatchInspectTask.pickedQty} packed)</strong>
              </div>
              <div className="wm-callout-row">
                <span>Expiry Date</span>
                <strong>{dispatchInspectTask.expiryDate || 'Not recorded'}</strong>
              </div>
              <div className="wm-callout-row">
                <span>Picking Started Date &amp; Time</span>
                <strong>
                  {dispatchInspectTask.startedAtUtc
                    ? formatWarehouseLocalDateTime(dispatchInspectTask.startedAtUtc)
                    : dispatchInspectTask.startedAt || 'Not recorded'}
                </strong>
              </div>
              <div className="wm-callout-row">
                <span>Packing Completed Date &amp; Time</span>
                <strong>
                  {dispatchInspectTask.completedAtUtc
                    ? formatWarehouseLocalDateTime(dispatchInspectTask.completedAtUtc)
                    : dispatchInspectTask.completedAt || 'Not recorded'}
                </strong>
              </div>
              <div className="wm-callout-row">
                <span>Storage Location &amp; Barcode</span>
                <strong>{dispatchInspectTask.storageLocation} ({dispatchInspectTask.rackShelf}) · {dispatchInspectTask.barcode}</strong>
              </div>
            </div>

            {dispatchInspectTask.discrepancyNote && (
              <div className="wm-request-remark-note">
                <strong>Note:</strong> {dispatchInspectTask.discrepancyNote}
              </div>
            )}

            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => {
                  downloadPackingSlipPdf({
                    slipId: dispatchInspectTask.packingSlipId || dispatchInspectTask.id,
                    requestId: dispatchInspectTask.requestId,
                    branchName: dispatchInspectTask.branchName,
                    productName: dispatchInspectTask.productName,
                    sku: dispatchInspectTask.sku,
                    quantity: dispatchInspectTask.approvedQty,
                    pickedQty: dispatchInspectTask.pickedQty,
                    expiryDate: dispatchInspectTask.expiryDate || undefined,
                    staffName: resolvePickingStaffName(dispatchInspectTask.assignedStaff, assignableStaff, staff),
                    startedAt: dispatchInspectTask.startedAtUtc
                      ? formatWarehouseLocalDateTime(dispatchInspectTask.startedAtUtc)
                      : dispatchInspectTask.startedAt || undefined,
                    completedAt: dispatchInspectTask.completedAtUtc
                      ? formatWarehouseLocalDateTime(dispatchInspectTask.completedAtUtc)
                      : dispatchInspectTask.completedAt || undefined,
                    status: dispatchInspectTask.status,
                  })
                  setActionSuccessNotice(
                    `Downloaded PDF Packing Slip for ${dispatchInspectTask.packingSlipId || dispatchInspectTask.id}.`
                  )
                }}
              >
                <WarehouseIcon name="download" size={14} />
                <span>Packing Slip (PDF)</span>
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--danger"
                onClick={() => {
                  const target = dispatchInspectTask
                  setDispatchInspectTask(null)
                  setDispatchRejectReason('')
                  setRejectingDispatchTask(target)
                }}
              >
                Reject
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--warning"
                onClick={async () => {
                  const target = dispatchInspectTask
                  if (target.status === 'On Hold') {
                    if (await holdDispatchTask?.(target.id, '') === false) return
                    setDispatchInspectTask(null)
                    setActionSuccessNotice(`Resumed dispatch readiness for ${target.id}.`)
                  } else {
                    setDispatchInspectTask(null)
                    setDispatchHoldReason('')
                    setHoldingDispatchTask(target)
                  }
                }}
              >
                {dispatchInspectTask.status === 'On Hold' ? 'Resume Dispatch' : 'Hold'}
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--success"
                onClick={async () => {
                  const target = dispatchInspectTask
                  if (await completeFulfillmentTask(target.id) === false) return
                  setDispatchInspectTask(null)
                  setActionSuccessNotice(
                    `Approved & dispatched ${target.id} (${target.productName}) to ${target.branchName}.`
                  )
                  setActiveTab('completed')
                }}
              >
                Approve
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: Hold Staged Dispatch Modal */}
      {holdingDispatchTask && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setHoldingDispatchTask(null)}
        >
          <div className="wm-modal-card wm-modal-card--sm" style={{ textAlign: 'left', alignItems: 'stretch' }}>
            <h2>Hold Dispatch · {holdingDispatchTask.id}</h2>
            <p className="wm-modal-sub">
              {holdingDispatchTask.productName} ({holdingDispatchTask.approvedQty} units) for {holdingDispatchTask.branchName}
            </p>
            <label className="wm-label">
              HOLD REASON (OPTIONAL)
              <textarea
                rows={3}
                className="wm-textarea"
                placeholder="e.g. Awaiting transport vehicle allocation or final dock check..."
                value={dispatchHoldReason}
                onChange={(e) => setDispatchHoldReason(e.target.value)}
              />
            </label>
            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setHoldingDispatchTask(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--warning"
                onClick={async () => {
                  const target = holdingDispatchTask
                  if (await holdDispatchTask?.(target.id, dispatchHoldReason) === false) return
                  setHoldingDispatchTask(null)
                  setActionSuccessNotice(`Placed ${target.id} on hold.`)
                }}
              >
                Confirm Hold
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: Reject Staged Dispatch Modal */}
      {rejectingDispatchTask && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setRejectingDispatchTask(null)}
        >
          <div className="wm-modal-card wm-modal-card--sm" style={{ textAlign: 'left', alignItems: 'stretch' }}>
            <h2>Reject Dispatch · {rejectingDispatchTask.id}</h2>
            <p className="wm-modal-sub">
              {rejectingDispatchTask.productName} ({rejectingDispatchTask.approvedQty} units) · Reserved stock will be returned to inventory.
            </p>
            <label className="wm-label">
              REJECTION REASON
              <textarea
                rows={3}
                className="wm-textarea"
                placeholder="Enter reason for rejecting this dispatch..."
                value={dispatchRejectReason}
                onChange={(e) => setDispatchRejectReason(e.target.value)}
              />
            </label>
            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setRejectingDispatchTask(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--danger"
                onClick={async () => {
                  const target = rejectingDispatchTask
                  if (await rejectDispatchTask?.(target.id, dispatchRejectReason) === false) return
                  setRejectingDispatchTask(null)
                  setActionSuccessNotice(
                    `Rejected dispatch ${target.id} and restored ${target.approvedQty} units of ${target.sku} to stock.`
                  )
                }}
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
