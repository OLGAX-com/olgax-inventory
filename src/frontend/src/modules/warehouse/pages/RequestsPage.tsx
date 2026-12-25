import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type BranchRequest } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { RequestFulfillmentManagement } from '../components/RequestFulfillmentManagement'
import { downloadWarehouseCsv } from '../utils/warehouseExport'
import type { InboundPurchaseOrderApi } from '../../../services/api/warehouseService'

const replenishmentRows = [
  {
    id: 'RPL-2042',
    items: 'Araliya Rice 5kg, Kotmale Milk 1L',
    qty: '150 units',
    date: '18 Oct 2026',
    to: 'Sakith Wijesinghe',
    status: 'Approved',
  },
  {
    id: 'RPL-2041',
    items: 'Brown Sugar 1kg, Watawala Tea 200g',
    qty: '120 units · 160 units',
    date: '17 Oct 2026',
    to: 'Sakith Wijesinghe',
    status: 'In Progress',
  },
  {
    id: 'RPL-2040',
    items: 'Flour 1kg, Eggs 10pk',
    qty: '180 units',
    date: '15 Oct 2026',
    to: 'Sakith Wijesinghe',
    status: 'Received',
  },
]

const receivedRows = [
  {
    ref: 'RCV-2042',
    linked: 'RPL-2042',
    items: 'Araliya Rice 5kg, Kotmale Milk 1L',
    qty: '150 units',
    date: '19 Oct 2026',
    status: 'Received',
  },
  {
    ref: 'RCV-2041',
    linked: 'RPL-2041',
    items: 'Brown Sugar 1kg, Watawala Tea 200g',
    qty: '120 units · 160 units',
    date: '19 Oct 2026',
    status: 'Partially Received',
  },
  {
    ref: 'RCV-2040',
    linked: 'RPL-2040',
    items: 'Flour 1kg, Eggs 10pk',
    qty: '180 units',
    date: '18 Oct 2026',
    status: 'Received',
  },
]

const dispatchRows = [
  {
    ref: 'DSP-1042',
    branch: 'BR-012 / Negombo',
    code: 'BR-012',
    items: 'Keeri Samba Rice 5kg, Rich Life Milk 1L',
    qty: '100 units, ...',
    date: '20 Oct 2026',
    linked: 'BRQ-1042',
    status: 'Dispatched',
  },
  {
    ref: 'DSP-1041',
    branch: 'BR-010 / Kandy',
    code: 'BR-010',
    items: 'White Sugar 1kg, Zesta Tea 200g',
    qty: '95 units · 60 units',
    date: '20 Oct 2026',
    linked: 'BRQ-1041',
    status: 'In Transit',
  },
  {
    ref: 'DSP-1040',
    branch: 'BR-007 / Galle',
    code: 'BR-007',
    items: 'Wheat Flour 1kg, Eggs 10pk',
    qty: '90 units, ...',
    date: '19 Oct 2026',
    linked: 'BRQ-1040',
    status: 'Delivered',
  },
]

