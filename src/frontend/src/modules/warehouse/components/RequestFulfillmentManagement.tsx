import { useState, useMemo } from 'react'
import { WarehouseIcon } from './WarehouseIcons'
import {
  useWarehouse,
  type PickingTask,
  type WarehouseStaffMember,
} from '../data/warehouseStore'

export function RequestFulfillmentManagement() {
  const {
    requests, isRealMode,
    staff, assignableStaff = [],
    pickingTasks,
    approveBranchRequest,
    createPickingList,
    assignPickingStaff,
    startPickingTask,
    confirmPickedQty,
    reportPickingDiscrepancy,
    verifyPickingTask,
    startPackingTask,
    completePackingTask,
    markReadyForDispatch,
    holdDispatchTask,
    rejectDispatchTask,
    completeFulfillmentTask,
  } = useWarehouse()

  const [activeTab, setActiveTab] = useState<
    'incoming' | 'approved' | 'picking' | 'dispatch' | 'completed'
  >('picking')

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')

  // Modals state
  const [scanningTask, setScanningTask] = useState<PickingTask | null>(null)
  const [scannedBarcode, setScannedBarcode] = useState('')
  const [scanQty, setScanQty] = useState<number>(0)
  const [scanMessage, setScanMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(
    null
  )

  const [discrepancyTask, setDiscrepancyTask] = useState<PickingTask | null>(null)
  const [discrepancyReason, setDiscrepancyReason] = useState('Damaged in storage bin')
  const [discrepancySeverity, setDiscrepancySeverity] = useState<'High' | 'Medium' | 'Low'>('High')
  const [discrepancyNote, setDiscrepancyNote] = useState('')

  const [assigningTask, setAssigningTask] = useState<PickingTask | null>(null)
  const [selectedStaffName, setSelectedStaffName] = useState('')

  const [packingSlipTask, setPackingSlipTask] = useState<PickingTask | null>(null)
  const [dispatchInspectTask, setDispatchInspectTask] = useState<PickingTask | null>(null)
  const [rejectingDispatchTask, setRejectingDispatchTask] = useState<PickingTask | null>(null)
  const [dispatchRejectReason, setDispatchRejectReason] = useState('')
  const [holdingDispatchTask, setHoldingDispatchTask] = useState<PickingTask | null>(null)
  const [dispatchHoldReason, setDispatchHoldReason] = useState('')
  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null)

  // Derived counts for tabs
  const incomingCount = requests.filter((r) => r.status === 'Pending').length
  const approvedCount = requests.filter((r) => r.status === 'Approved').length
  const activePickingCount = pickingTasks.filter(
    (t) =>
      t.status === 'Pending' ||
      t.status === 'In Progress' ||
      t.status === 'Picked' ||
      t.status === 'Packing' ||
      t.status === 'Packed' ||
      t.status === 'Discrepancy'
  ).length
  const readyDispatchCount = pickingTasks.filter(
    (t) => t.status === 'Ready for Dispatch' || t.status === 'On Hold'
  ).length
  const completedCount = pickingTasks.filter((t) => t.status === 'Completed').length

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
        const isPickingStage =
          task.status === 'Pending' ||
          task.status === 'In Progress' ||
          task.status === 'Picked' ||
          task.status === 'Packing' ||
          task.status === 'Packed' ||
          task.status === 'Discrepancy'
        if (!isPickingStage) return false
      } else if (activeTab === 'dispatch') {
        if (task.status !== 'Ready for Dispatch' && task.status !== 'On Hold') return false
      } else if (activeTab === 'completed') {
        if (task.status !== 'Completed') return false
      }

      // Department filter
      if (departmentFilter !== 'All' && (isRealMode
        ? task.department !== departmentFilter : !task.department.includes(departmentFilter.slice(0, 6)))) {
        return false
      }

      // Status filter
      if (statusFilter !== 'All' && task.status !== statusFilter) {
        return false
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const match =
          task.id.toLowerCase().includes(q) ||
          task.requestId.toLowerCase().includes(q) ||
          task.branchName.toLowerCase().includes(q) ||
          task.productName.toLowerCase().includes(q) ||
          task.sku.toLowerCase().includes(q) ||
          task.barcode.includes(q) ||
          task.batchNumber.toLowerCase().includes(q) ||
          task.assignedStaff.toLowerCase().includes(q)
        if (!match) return false
      }

      return true
    })
  }, [pickingTasks, activeTab, departmentFilter, statusFilter, searchQuery, isRealMode])

  // Incoming Requests
  const incomingRequests = useMemo(() => {
    return requests.filter((r) => r.status === 'Pending')
  }, [requests])

  // Approved Requests
  const approvedRequests = useMemo(() => {
    return requests.filter((r) => r.status === 'Approved')
  }, [requests])

  // Scan handler
  const handleOpenScanner = (task: PickingTask) => {
    setScanningTask(task)
    setScannedBarcode('')
    setScanQty(task.remainingQty > 0 ? task.remainingQty : task.approvedQty)
    setScanMessage(null)
  }

  const handleVerifyBarcode = (overrideBarcode?: string) => {
    if (!scanningTask) return
    const code = isRealMode ? scannedBarcode.trim() : overrideBarcode || scanningTask.barcode
    setScannedBarcode(code)

    // FEFO check & expiration check
    const isExpired = isRealMode
      ? Boolean(scanningTask.expiryDate && scanningTask.expiryDate < new Date().toISOString().slice(0, 10))
      : new Date(scanningTask.expiryDate).getTime() < Date.now()
    if (isExpired) {
      setScanMessage({
        tone: 'red',
        text: `CRITICAL FEFO VIOLATION: Batch ${scanningTask.batchNumber} has expired on ${scanningTask.expiryDate}! Do not pick.`,
      })
      return
    }

    if (code === scanningTask.barcode) {
      setScanMessage({
        tone: 'green',
        text: `Barcode verified: ${code} · Batch ${scanningTask.batchNumber || 'not recorded'}.`,
      })
    } else {
      setScanMessage({
        tone: 'red',
        text: `Barcode mismatch: Expected ${scanningTask.barcode}, scanned ${code}.`,
      })
    }
  }

  const handleConfirmScan = async () => {
    if (!scanningTask) return
    if (!Number.isInteger(scanQty) || scanQty <= 0 || scanQty > scanningTask.remainingQty) {
      alert('Please enter a valid picked quantity.')
      return
    }
    if (await confirmPickedQty(scanningTask.id, scanningTask.pickedQty + scanQty) === false) return
    setActionSuccessNotice(
      `Confirmed picking of ${scanQty} units of ${scanningTask.productName} for ${scanningTask.id}.`
    )
    setScanningTask(null)
  }

  // Discrepancy handler
  const handleReportDiscrepancySubmit = async () => {
    if (!discrepancyTask) return
    const fullNote = `${discrepancyReason} (${discrepancySeverity} severity): ${discrepancyNote.trim() || 'Variance detected during picking inspection.'}`
    if (await reportPickingDiscrepancy(discrepancyTask.id, fullNote) === false) return
    setActionSuccessNotice(
      `Discrepancy reported for ${discrepancyTask.productName} (${discrepancyTask.id}). Flagged for quality inspection.`
    )
    setDiscrepancyTask(null)
    setDiscrepancyNote('')
  }

  // Assign staff handler
  const handleAssignStaffSubmit = async () => {
    if (!assigningTask || !selectedStaffName) return
    if (await assignPickingStaff(assigningTask.id, selectedStaffName) === false) return
    setActionSuccessNotice(`Assigned ${selectedStaffName} to ${assigningTask.id}.`)
    setAssigningTask(null)
    setSelectedStaffName('')
  }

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
          className={`wm-fulfillment-tab ${activeTab === 'incoming' ? 'active' : ''}`}
          onClick={() => setActiveTab('incoming')}
        >
          <span>Incoming Requests</span>
          <span className="wm-tab-count-badge">{incomingCount}</span>
        </button>

        <button
          type="button"
          className={`wm-fulfillment-tab ${activeTab === 'approved' ? 'active' : ''}`}
          onClick={() => setActiveTab('approved')}
        >
          <span>Approved Requests</span>
          <span className="wm-tab-count-badge">{approvedCount}</span>
        </button>

        <button
          type="button"
          className={`wm-fulfillment-tab ${activeTab === 'picking' ? 'active' : ''}`}
          onClick={() => setActiveTab('picking')}
        >
          <span>Picking & Packing</span>
          <span className="wm-tab-count-badge wm-tab-count-badge--blue">{activePickingCount}</span>
        </button>

        <button
          type="button"
          className={`wm-fulfillment-tab ${activeTab === 'dispatch' ? 'active' : ''}`}
          onClick={() => setActiveTab('dispatch')}
        >
          <span>Ready for Dispatch</span>
          <span className="wm-tab-count-badge wm-tab-count-badge--amber">
            {readyDispatchCount}
          </span>
        </button>

        <button
          type="button"
          className={`wm-fulfillment-tab ${activeTab === 'completed' ? 'active' : ''}`}
          onClick={() => setActiveTab('completed')}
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

      {/* TAB 1: Incoming Requests */}
      {activeTab === 'incoming' && (
        <div className="wm-fulfillment-content wm-fade-in">
          <div className="wm-subhead-banner">
            <div>
              <strong>Incoming Requisitions Awaiting Warehouse Stock Reservation</strong>
              <p>
                Branch stock requests received into Central Warehouse. Review and approve to
                initiate automated stock reservation and picking list generation.
              </p>
            </div>
          </div>

          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Destination Branch</th>
                  <th>Items & Qty</th>
                  <th>Priority</th>
                  <th>Bay Destination</th>
                  <th>Stock Reservation</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {incomingRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="wm-empty-cell">
                      No incoming requests pending review.
                    </td>
                  </tr>
                ) : (
                  incomingRequests.map((req) => (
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
                        <strong>{req.items.map((i) => `${i.name} (${i.qty})`).join(', ')}</strong>
                        <small className="wm-d-block wm-td-muted">{req.totalUnits} units total</small>
                      </td>
                      <td>
                        <span
                          className={`wm-status-pill ${
                            req.priority === 'Urgent'
                              ? 'wm-status-pill--error'
                              : 'wm-status-pill--neutral'
                          }`}
                        >
                          {req.priority}
                        </span>
                      </td>
                      <td>{req.destinationBay}</td>
                      <td>
                        <span className="wm-fefo-badge wm-fefo-badge--ok">{isRealMode ? 'Pending review' : 'Available in Staging'}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="wm-btn wm-btn--success wm-btn--xs"
                          onClick={async () => {
                            const defaultAssignee = assignableStaff[0] ? `@${assignableStaff[0].username}` : undefined
                            if (await approveBranchRequest(req.id, defaultAssignee) === false) return
                            setSearchQuery(req.id)
                            setActiveTab('picking')
                            setActionSuccessNotice(
                              `Approved ${req.id} for ${req.branchName} and created picking list tasks.`
                            )
                          }}
                        >
                          Approve
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Approved Requests */}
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
                  <th>Staging Bay</th>
                  <th>Picking List Status</th>
                  <th>Action</th>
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
                    const hasTasks = pickingTasks.some((t) => t.requestId === req.id)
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
                        <td>{req.destinationBay}</td>
                        <td>
                          {hasTasks ? (
                            (() => {
                              const reqTasks = pickingTasks.filter((t) => t.requestId === req.id)
                              const stageBadge = reqTasks.some((t) => t.status === 'On Hold')
                                ? { cls: 'wm-status-pill--pending', text: 'Dispatch On Hold' }
                                : reqTasks.some((t) => t.status === 'Ready for Dispatch')
                                ? { cls: 'wm-status-pill--approved', text: 'Ready for Dispatch' }
                                : reqTasks.some((t) => t.status === 'Packed')
                                ? { cls: 'wm-status-pill--blue', text: 'Packed · Staff Final Check' }
                                : reqTasks.some((t) => t.status === 'In Progress' || t.status === 'Picked' || t.status === 'Packing')
                                ? { cls: 'wm-status-pill--pending', text: 'Staff Picking & Packing' }
                                : { cls: 'wm-status-pill--approved', text: 'Assigned to Warehouse Staff' }
                              return (
                                <span className={`wm-status-pill ${stageBadge.cls}`}>
                                  {stageBadge.text}
                                </span>
                              )
                            })()
                          ) : (
                            <span className="wm-status-pill wm-status-pill--pending">
                              Ready for Picking List
                            </span>
                          )}
                        </td>
                        <td>
                          {hasTasks ? (
                            <button
                              type="button"
                              className="wm-btn wm-btn--outline wm-btn--xs"
                              onClick={() => {
                                setSearchQuery(req.id)
                                setActiveTab('picking')
                              }}
                            >
                              View in Picking →
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="wm-btn wm-btn--primary wm-btn--xs"
                              onClick={async () => {
                                if (await createPickingList(req.id) === false) return
                                setActionSuccessNotice(
                                  `Created Picking List for ${req.id}. Released to warehouse floor.`
                                )
                                setActiveTab('picking')
                              }}
                            >
                              Create Picking List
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

      {/* TAB 3: Picking & Packing (Core Interactive Workspace) */}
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
                  placeholder="Search List ID, SKU, product, barcode or staff…"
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

            <div className="wm-filter-field">
              <label>Status</label>
              <select
                className="wm-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All statuses</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Picked">Picked</option>
                <option value="Packing">Packing</option>
                <option value="Packed">Packed</option>
                <option value="Discrepancy">Discrepancy Reported</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Picking List ID / Req</th>
                  <th>Destination Branch</th>
                  <th>Product, SKU & Barcode</th>
                  <th>Batch / Expiry / FEFO</th>
                  <th>Storage Location</th>
                  <th>Assigned Staff</th>
                  <th>Qty (Apprv / Picked / Rem)</th>
                  <th>Progress</th>
                  <th>Status</th>
                  <th>Fulfillment Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="wm-empty-cell">
                      No picking tasks match the selected criteria.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => (
                    <tr key={task.id}>
                      <td>
                        <strong>{task.id}</strong>
                        <small className="wm-d-block wm-td-muted">{task.requestId}</small>
                      </td>
                      <td>
                        <strong>{task.branchName}</strong>
                        <small className="wm-d-block wm-td-muted">{task.branchCode}</small>
                      </td>
                      <td>
                        <strong>{task.productName}</strong>
                        <small className="wm-d-block wm-td-muted">
                          SKU: {task.sku} · Barcode: {task.barcode}
                        </small>
                      </td>
                      <td>
                        <strong>{task.batchNumber}</strong>
                        <small className="wm-d-block wm-td-muted">Exp: {task.expiryDate}</small>
                        {task.fefoCompliant && (
                          <span className="wm-fefo-badge wm-fefo-badge--ok">FEFO ✓ Verified</span>
                        )}
                      </td>
                      <td>
                        <strong>{task.storageLocation}</strong>
                        <small className="wm-d-block wm-td-muted">{task.rackShelf}</small>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="wm-staff-chip-btn"
                          onClick={() => { setSelectedStaffName(''); setAssigningTask(task) }}
                          title="Click to reassign staff"
                        >
                          <WarehouseIcon name="user" size={13} />
                        <span>{task.assignedStaff || 'Assign staff'}</span>
                        </button>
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
                      <td>
                        <span
                          className={`wm-status-pill ${
                            task.status === 'Packed'
                              ? 'wm-status-pill--approved'
                              : task.status === 'Picked'
                              ? 'wm-status-pill--blue'
                              : task.status === 'In Progress'
                              ? 'wm-status-pill--pending'
                              : task.status === 'Discrepancy'
                              ? 'wm-status-pill--error'
                              : 'wm-status-pill--neutral'
                          }`}
                        >
                          <span className="wm-status-dot" />
                          {task.status}
                        </span>
                        {task.discrepancyNote && (
                          <small className="wm-d-block wm-text-danger" style={{ fontSize: '10px' }}>
                            {task.discrepancyNote.slice(0, 32)}…
                          </small>
                        )}
                      </td>
                      <td>
                        <div className="wm-btn-cluster">
                          {task.status === 'Pending' && (
                            <button
                              type="button"
                              className="wm-btn wm-btn--primary wm-btn--xs"
                              onClick={() => startPickingTask(task.id)}
                            >
                              Start Picking
                            </button>
                          )}

                          {task.status === 'In Progress' && (
                            <>
                              <button
                                type="button"
                                className="wm-btn wm-btn--primary wm-btn--xs"
                                onClick={() => handleOpenScanner(task)}
                              >
                                <WarehouseIcon name="barcode" size={12} />
                                <span>Scan & Pick</span>
                              </button>
                              <button
                                type="button"
                                className="wm-btn wm-btn--outline wm-btn--xs"
                                onClick={() => setDiscrepancyTask(task)}
                                title="Report Damaged or Missing Stock"
                              >
                                Discrepancy
                              </button>
                            </>
                          )}

                          {task.status === 'Picked' && (
                            <>
                              <button
                                type="button"
                                className="wm-btn wm-btn--primary wm-btn--xs"
                                onClick={() => startPackingTask(task.id)}
                              >
                                Start Packing
                              </button>
                              <button
                                type="button"
                                className="wm-btn wm-btn--outline wm-btn--xs"
                                onClick={() => verifyPickingTask(task.id)}
                              >
                                Verify Items
                              </button>
                            </>
                          )}

                          {task.status === 'Packing' && (
                            <button
                              type="button"
                              className="wm-btn wm-btn--primary wm-btn--xs"
                              onClick={async () => {
                                if (await completePackingTask(task.id) === false) return
                                setActionSuccessNotice(
                                  `Packing completed for ${task.productName} (${task.id}). Slip generated.`
                                )
                              }}
                            >
                              Complete Packing
                            </button>
                          )}

                          {task.status === 'Packed' && (
                            <>
                              <button
                                type="button"
                                className="wm-btn wm-btn--outline wm-btn--xs"
                                onClick={() => setPackingSlipTask(task)}
                              >
                                <WarehouseIcon name="printer" size={12} />
                                <span>Slip</span>
                              </button>
                              <button
                                type="button"
                                className="wm-btn wm-btn--primary wm-btn--xs"
                                onClick={async () => {
                                  if (await markReadyForDispatch(task.id) === false) return
                                  setActionSuccessNotice(
                                    `Marked ${task.id} as Ready for Dispatch to ${task.branchName}.`
                                  )
                                }}
                              >
                                Ready Dispatch
                              </button>
                            </>
                          )}

                          {task.status === 'Discrepancy' && (
                            <button
                              type="button"
                              className="wm-btn wm-btn--outline wm-btn--xs"
                              onClick={async () => {
                                if (await startPickingTask(task.id) === false) return
                                setActionSuccessNotice(
                                  `Cleared discrepancy hold for ${task.id}. Resumed picking.`
                                )
                              }}
                            >
                              Resume Picking
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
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
          </div>

          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Packing Slip ID</th>
                  <th>Picking Ref</th>
                  <th>Destination Branch</th>
                  <th>Item / Quantity</th>
                  <th>Batch & Verification</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="wm-empty-cell">
                      No packages currently staged in dispatch bays.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => (
                    <tr key={task.id}>
                      <td>
                        <strong>{task.packingSlipId || task.id}</strong>
                        <small className="wm-d-block wm-td-muted">Slip verified</small>
                      </td>
                      <td>
                        <strong>{task.id}</strong>
                        <small className="wm-d-block wm-td-muted">{task.requestId}</small>
                      </td>
                      <td>
                        <strong>{task.branchName}</strong>
                        <small className="wm-d-block wm-td-muted">{task.branchCode}</small>
                      </td>
                      <td>
                        <strong>{task.productName}</strong>
                        <small className="wm-d-block wm-td-muted">{task.approvedQty} units · {task.assignedStaff || 'Warehouse Staff'}</small>
                      </td>
                      <td>
                        <span className="wm-fefo-badge wm-fefo-badge--ok">
                          Batch: {task.batchNumber} (FEFO ✓)
                        </span>
                      </td>
                      <td>
                        <span className={`wm-status-pill ${task.status === 'On Hold' ? 'wm-status-pill--pending' : 'wm-status-pill--blue'}`}>
                          <span className="wm-status-dot" />
                          {task.status}
                        </span>
                        {task.discrepancyNote && (
                          <small className="wm-d-block wm-td-muted">{task.discrepancyNote}</small>
                        )}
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
                  ))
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
                Successfully picked, packed, dispatched and acknowledged branch transfers with signed
                slips.
              </p>
            </div>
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
                      <td>{task.assignedStaff}</td>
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

      {/* MODAL 1: Barcode Scanner Modal with FIFO/FEFO Rules */}
      {scanningTask && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setScanningTask(null)}
        >
          <div className="wm-modal-card wm-modal-card--md wm-scanner-modal">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setScanningTask(null)}
            >
              ×
            </button>

            <div className="wm-modal-title-row">
              <div className="wm-modal-icon-badge">
                <WarehouseIcon name="barcode" size={22} />
              </div>
              <div>
                <h2>Barcode Product Scanner & FEFO Check</h2>
                <p className="wm-modal-sub">
                  Picking Verification for {scanningTask.id} · {scanningTask.productName}
                </p>
              </div>
            </div>

            {/* Simulated Optical Viewfinder */}
            {isRealMode ? <p>Use a keyboard scanner or enter the barcode printed on the item.</p> : <div className="wm-scanner-viewfinder">
              <div className="wm-scanner-laser-line" />
              <div className="wm-scanner-target-corners" />
              <WarehouseIcon name="barcode" size={48} className="wm-scanner-watermark" />
              <span className="wm-scanner-hint-text">Position barcode within scanner frame</span>
            </div>}

            {/* Product & FEFO Rule Card */}
            <div className="wm-scanner-info-card">
              <div className="wm-scanner-info-row">
                <span>SKU:</span>
                <strong>{scanningTask.sku}</strong>
              </div>
              <div className="wm-scanner-info-row">
                <span>Expected Barcode:</span>
                <code>{scanningTask.barcode}</code>
              </div>
              <div className="wm-scanner-info-row">
                <span>Earliest Batch (FEFO Rule):</span>
                <strong>
                  {scanningTask.batchNumber} (Expires: {scanningTask.expiryDate})
                </strong>
              </div>
              <div className="wm-scanner-info-row">
                <span>Pick Location:</span>
                <span>
                  {scanningTask.storageLocation} ({scanningTask.rackShelf})
                </span>
              </div>
              <div className="wm-scanner-info-row">
                <span>Quantity Needed:</span>
                <strong>
                  {scanningTask.remainingQty > 0
                    ? scanningTask.remainingQty
                    : scanningTask.approvedQty}{' '}
                  units
                </strong>
              </div>
            </div>

            {/* Scan Simulation Controls */}
            <div className="wm-form-group">
              <label>Scanned Barcode Value</label>
              <div className="wm-scan-input-group">
                <input
                  type="text"
                  className="wm-input"
                  placeholder="Enter or scan barcode…"
                  value={scannedBarcode}
                  onChange={(e) => { setScannedBarcode(e.target.value); setScanMessage(null) }}
                />
                <button
                  type="button"
                  className="wm-btn wm-btn--outline"
                  onClick={() => handleVerifyBarcode()}
                >
                  {isRealMode ? 'Verify barcode' : 'Simulate Laser Scan'}
                </button>
              </div>
            </div>

            {scanMessage && (
              <div
                className={`wm-scanner-alert wm-scanner-alert--${scanMessage.tone} wm-fade-in`}
              >
                {scanMessage.text}
              </div>
            )}

            <div className="wm-form-group">
              <label>Confirmed Picked Units</label>
              <input
                type="number"
                min={1}
                max={
                  scanningTask.remainingQty > 0
                    ? scanningTask.remainingQty
                    : scanningTask.approvedQty
                }
                className="wm-input"
                value={scanQty}
                onChange={(e) => setScanQty(Number(e.target.value))}
              />
            </div>

            <div className="wm-modal-actions">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setScanningTask(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                onClick={handleConfirmScan}
                disabled={!scannedBarcode || scannedBarcode !== scanningTask.barcode || (isRealMode && scanMessage?.tone !== 'green')}
              >
                Confirm & Pick Units
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Report Discrepancy Modal */}
      {discrepancyTask && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setDiscrepancyTask(null)}
        >
          <div className="wm-modal-card wm-modal-card--md">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setDiscrepancyTask(null)}
            >
              ×
            </button>

            <div className="wm-modal-title-row">
              <div className="wm-modal-icon-badge" style={{ background: '#fee2e2', color: '#ef4444' }}>
                <WarehouseIcon name="alert" size={22} />
              </div>
              <div>
                <h2>Report Picking Discrepancy</h2>
                <p className="wm-modal-sub">
                  Item: {discrepancyTask.productName} ({discrepancyTask.sku}) · {discrepancyTask.storageLocation}
                </p>
              </div>
            </div>

            <div className="wm-form-group">
              <label>Discrepancy Reason</label>
              <select
                className="wm-select"
                value={discrepancyReason}
                onChange={(e) => setDiscrepancyReason(e.target.value)}
              >
                <option value="Damaged in storage bin">Damaged in storage bin (Carton punctured/crushed)</option>
                <option value="Missing / Insufficient physical count">Missing / Insufficient physical count</option>
                <option value="Broken seal or packaging leak">Broken seal or packaging leak</option>
                <option value="Expired or near-expiry batch found">Expired or near-expiry batch found in bin</option>
                <option value="Barcode unreadable or label missing">Barcode unreadable or label missing</option>
              </select>
            </div>

            <div className="wm-form-group">
              <label>Severity Level</label>
              <div className="wm-pill-tabs">
                {(['High', 'Medium', 'Low'] as const).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    className={`wm-pill-tab ${discrepancySeverity === sev ? 'active' : ''}`}
                    onClick={() => setDiscrepancySeverity(sev)}
                  >
                    {sev} Severity
                  </button>
                ))}
              </div>
            </div>

            <div className="wm-form-group">
              <label>Investigation Notes & Bin Findings</label>
              <textarea
                className="wm-textarea"
                rows={3}
                placeholder="Describe variance or damage details for Quality Checker review…"
                value={discrepancyNote}
                onChange={(e) => setDiscrepancyNote(e.target.value)}
              />
            </div>

            <div className="wm-modal-actions">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setDiscrepancyTask(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--danger"
                onClick={handleReportDiscrepancySubmit}
              >
                Submit Discrepancy & Halt Task
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Assign Staff Modal */}
      {assigningTask && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setAssigningTask(null)}
        >
          <div className="wm-modal-card wm-modal-card--md">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setAssigningTask(null)}
            >
              ×
            </button>

            <div className="wm-modal-title-row">
              <div className="wm-modal-icon-badge">
                <WarehouseIcon name="user" size={22} />
              </div>
              <div>
                <h2>Assign Warehouse Staff Member</h2>
                <p className="wm-modal-sub">
                  Task: {assigningTask.id} · {assigningTask.productName} ({assigningTask.department})
                </p>
              </div>
            </div>

            <div className="wm-form-group">
              <label htmlFor="pick-owner">Select warehouse staff ({isRealMode ? assignableStaff.length : staff.length} members)</label>
              <select
                id="pick-owner"
                className="wm-select"
                value={selectedStaffName}
                onChange={(e) => setSelectedStaffName(e.target.value)}
              >
                <option value="">-- Choose Staff Member --</option>
                {isRealMode ? assignableStaff.map(member => (
                  <option key={member.username} value={'@' + member.username}>
                    {member.displayName} (@{member.username})
                  </option>
                )) : staff.map((member: WarehouseStaffMember) => (
                  <option key={member.id} value={member.name}>
                    {member.name} ({member.role} · {member.zone} · {member.shift} · {member.status})
                  </option>
                ))}
              </select>
              {isRealMode && !assignableStaff.length && <p>No eligible staff. Check account setup and warehouse assignment.</p>}
            </div>

            <div className="wm-modal-actions">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setAssigningTask(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                onClick={handleAssignStaffSubmit}
                disabled={!selectedStaffName || (isRealMode && !assignableStaff.some(member => '@' + member.username === selectedStaffName))}
              >
                Confirm Assignment
              </button>
            </div>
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
                  <strong>
                    {packingSlipTask.branchCode} — {packingSlipTask.branchName}
                  </strong>
                  <span>{isRealMode ? requests.find(r => r.id === packingSlipTask.requestId)?.destinationBay : 'Staging Bay: Dispatch Bay 02 · Route #04'}</span>
                </div>
                <div>
                  <span className="wm-slip-label">REQUISITION REF:</span>
                  <strong>{packingSlipTask.requestId}</strong>
                  <span>Picking List: {packingSlipTask.id}</span>
                </div>
                <div>
                  <span className="wm-slip-label">HANDLED BY:</span>
                  <strong>{packingSlipTask.assignedStaff}</strong>
                  <span>Warehouse Dispatch Operations</span>
                </div>
              </div>

              {/* Items Table */}
              <table className="wm-slip-table">
                <thead>
                  <tr>
                    <th>Item Description</th>
                    <th>SKU</th>
                    <th>Batch #</th>
                    <th>Expiry Date</th>
                    <th>Bin Location</th>
                    <th>Packed Qty</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>{packingSlipTask.productName}</strong>
                    </td>
                    <td>{packingSlipTask.sku}</td>
                    <td>{packingSlipTask.batchNumber}</td>
                    <td>{packingSlipTask.expiryDate || '—'}{!isRealMode && ' (FEFO ✓)'}</td>
                    <td>{packingSlipTask.storageLocation}</td>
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
                    <span>{isRealMode ? 'Assigned to' : 'Picked by'}: {packingSlipTask.assignedStaff || '—'}</span>
                  </div>
                  <div className="wm-slip-sig-line">
                    <span>{isRealMode ? 'Packing signature' : 'Packed by: Nimal Perera (Quality Lead)'}</span>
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
                  window.print()
                  setPackingSlipTask(null)
                }}
              >
                <WarehouseIcon name="printer" size={14} />
                <span>Print Packing Slip</span>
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
                  Packing Slip: {dispatchInspectTask.packingSlipId || dispatchInspectTask.id} · Staff: {dispatchInspectTask.assignedStaff || 'Warehouse Staff'} · Status: {dispatchInspectTask.status}
                </p>
              </div>
            </div>

            <div className="wm-callout-box">
              <div className="wm-callout-row">
                <span>Product &amp; SKU</span>
                <strong>{dispatchInspectTask.productName} ({dispatchInspectTask.sku})</strong>
              </div>
              <div className="wm-callout-row">
                <span>Packed Quantity</span>
                <strong>{dispatchInspectTask.approvedQty} units ({dispatchInspectTask.pickedQty} picked)</strong>
              </div>
              <div className="wm-callout-row">
                <span>Batch / Expiry</span>
                <strong>{dispatchInspectTask.batchNumber} · Exp {dispatchInspectTask.expiryDate || '—'}</strong>
              </div>
              <div className="wm-callout-row">
                <span>Location / Barcode</span>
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
                  const slipTask = dispatchInspectTask
                  setDispatchInspectTask(null)
                  setPackingSlipTask(slipTask)
                }}
              >
                <WarehouseIcon name="printer" size={14} />
                <span>Packing Slip</span>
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
                onClick={() => {
                  const target = dispatchInspectTask
                  setDispatchInspectTask(null)
                  setDispatchHoldReason('')
                  setHoldingDispatchTask(target)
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