export function RequestsPage() {
  const {
    requests,
    pickingTasks,
    products,
    replenishments,
    goodsReceipts,
    inboundPurchaseOrders,
    approveBranchRequest,
    rejectBranchRequest,
    createReplenishmentRequest,
    receiveInboundGoods,
    isRealMode,
  } = useWarehouse()

  const [incomingSearch, setIncomingSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('All')
  const [filterStatus, setFilterStatus] = useState<string>('All')
  const [rplStatus, setRplStatus] = useState('All')
  const [rcvStatus, setRcvStatus] = useState('All')
  const [dspStatus, setDspStatus] = useState('All')

  const [selectedRequest, setSelectedRequest] = useState<BranchRequest | null>(null)
  const [rejectingRequest, setRejectingRequest] = useState<BranchRequest | null>(null)
  const [rejectReason, setRejectReason] = useState(
    isRealMode ? '' : 'Stock balance insufficient in central staging.',
  )
  const [confirmationNotice, setConfirmationNotice] = useState<{
    title: string
    desc: string
  } | null>(null)
  const [newRplOpen, setNewRplOpen] = useState(false)
  const [rplItemsInput, setRplItemsInput] = useState('')
  const [rplQtyInput, setRplQtyInput] = useState(isRealMode ? '' : '100 units')
  const [rplNotesInput, setRplNotesInput] = useState('')
  const [receiveModalOpen, setReceiveModalOpen] = useState(false)
  const [receiveRef, setReceiveRef] = useState('')
  const [receiveSupplier, setReceiveSupplier] = useState(isRealMode ? '' : 'Araliya Agro Mills')
  const [receiveSku, setReceiveSku] = useState(products[0]?.sku || (isRealMode ? '' : 'SKU-R25'))
  const [receiveQty, setReceiveQty] = useState(isRealMode ? '' : '50')
  const [submittingInbound, setSubmittingInbound] = useState(false)

  const displayReplenishments =
    isRealMode || replenishments.length > 0 ? replenishments : replenishmentRows
  const displayReceived = isRealMode || goodsReceipts.length > 0 ? goodsReceipts : receivedRows
  const displayDispatches = useMemo(() => {
    if (!isRealMode) return dispatchRows
    const dispatchedRequests = requests.filter((r) => r.status === 'Dispatched')
    return dispatchedRequests.map((req) => {
      const donePick = pickingTasks.find(
        (p) =>
          p.requestId === req.id && (p.status === 'Completed' || p.status === 'Ready for Dispatch'),
      )
      return {
        ref: donePick?.packingSlipId || req.id,
        branch: `${req.branchCode} / ${req.branchName}`,
        code: req.branchCode,
        items: req.items.map((i) => i.name).join(', '),
        qty: `${req.totalUnits} units`,
        date: req.requestedDate,
        linked: req.id,
        status: req.status === 'Dispatched' ? 'Dispatched' : 'In Transit',
      }
    })
  }, [isRealMode, requests, pickingTasks])

  const handleOpenReceiveOrder = (po: InboundPurchaseOrderApi) => {
    const firstPending = po.lines.find((l) => l.orderedQty > l.receivedQty) || po.lines[0]
    setReceiveRef(po.reference)
    setReceiveSupplier(po.supplierName)
    if (firstPending) {
      setReceiveSku(firstPending.productCode)
      setReceiveQty(String(Math.max(1, firstPending.orderedQty - firstPending.receivedQty)))
    }
    setReceiveModalOpen(true)
  }

  const handleSubmitReplenishment = async () => {
    if (!rplItemsInput.trim() || !rplQtyInput.trim() || submittingInbound) return
    setSubmittingInbound(true)
    try {
      await createReplenishmentRequest({
        items: rplItemsInput.trim(),
        quantities: rplQtyInput.trim(),
        purchasingOfficer: isRealMode ? undefined : 'Sakith Wijesinghe',
        notes: rplNotesInput.trim(),
      })
      setNewRplOpen(false)
      setRplItemsInput('')
      setRplNotesInput('')
      setConfirmationNotice({
        title: 'Replenishment Request Recorded',
        desc: 'The requisition is available in warehouse replenishment history.',
      })
    } catch {
      // The provider reports the failure. Leave the form and its draft open.
    } finally {
      setSubmittingInbound(false)
    }
  }

  const selectedOrder = inboundPurchaseOrders.find((po) => po.reference === receiveRef)
  const outstanding = selectedOrder?.lines.filter((line) => line.orderedQty > line.receivedQty)
  const orderLine = outstanding?.find((line) => line.productCode === receiveSku)
  const quantityLimit = orderLine ? orderLine.orderedQty - orderLine.receivedQty : undefined
  const validReference =
    selectedOrder ||
    displayReplenishments.some((r) => r.id === receiveRef.trim() && r.status !== 'Received')
  const validReceipt = Boolean(
    validReference &&
    receiveSupplier.trim() &&
    receiveSku &&
    Number.isSafeInteger(Number(receiveQty)) &&
    Number(receiveQty) > 0 &&
    (!selectedOrder || (orderLine && Number(receiveQty) <= (quantityLimit ?? 0))),
  )

  const handleSubmitReceiveGoods = async () => {
    if (submittingInbound || (isRealMode && !validReceipt)) return
    const skuTarget = receiveSku.trim()
    const qtyNum = Math.max(1, Number(receiveQty) || 1)
    const matchedProd = products.find((p) => p.sku.toLowerCase() === skuTarget.toLowerCase())
    setSubmittingInbound(true)
    try {
      await receiveInboundGoods({
        linkedReference: receiveRef.trim(),
        supplierName: receiveSupplier.trim(),
        lines: [
          {
            sku: matchedProd?.sku || skuTarget,
            productName: orderLine?.productName || matchedProd?.name || skuTarget,
            orderedQty: orderLine?.orderedQty ?? qtyNum,
            receivedQty: qtyNum,
          },
        ],
      })
      setReceiveModalOpen(false)
      setConfirmationNotice({
        title: 'Inbound Stock Received (GRN)',
        desc: `Recorded receipt of ${qtyNum} units of ${orderLine?.productName || matchedProd?.name || skuTarget}.`,
      })
    } catch {
      // The provider reports the failure. Leave the form and its draft open.
    } finally {
      setSubmittingInbound(false)
    }
  }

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

  const visibleReplenishments = displayReplenishments.filter(
    (r) => rplStatus === 'All' || r.status === rplStatus,
  )
  const visibleReceived = displayReceived.filter(
    (r) => rcvStatus === 'All' || r.status === rcvStatus,
  )
  const visibleDispatches = displayDispatches.filter(
    (r) => dspStatus === 'All' || r.status === dspStatus,
  )
  const pendingCount = requests.filter((r) => r.status === 'Pending').length

  const handleApprove = async (req: BranchRequest) => {
    if ((await approveBranchRequest(req.id)) === false) return
    setSelectedRequest(null)
    setConfirmationNotice({
      title: 'Branch Replenishment Approved',
      desc: `Approved ${req.totalUnits} units for ${req.branchName} (${req.id}). Review the picking list.`,
    })
  }

  const handleConfirmReject = async () => {
    if (!rejectingRequest) return
    if ((await rejectBranchRequest(rejectingRequest.id, rejectReason)) === false) return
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
        <span className="wm-breadcrumb-right">
          {isRealMode ? 'Warehouse operations' : 'Colombo, Sri Lanka'}
        </span>
      </div>

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Requests</h2>
          <p>
            Review branch requests, manage replenishment with Purchasing Manager, and track stock
            received and dispatched across branches.
          </p>
        </div>
      </div>

      {/* 8 KPI Cards in 2 rows of 4 (Figma 716:2903) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Total Stock SKUs</span>
            <img
              src="/figma-assets/warehouse/kpi-total-skus.svg"
              alt=""
              className="wm-metric-figma-icon"
            />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? products.length : '442'}</span>
          </div>
          <span className="wm-metric-foot">Product variants recorded in the warehouse</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">In Stock</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="box" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? products.filter((p) => p.status === 'In Stock').length : '411'}
            </span>
          </div>
          <span className="wm-metric-foot">SKUs with adequate stock</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Low Stock</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="exceptions" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? products.filter((p) => p.status === 'Low Stock').length : '26'}
            </span>
          </div>
          <span className="wm-metric-foot">Below reorder threshold</span>
        </div>

        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Out of Stock</span>
            <img
              src="/figma-assets/warehouse/kpi-out-stock.svg"
              alt=""
              className="wm-metric-figma-icon"
            />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? products.filter((p) => p.stock === 0).length : '05'}
            </span>
          </div>
          <span className="wm-metric-foot">SKUs with zero available stock</span>
        </div>

        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Branch Requests</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="request" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {String(isRealMode ? pendingCount : pendingCount + 10)}
            </span>
          </div>
          <span className="wm-metric-foot">Incoming requests from branches</span>
        </div>

        <div className="wm-metric-card wm-metric-card--teal">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Replenishment Requests</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="staff" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? replenishments.length : '30'}</span>
          </div>
          <span className="wm-metric-foot">
            {isRealMode ? 'Recorded for purchasing' : 'Sent to Purchasing Manager'}
          </span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Received Inventory</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="box" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? goodsReceipts.length : '05'}</span>
          </div>
          <span className="wm-metric-foot">Stock received via Purchasing Manager</span>
        </div>

        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Stock Sent</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="locations" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? displayDispatches.length : '09'}</span>
          </div>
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
              setConfirmationNotice({
                title: 'Requests CSV Exported',
                desc: 'Branch incoming request queue exported.',
              })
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
            <select
              className="wm-select"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
            >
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
            <select
              className="wm-select"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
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
              {isRealMode && filteredRequests.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={6}>
                    No branch requests match this view.
                  </td>
                </tr>
              )}
              {filteredRequests.map((req) => (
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
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
              Replenishment Requests to Purchasing Manager
            </h3>
            <p>Record warehouse requirements for purchasing review.</p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              onClick={() => {
                downloadWarehouseCsv(
                  `warehouse-replenishments-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['Replenishment ID', 'Items', 'Qty', 'Date', 'Purchasing Officer', 'Status'],
                  visibleReplenishments.map((r) => [r.id, r.items, r.qty, r.date, r.to, r.status]),
                )
                setConfirmationNotice({
                  title: 'Replenishment CSV Exported',
                  desc: 'Replenishment log exported to CSV.',
                })
              }}
            >
              <WarehouseIcon name="download" size={14} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              className="wm-btn wm-btn--primary wm-btn--sm"
              onClick={() => setNewRplOpen(true)}
            >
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
                className={`wm-pill-tab ${rplStatus === st ? 'active' : ''}`}
                onClick={() => setRplStatus(st)}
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
              {isRealMode && visibleReplenishments.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={5}>
                    No replenishment requests match this view.
                  </td>
                </tr>
              )}
              {visibleReplenishments.map((row) => (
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

      {/* Section 3: Received Inventory & Inbound Purchasing */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
              Received Inventory & Inbound Purchase Orders
            </h3>
            <p>Stock received from Purchasing Manager / Suppliers after replenishment approval.</p>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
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
            <button
              type="button"
              className="wm-btn wm-btn--primary wm-btn--sm"
              onClick={() => {
                setReceiveRef(
                  displayReplenishments.find((item) => item.status !== 'Received')?.id ||
                    (isRealMode ? '' : 'GRN-DIRECT'),
                )
                if (isRealMode) {
                  setReceiveSupplier('')
                  setReceiveQty('')
                }
                setReceiveSku(products[0]?.sku || (isRealMode ? '' : 'SKU-R25'))
                setReceiveModalOpen(true)
              }}
            >
              + Record Goods Receipt
            </button>
          </div>
        </div>

        {isRealMode && inboundPurchaseOrders.length > 0 && (
          <div style={{ marginBottom: '16px' }}>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 700,
                color: 'var(--wm-muted)',
                marginBottom: '8px',
              }}
            >
              LIVE PURCHASING ORDERS IN SYSTEM ({inboundPurchaseOrders.length})
            </div>
            <div className="wm-table-wrap">
              <table className="wm-table">
                <thead>
                  <tr>
                    <th>PO Reference</th>
                    <th>Supplier</th>
                    <th>Items Ordered</th>
                    <th>PO Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {inboundPurchaseOrders.map((po) => (
                    <tr key={po.id}>
                      <td>
                        <strong>{po.reference}</strong>
                      </td>
                      <td>{po.supplierName}</td>
                      <td>
                        {po.lines
                          .map((l) => `${l.productName} (${l.receivedQty}/${l.orderedQty})`)
                          .join(', ')}
                      </td>
                      <td>
                        <span className="wm-status-pill wm-status-pill--blue">{po.status}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="wm-btn wm-btn--outline wm-btn--xs"
                          disabled={
                            po.status === 'Draft' ||
                            po.status === 'Received' ||
                            !po.lines.some((line) => line.orderedQty > line.receivedQty)
                          }
                          onClick={() => handleOpenReceiveOrder(po)}
                        >
                          Receive Goods
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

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
              {isRealMode && visibleReceived.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={5}>
                    No goods receipts match this view.
                  </td>
                </tr>
              )}
              {visibleReceived.map((row) => (
                <tr key={row.ref}>
                  <td>
                    <strong>{row.ref}</strong>
                  </td>
                  <td className="wm-td-muted">{row.linked}</td>
                  <td>
                    <strong>{row.items}</strong>
                    <small className="wm-d-block wm-td-muted">{row.qty}</small>
                  </td>
                  <td className="wm-td-muted">{row.date}</td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        row.status === 'Received'
                          ? 'wm-status-pill--approved'
                          : 'wm-status-pill--pending'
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
                <th>{isRealMode ? 'Requested' : 'Date'}</th>
                <th>Linked Request</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {isRealMode && visibleDispatches.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={6}>
                    No dispatches match this view.
                  </td>
                </tr>
              )}
              {visibleDispatches.map((row) => (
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
                <h2>
                  {selectedRequest.id} · {selectedRequest.branchName}
                </h2>
                <p className="wm-modal-sub">
                  {selectedRequest.branchCode} · {selectedRequest.destinationBay} ·{' '}
                  {selectedRequest.requestedDate}
                </p>
              </div>
            </div>

            <div className="wm-callout-box">
              {selectedRequest.items.map((item) => (
                <div key={item.sku} className="wm-callout-row">
                  <span>
                    {item.name} ({item.sku})
                  </span>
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
          <div
            className="wm-modal-card wm-modal-card--sm"
            style={{ textAlign: 'left', alignItems: 'stretch' }}
          >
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
              <button type="button" className="wm-btn wm-btn--danger" onClick={handleConfirmReject}>
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {newRplOpen && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setNewRplOpen(false)}
        >
          <div
            className="wm-modal-card wm-modal-card--sm"
            style={{ textAlign: 'left', alignItems: 'stretch' }}
          >
            <h2>New Replenishment Request</h2>
            <label className="wm-label">
              ITEMS TO REPLENISH
              <input
                type="text"
                className="wm-input"
                placeholder="e.g. Keeri Samba Rice 5kg, Fresh Milk 1L"
                value={rplItemsInput}
                onChange={(e) => setRplItemsInput(e.target.value)}
              />
            </label>
            <label className="wm-label">
              QUANTITIES SUMMARY
              <input
                type="text"
                className="wm-input"
                value={rplQtyInput}
                onChange={(e) => setRplQtyInput(e.target.value)}
              />
            </label>
            <label className="wm-label">
              NOTES FOR PURCHASING
              <textarea
                rows={2}
                className="wm-textarea"
                value={rplNotesInput}
                onChange={(e) => setRplNotesInput(e.target.value)}
              />
            </label>
            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setNewRplOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                disabled={submittingInbound || !rplItemsInput.trim() || !rplQtyInput.trim()}
                onClick={() => void handleSubmitReplenishment()}
              >
                {submittingInbound
                  ? 'Saving…'
                  : isRealMode
                    ? 'Record request'
                    : 'Send to Purchasing'}
              </button>
            </div>
          </div>
        </div>
      )}

      {receiveModalOpen && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setReceiveModalOpen(false)}
        >
          <div
            className="wm-modal-card wm-modal-card--sm"
            style={{ textAlign: 'left', alignItems: 'stretch' }}
          >
            <h2>Record Inbound Goods Receipt (GRN)</h2>
            <label className="wm-label">
              LINKED PO / REPLENISHMENT REF
              <input
                type="text"
                className="wm-input"
                value={receiveRef}
                list="warehouse-references"
                onChange={(e) => {
                  const order = inboundPurchaseOrders.find((po) => po.reference === e.target.value)
                  if (order) handleOpenReceiveOrder(order)
                  else {
                    setReceiveRef(e.target.value)
                    if (selectedOrder) setReceiveSupplier('')
                  }
                }}
              />
              <datalist id="warehouse-references">
                {displayReplenishments
                  .filter((item) => item.status !== 'Received')
                  .map((item) => (
                    <option key={item.id} value={item.id} />
                  ))}
              </datalist>
            </label>
            <label className="wm-label">
              SUPPLIER NAME
              <input
                type="text"
                className="wm-input"
                value={receiveSupplier}
                readOnly={Boolean(selectedOrder)}
                onChange={(e) => setReceiveSupplier(e.target.value)}
              />
            </label>
            <label className="wm-label">
              PRODUCT SKU
              <select
                className="wm-select"
                value={receiveSku}
                onChange={(e) => {
                  setReceiveSku(e.target.value)
                  const line = outstanding?.find((item) => item.productCode === e.target.value)
                  if (line) setReceiveQty(String(line.orderedQty - line.receivedQty))
                }}
              >
                {outstanding
                  ? outstanding.map((line) => (
                      <option key={line.productCode} value={line.productCode}>
                        {line.productName} · {line.orderedQty - line.receivedQty} outstanding
                      </option>
                    ))
                  : products.map((p) => (
                      <option key={p.sku} value={p.sku}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
              </select>
            </label>
            <label className="wm-label">
              RECEIVED QUANTITY
              <input
                type="number"
                min={1}
                className="wm-input"
                value={receiveQty}
                max={quantityLimit}
                onChange={(e) => setReceiveQty(e.target.value)}
              />
            </label>
            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setReceiveModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                disabled={submittingInbound || (isRealMode && !validReceipt)}
                onClick={() => void handleSubmitReceiveGoods()}
              >
                {submittingInbound ? 'Recording…' : 'Confirm Goods Receipt'}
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
