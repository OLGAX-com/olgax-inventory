import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type StockAdjustment } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { ExceptionDispositionModal, type ExceptionDispositionTarget } from '../components/ExceptionDispositionModal'
import { downloadWarehouseCsv } from '../utils/warehouseExport'
import {
  buildDamagedProductsRegister,
  buildExpiredProductsRegister,
  type DamagedProductRow,
  type ExpiredProductRow,
} from '../data/adjustmentRegisters'
import { formatWarehouseLocalDateTime, loadExceptionDispositions } from '../data/expiryRulesAndSpecs'

function classifyAdjustment(adj: StockAdjustment) {
  const reasonLower = adj.reason.toLowerCase()
  const locLower = adj.location.toLowerCase()
  const isInboundPurchasing =
    reasonLower.includes('purchasing') ||
    reasonLower.includes('inbound') ||
    reasonLower.includes('supplier') ||
    reasonLower.includes('short delivery') ||
    locLower.includes('inbound') ||
    locLower.includes('receiving')

  const requestType = isInboundPurchasing
    ? 'Inbound Purchasing Discrepancy'
    : 'Warehouse Stock Adjustment'

  const isDamaged =
    reasonLower.includes('damag') ||
    reasonLower.includes('tear') ||
    reasonLower.includes('spoil') ||
    reasonLower.includes('spillage') ||
    reasonLower.includes('expir')

  const discrepancyLabel = isDamaged
    ? `Damaged Stock (${adj.reason})`
    : adj.variance < 0
    ? `Short Supply (${Math.abs(adj.variance)} units short · ${adj.reason})`
    : adj.variance > 0
    ? `Excess Stock Received (+${adj.variance} units extra · ${adj.reason})`
    : adj.reason

  const varianceSuffix =
    adj.variance < 0
      ? `(${Math.abs(adj.variance)} units short)`
      : adj.variance > 0
      ? `(+${adj.variance} units extra)`
      : '(matched)'

  return { requestType, isDamaged, discrepancyLabel, varianceSuffix }
}

export function AdjustmentsPage() {
  const {
    adjustments,
    exceptions,
    products,
    staff,
    profile,
    expiryRules,
    exceptionDispositions = [],
    approveStockAdjustment,
    rejectStockAdjustment,
    resolveException,
    approveException,
    rejectException,
    writeOffExpiredException,
    refreshWarehouse,
    syncLoading,
    isRealMode,
  } = useWarehouse()

  const [search, setSearch] = useState('')
  const [requestTypeFilter, setRequestTypeFilter] = useState<string>('All')
  const [reqRowsPerPage, setReqRowsPerPage] = useState(4)
  const [reqPage, setReqPage] = useState(1)
  const [reviewModalAdjId, setReviewModalAdjId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [confirmNotice, setConfirmNotice] = useState<{ title: string; desc: string } | null>(null)

  const [historySearch, setHistorySearch] = useState('')
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'All' | 'Approved' | 'Rejected' | 'Recount Requested'>('All')
  const [historyRowsPerPage, setHistoryRowsPerPage] = useState(4)
  const [historyPage, setHistoryPage] = useState(1)

  const [damagedSearch, setDamagedSearch] = useState('')
  const [damagedSourceFilter, setDamagedSourceFilter] = useState<'All' | 'Damaged by Supplier' | 'Damaged Inside Warehouse'>('All')
  const [damagedStatusFilter, setDamagedStatusFilter] = useState('All')
  const [damagedRowsPerPage, setDamagedRowsPerPage] = useState(4)
  const [damagedPage, setDamagedPage] = useState(1)

  const [expiredSearch, setExpiredSearch] = useState('')
  const [expiredSourceFilter, setExpiredSourceFilter] = useState<'All' | 'Expired by Supplier' | 'Expired Inside Warehouse'>('All')
  const [expiredStatusFilter, setExpiredStatusFilter] = useState('All')
  const [expiredRowsPerPage, setExpiredRowsPerPage] = useState(4)
  const [expiredPage, setExpiredPage] = useState(1)
  const [registerModal, setRegisterModal] = useState<
    | { kind: 'Damaged'; row: DamagedProductRow }
    | { kind: 'Expired'; row: ExpiredProductRow }
    | null
  >(null)
  const [damagedDispositionTarget, setDamagedDispositionTarget] = useState<ExceptionDispositionTarget | null>(null)
  const [, setDemoDispTick] = useState(0)

  const damagedDispositionIds = isRealMode
    ? new Set(exceptionDispositions.map((d) => d.exceptionId))
    : (() => {
        const store = loadExceptionDispositions()
        return new Set([
          ...store.quickDeals.map((d) => d.exceptionId),
          ...store.disposals.map((d) => d.exceptionId),
          ...store.returns.map((d) => d.exceptionId),
          ...store.charities.map((d) => d.exceptionId),
        ])
      })()

  const damagedRows = buildDamagedProductsRegister({
    exceptions,
    adjustments,
    products,
    dispositionExceptionIds: damagedDispositionIds,
  })

  const expiredRows = useMemo(
    () => buildExpiredProductsRegister({ exceptions, adjustments, products, expiryRules }),
    [exceptions, adjustments, products, expiryRules]
  )

  const damagedStatuses = useMemo(
    () => ['All', ...Array.from(new Set(damagedRows.map((r) => r.status)))],
    [damagedRows]
  )

  const expiredStatuses = useMemo(
    () => ['All', ...Array.from(new Set(expiredRows.map((r) => r.status)))],
    [expiredRows]
  )

  const filteredDamaged = useMemo(() => {
    const q = damagedSearch.trim().toLowerCase()
    return damagedRows.filter((row) => {
      const matchSearch =
        q === '' ||
        row.id.toLowerCase().includes(q) ||
        row.product.toLowerCase().includes(q) ||
        row.sku.toLowerCase().includes(q) ||
        row.supplier.toLowerCase().includes(q) ||
        row.reportedBy.toLowerCase().includes(q) ||
        row.details.toLowerCase().includes(q)
      const matchSource = damagedSourceFilter === 'All' || row.category === damagedSourceFilter
      const matchStatus = damagedStatusFilter === 'All' || row.status === damagedStatusFilter
      return matchSearch && matchSource && matchStatus
    })
  }, [damagedRows, damagedSearch, damagedSourceFilter, damagedStatusFilter])

  const damagedTotalPages = Math.max(1, Math.ceil(filteredDamaged.length / damagedRowsPerPage))
  const safeDamagedPage = Math.min(damagedPage, damagedTotalPages)
  const pagedDamaged = filteredDamaged.slice(
    (safeDamagedPage - 1) * damagedRowsPerPage,
    safeDamagedPage * damagedRowsPerPage
  )

  const filteredExpired = useMemo(() => {
    const q = expiredSearch.trim().toLowerCase()
    return expiredRows.filter((row) => {
      const matchSearch =
        q === '' ||
        row.id.toLowerCase().includes(q) ||
        row.product.toLowerCase().includes(q) ||
        row.sku.toLowerCase().includes(q) ||
        row.supplier.toLowerCase().includes(q) ||
        row.reportedBy.toLowerCase().includes(q) ||
        row.details.toLowerCase().includes(q)
      const matchSource = expiredSourceFilter === 'All' || row.category === expiredSourceFilter
      const matchStatus = expiredStatusFilter === 'All' || row.status === expiredStatusFilter
      return matchSearch && matchSource && matchStatus
    })
  }, [expiredRows, expiredSearch, expiredSourceFilter, expiredStatusFilter])

  const expiredTotalPages = Math.max(1, Math.ceil(filteredExpired.length / expiredRowsPerPage))
  const safeExpiredPage = Math.min(expiredPage, expiredTotalPages)
  const pagedExpired = filteredExpired.slice(
    (safeExpiredPage - 1) * expiredRowsPerPage,
    safeExpiredPage * expiredRowsPerPage
  )

  const getReporterDisplayName = useMemo(() => {
    const byUsername = new Map<string, string>()
    for (const member of staff) {
      if (member.username && member.name) {
        byUsername.set(member.username.trim().toLowerCase(), member.name.trim())
      }
    }
    return (adj: StockAdjustment): string => {
      if (adj.reportedByName && adj.reportedByName.trim() && adj.reportedByName.trim().toLowerCase() !== adj.reportedBy.trim().toLowerCase()) {
        return adj.reportedByName.trim()
      }
      const key = adj.reportedBy.trim().toLowerCase()
      if (byUsername.has(key)) return byUsername.get(key)!
      if (adj.reportedByName && adj.reportedByName.trim()) return adj.reportedByName.trim()
      if (profile.name && key && profile.name.toLowerCase().includes(key)) return profile.name
      return adj.reportedBy
    }
  }, [staff, profile])

  const pendingAdjustments = useMemo(
    () => adjustments.filter((a) => a.status === 'Pending Review'),
    [adjustments]
  )

  const historyAdjustments = useMemo(
    () => adjustments.filter((a) => a.status !== 'Pending Review'),
    [adjustments]
  )

  const filteredPending = useMemo(() => {
    const q = search.trim().toLowerCase()
    return pendingAdjustments.filter((a) => {
      const info = classifyAdjustment(a)
      const reporterName = getReporterDisplayName(a).toLowerCase()
      const matchSearch =
        q === '' ||
        a.id.toLowerCase().includes(q) ||
        a.product.toLowerCase().includes(q) ||
        a.sku.toLowerCase().includes(q) ||
        a.reportedBy.toLowerCase().includes(q) ||
        reporterName.includes(q) ||
        a.reason.toLowerCase().includes(q)
      const matchType = requestTypeFilter === 'All' || info.requestType === requestTypeFilter
      return matchSearch && matchType
    })
  }, [pendingAdjustments, search, requestTypeFilter, getReporterDisplayName])

  const reqTotalPages = Math.max(1, Math.ceil(filteredPending.length / reqRowsPerPage))
  const safeReqPage = Math.min(reqPage, reqTotalPages)
  const pagedPending = filteredPending.slice(
    (safeReqPage - 1) * reqRowsPerPage,
    safeReqPage * reqRowsPerPage
  )

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase()
    return historyAdjustments.filter((a) => {
      const reporterName = getReporterDisplayName(a).toLowerCase()
      const matchSearch =
        q === '' ||
        a.id.toLowerCase().includes(q) ||
        a.product.toLowerCase().includes(q) ||
        a.sku.toLowerCase().includes(q) ||
        a.reportedBy.toLowerCase().includes(q) ||
        reporterName.includes(q) ||
        a.reason.toLowerCase().includes(q)
      const matchStatus = historyStatusFilter === 'All' || a.status === historyStatusFilter
      return matchSearch && matchStatus
    })
  }, [historyAdjustments, historySearch, historyStatusFilter, getReporterDisplayName])

  const historyTotalPages = Math.max(1, Math.ceil(filteredHistory.length / historyRowsPerPage))
  const safeHistoryPage = Math.min(historyPage, historyTotalPages)
  const pagedHistory = filteredHistory.slice(
    (safeHistoryPage - 1) * historyRowsPerPage,
    safeHistoryPage * historyRowsPerPage
  )

  const modalAdj: StockAdjustment | undefined = reviewModalAdjId
    ? adjustments.find((a) => a.id === reviewModalAdjId)
    : undefined

  const modalInfo = modalAdj ? classifyAdjustment(modalAdj) : null

  const pendingCount = adjustments.filter((a) => a.status === 'Pending Review').length
  const approvedCount = adjustments.filter((a) => a.status === 'Approved').length
  const rejectedCount = adjustments.filter((a) => a.status === 'Rejected').length
  const damageOrShortCount = adjustments.filter(
    (a) => a.variance !== 0 || /damag|short|missing|spillage|tear/i.test(a.reason)
  ).length

  const handleApprove = async (adj: StockAdjustment) => {
    if (await approveStockAdjustment(adj.id) === false) return
    setReviewModalAdjId(null)
    setConfirmNotice({
      title: 'Stock Adjustment Approved',
      desc: `Inventory ledger & product history updated for ${adj.product} (${adj.recordedQty} → ${adj.countedQty} units). Moved to Stock Correction History.`,
    })
  }

  const handleReject = async (adj: StockAdjustment) => {
    if (await rejectStockAdjustment(adj.id) === false) return
    setRejectReason('')
    setReviewModalAdjId(null)
    setConfirmNotice({
      title: 'Adjustment Rejected',
      desc: `Count adjustment ${adj.id} was rejected without altering live balance and moved to Stock Correction History.`,
    })
  }

  const openDamagedDispositionModal = (row: DamagedProductRow, alreadyApprovedOverride?: boolean) => {
    const matchedProd = products.find((p) => p.sku.toUpperCase() === row.sku.toUpperCase())
    const isInsideWarehouse = row.category === 'Damaged Inside Warehouse'
    const isAlreadyApproved = alreadyApprovedOverride ?? row.status === 'Approved'
    setDamagedDispositionTarget({
      exceptionId: row.id,
      sku: row.sku,
      productName: row.product,
      qty: Math.max(1, row.qty),
      issueLabel: row.category,
      dueOrDetailText: row.reason ? `${row.reason} · ${row.location}` : row.location,
      expiryDate: matchedProd?.expiry || '—',
      allowedModes: ['quick_deal', 'disposal', 'return', 'charity'],
      defaultMode: 'quick_deal',
      deductWarehouseStock: isInsideWarehouse && !isAlreadyApproved,
      stockAlreadyDeducted: isInsideWarehouse && isAlreadyApproved,
      allowSkip: true,
    })
  }

  const handleApproveRegisterRow = async (
    row: DamagedProductRow | ExpiredProductRow,
    kindLabel: 'Damaged' | 'Expired'
  ) => {
    if (kindLabel === 'Damaged') {
      const damagedRow = row as DamagedProductRow
      if (damagedRow.sourceKind === 'Exception') {
        if (!approveException || (await approveException(damagedRow.id)) === false) return
      } else if (damagedRow.sourceKind === 'Adjustment') {
        if ((await approveStockAdjustment(damagedRow.id)) === false) return
      }
      setRegisterModal(null)
      openDamagedDispositionModal(damagedRow, true)
      return
    }
    if (row.sourceKind === 'Exception') {
      if (!approveException || (await approveException(row.id)) === false) return
      setRegisterModal(null)
      setConfirmNotice({
        title: 'Expired Report Approved',
        desc: `${row.id} (${row.product} · ${row.qty} ${row.unit}) approved and removed from Expired Products Details. If not already listed in Exceptions → Exception Register, it has been added there for Disposal / Return / Charity.`,
      })
      return
    }
    if (row.sourceKind === 'Adjustment') {
      if ((await approveStockAdjustment(row.id)) === false) return
      setRegisterModal(null)
      setConfirmNotice({
        title: `${kindLabel} Adjustment Approved`,
        desc: `Adjustment ${row.id} for ${row.product} approved and ledger updated.`,
      })
      return
    }
    if (row.sourceKind === 'Inventory Monitor' && 'expiryDate' in row) {
      if (!writeOffExpiredException || (await writeOffExpiredException({
        sku: row.sku,
        qty: row.qty,
        expiryDate: row.expiryDate,
        reason: row.reason || 'Expired Stock',
        source: 'Within the Warehouse',
        deferRemovalToExceptionsRegister: true,
      })) === false) return
      setRegisterModal(null)
      setConfirmNotice({
        title: 'Expired Report Approved',
        desc: `${row.product} (${row.sku}) removed from Expired Products Details. It remains in Exceptions → Exception Register for Disposal / Return / Charity.`,
      })
    }
  }

  const handleRejectRegisterRow = async (
    row: DamagedProductRow | ExpiredProductRow,
    kindLabel: 'Damaged' | 'Expired'
  ) => {
    if (row.sourceKind === 'Exception') {
      if (!rejectException || (await rejectException(row.id)) === false) return
      setRegisterModal(null)
      setConfirmNotice({
        title: `${kindLabel} Report Rejected`,
        desc: `${row.id} (${row.product}) was rejected. Recorded warehouse stock remains unchanged.`,
      })
      return
    }
    if (row.sourceKind === 'Adjustment') {
      if ((await rejectStockAdjustment(row.id)) === false) return
      setRegisterModal(null)
      setConfirmNotice({
        title: `${kindLabel} Adjustment Rejected`,
        desc: `Adjustment ${row.id} for ${row.product} rejected without changing live balance.`,
      })
      return
    }
    if (row.sourceKind === 'Inventory Monitor' && 'expiryDate' in row) {
      if (!writeOffExpiredException || (await writeOffExpiredException({
        sku: row.sku,
        qty: row.qty,
        expiryDate: row.expiryDate,
        reason: row.reason || 'Expired Stock',
        source: 'Within the Warehouse',
        reject: true,
      })) === false) return
      setRegisterModal(null)
      setConfirmNotice({
        title: 'Expired Write-off Rejected',
        desc: `${row.product} (${row.sku}) rejected without removing live inventory.`,
      })
    }
  }

  const resolveStaffDisplayName = (rawName: string): string => {
    if (!rawName) return 'Warehouse Staff'
    const key = rawName.trim().toLowerCase()
    const matched = staff.find(
      (m) => m.username?.trim().toLowerCase() === key || m.name.trim().toLowerCase() === key
    )
    if (matched?.name) return matched.name
    if (profile.name && key && profile.name.toLowerCase().includes(key)) return profile.name
    return rawName
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-breadcrumb-bar">
        <span className="wm-breadcrumb-left">
          <WarehouseIcon name="inventory" size={14} />
          AUREVIX Central Warehouse
        </span>
        <span className="wm-breadcrumb-right">{isRealMode ? 'Warehouse operations' : 'Colombo, Sri Lanka'}</span>
      </div>

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Stock Adjustments</h2>
          <p>
            Review physical stock counts, inbound Purchasing delivery variances, and damage or short-supply scans reported by warehouse staff.
          </p>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Pending Stock Corrections</span>
            <img src="/figma-assets/warehouse/kpi-pending-req.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String((isRealMode ? pendingCount : pendingCount + 6)).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">Awaiting manager approval</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Approved Corrections</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="box" size={22} /></span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String((isRealMode ? approvedCount : approvedCount + 10)).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">Recorded stock updated</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Rejected Corrections</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber"><WarehouseIcon name="exceptions" size={22} /></span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String((isRealMode ? rejectedCount : rejectedCount + 2)).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">Recorded stock unchanged</span>
        </div>

        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Damage &amp; Shortage Variances</span>
            <img src="/figma-assets/warehouse/kpi-out-stock.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{String(damageOrShortCount).padStart(2, '0')}</span>
          </div>
          <span className="wm-metric-foot">Short deliveries, damaged or missing stock</span>
        </div>
      </div>

      {/* Card 1: Stock Correction Requests + Inline Review Panel */}
      <section id="wm-section-adjustments-corrections" className="wm-card" style={{ scrollMarginTop: '16px' }}>
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock Correction Requests</h3>
            <p>Review inbound Purchasing delivery differences, staff scan counts, and damage/shortage reasons before approving stock updates.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              onClick={() => void refreshWarehouse()}
              disabled={syncLoading}
            >
              <WarehouseIcon name="refresh" size={14} />
              <span>{syncLoading ? 'Refreshing…' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              onClick={() => {
                downloadWarehouseCsv(
                  `warehouse-correction-requests-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['ID', 'Request Type', 'SKU', 'Product', 'Location', 'Recorded Qty', 'Physical Scan Qty', 'Difference', 'Reason', 'Reported By (Warehouse Staff)', 'Scan Date & Time', 'Status'],
                  filteredPending.map((a) => [a.id, classifyAdjustment(a).requestType, a.sku, a.product, a.location, a.recordedQty, a.countedQty, a.variance, a.reason, getReporterDisplayName(a), formatWarehouseLocalDateTime(a.createdAtUtc || a.date), a.status])
                )
                setConfirmNotice({ title: 'Corrections Exported', desc: 'Pending stock correction requests exported to CSV.' })
              }}
            >
              <WarehouseIcon name="download" size={14} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="wm-filter-grid">
          <div className="wm-filter-field">
            <label>Search requests</label>
            <div className="wm-search-wrap">
              <WarehouseIcon name="search" size={15} className="wm-search-icon" />
              <input
                type="text"
                placeholder="Search ID, product, SKU, staff name, or reason…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setReqPage(1)
                }}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Request Type</label>
            <select
              className="wm-select"
              value={requestTypeFilter}
              onChange={(e) => {
                setRequestTypeFilter(e.target.value)
                setReqPage(1)
              }}
            >
              <option value="All">All requests</option>
              <option value="Warehouse Stock Adjustment">Warehouse Stock Adjustment</option>
              <option value="Inbound Purchasing Discrepancy">Inbound Purchasing Discrepancy</option>
            </select>
          </div>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Product / SKU</th>
                <th>Recorded</th>
                <th>Physical Scan</th>
                <th>Difference</th>
                <th>Reason &amp; Staff Scan</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredPending.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={8}>
                    No pending stock correction requests. Reviewed items appear in Stock Correction History below.
                  </td>
                </tr>
              )}
              {pagedPending.map((adj) => {
                const info = classifyAdjustment(adj)
                const reporterDisplay = getReporterDisplayName(adj)
                return (
                <tr
                  key={adj.id}
                  className={reviewModalAdjId === adj.id ? 'wm-row--selected' : ''}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setReviewModalAdjId(adj.id)}
                >
                  <td>
                    <strong>{adj.id}</strong>
                    <small className="wm-d-block wm-td-muted">{formatWarehouseLocalDateTime(adj.createdAtUtc || adj.date)}</small>
                  </td>
                  <td>
                    <strong>{adj.product} · {adj.sku}</strong>
                    <small className="wm-d-block wm-td-muted">{info.requestType}</small>
                  </td>
                  <td className="wm-td-muted">{adj.recordedQty} units</td>
                  <td><strong>{adj.countedQty} units</strong></td>
                  <td>
                    <strong className={adj.variance < 0 ? 'wm-text-red' : adj.variance > 0 ? 'wm-text-green' : ''}>
                      {adj.variance > 0 ? `+${adj.variance}` : adj.variance} units
                    </strong>
                  </td>
                  <td>
                    <strong>{adj.reason}</strong>
                    <small className="wm-d-block wm-td-muted">By {reporterDisplay}</small>
                  </td>
                  <td>
                    <span className="wm-status-pill wm-status-pill--pending">
                      <span className="wm-status-dot" />
                      Pending
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="wm-eye-btn"
                      title="Review Adjustment Request"
                      onClick={(e) => {
                        e.stopPropagation()
                        setReviewModalAdjId(adj.id)
                      }}
                    >
                      <WarehouseIcon name="eye" size={16} />
                    </button>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="wm-pagination-bar">
          <span>
            Showing {filteredPending.length === 0 ? 0 : (safeReqPage - 1) * reqRowsPerPage + 1}–
            {Math.min(safeReqPage * reqRowsPerPage, filteredPending.length)} of {filteredPending.length} requests
          </span>
          <div className="wm-pagination-controls">
            <span>Rows per page</span>
            <select
              className="wm-select"
              style={{ width: '64px', height: '30px' }}
              value={reqRowsPerPage}
              onChange={(e) => {
                setReqRowsPerPage(Number(e.target.value))
                setReqPage(1)
              }}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={20}>20</option>
            </select>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safeReqPage <= 1}
              onClick={() => setReqPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="wm-page-num">{safeReqPage}</span>
            <span>of {reqTotalPages}</span>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safeReqPage >= reqTotalPages}
              onClick={() => setReqPage((p) => Math.min(reqTotalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Card 2: Damaged Products Sector */}
      <section id="wm-section-adjustments-damaged" className="wm-card" style={{ scrollMarginTop: '16px' }}>
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Damaged Products Details</h3>
            <p>
              Separate register of damaged goods received from suppliers or damaged inside the warehouse.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-damaged-products-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Ref ID', 'SKU', 'Product', 'Damage Category', 'Affected Qty', 'Location', 'Supplier', 'Reported By', 'Reported Date', 'Details', 'Status'],
                filteredDamaged.map((r) => [r.id, r.sku, r.product, r.category, r.qty, r.location, r.supplier, r.reportedBy, r.reportedDate, r.details, r.status])
              )
              setConfirmNotice({ title: 'Damaged Products Exported', desc: 'Damaged products report exported to CSV.' })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="wm-filter-grid">
          <div className="wm-filter-field">
            <label>Search damaged products</label>
            <div className="wm-search-wrap">
              <WarehouseIcon name="search" size={15} className="wm-search-icon" />
              <input
                type="text"
                placeholder="Search ID, product, SKU, supplier, or reason…"
                value={damagedSearch}
                onChange={(e) => {
                  setDamagedSearch(e.target.value)
                  setDamagedPage(1)
                }}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Damage Source</label>
            <select
              className="wm-select"
              value={damagedSourceFilter}
              onChange={(e) => {
                setDamagedSourceFilter(e.target.value as 'All' | 'Damaged by Supplier' | 'Damaged Inside Warehouse')
                setDamagedPage(1)
              }}
            >
              <option value="All">All damaged products</option>
              <option value="Damaged by Supplier">Damaged by Supplier</option>
              <option value="Damaged Inside Warehouse">Damaged Inside Warehouse</option>
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Status</label>
            <select
              className="wm-select"
              value={damagedStatusFilter}
              onChange={(e) => {
                setDamagedStatusFilter(e.target.value)
                setDamagedPage(1)
              }}
            >
              {damagedStatuses.map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All statuses' : st === 'Open' ? 'Pending' : st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Product</th>
                <th>Damage Category</th>
                <th>Affected Qty</th>
                <th>Supplier</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pagedDamaged.length === 0 ? (
                <tr>
                  <td className="wm-empty-cell" colSpan={7}>
                    No damaged products match the selected filter.
                  </td>
                </tr>
              ) : (
                pagedDamaged.map((row) => {
                  const displayStatus = row.status === 'Open' ? 'Pending' : row.status
                  return (
                  <tr
                    key={`${row.sourceKind}-${row.id}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      if (row.status === 'Approved') {
                        openDamagedDispositionModal(row)
                      } else {
                        setRegisterModal({ kind: 'Damaged', row })
                      }
                    }}
                  >
                    <td>
                      <strong>{row.id}</strong>
                    </td>
                    <td>
                      <strong>{row.product}</strong>
                      <small className="wm-d-block wm-td-muted">{row.sku}</small>
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          row.category === 'Damaged by Supplier' ? 'wm-status-pill--low-stock' : 'wm-status-pill--out-of-stock'
                        }`}
                      >
                        <span className="wm-status-dot" />
                        {row.category}
                      </span>
                    </td>
                    <td>
                      <strong className="wm-text-red">{row.qty} {row.unit}</strong>
                    </td>
                    <td>
                      <strong>{row.supplier}</strong>
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          row.status === 'Resolved' || row.status === 'Approved'
                            ? 'wm-status-pill--approved'
                            : row.status === 'Rejected'
                            ? 'wm-status-pill--rejected'
                            : 'wm-status-pill--pending'
                        }`}
                      >
                        <span className="wm-status-dot" />
                        {displayStatus}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="wm-eye-btn"
                        title={
                          row.status === 'Approved'
                            ? 'Open Exception Disposition Action (Quick Deal / Disposal / Return / Charity)'
                            : 'View Damaged Product Details & Approve / Reject'
                        }
                        onClick={(e) => {
                          e.stopPropagation()
                          if (row.status === 'Approved') {
                            openDamagedDispositionModal(row)
                          } else {
                            setRegisterModal({ kind: 'Damaged', row })
                          }
                        }}
                      >
                        <WarehouseIcon name="eye" size={16} />
                      </button>
                    </td>
                  </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="wm-pagination-bar">
          <span>
            Showing {filteredDamaged.length === 0 ? 0 : (safeDamagedPage - 1) * damagedRowsPerPage + 1}–
            {Math.min(safeDamagedPage * damagedRowsPerPage, filteredDamaged.length)} of {filteredDamaged.length} records
          </span>
          <div className="wm-pagination-controls">
            <span>Rows per page</span>
            <select
              className="wm-select"
              style={{ width: '64px', height: '30px' }}
              value={damagedRowsPerPage}
              onChange={(e) => {
                setDamagedRowsPerPage(Number(e.target.value))
                setDamagedPage(1)
              }}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={20}>20</option>
            </select>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safeDamagedPage <= 1}
              onClick={() => setDamagedPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="wm-page-num">{safeDamagedPage}</span>
            <span>of {damagedTotalPages}</span>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safeDamagedPage >= damagedTotalPages}
              onClick={() => setDamagedPage((p) => Math.min(damagedTotalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Card 3: Expired Products Sector */}
      <section id="wm-section-adjustments-expired" className="wm-card" style={{ scrollMarginTop: '16px' }}>
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Expired Products Details</h3>
            <p>
              Track items expired at supplier arrival or expired inside Central Warehouse storage.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-expired-products-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Ref ID', 'SKU', 'Product', 'Expiry Source', 'Expired Qty', 'Expiry Date', 'Status Detail', 'Location', 'Supplier', 'Reported By', 'Details', 'Status'],
                filteredExpired.map((r) => [r.id, r.sku, r.product, r.category, r.qty, r.expiryDate, r.overdueLabel, r.location, r.supplier, r.reportedBy, r.details, r.status])
              )
              setConfirmNotice({ title: 'Expired Products Exported', desc: 'Expired products report exported to CSV.' })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="wm-filter-grid">
          <div className="wm-filter-field">
            <label>Search expired products</label>
            <div className="wm-search-wrap">
              <WarehouseIcon name="search" size={15} className="wm-search-icon" />
              <input
                type="text"
                placeholder="Search ID, product, SKU, supplier, or expiry…"
                value={expiredSearch}
                onChange={(e) => {
                  setExpiredSearch(e.target.value)
                  setExpiredPage(1)
                }}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Expiry Source</label>
            <select
              className="wm-select"
              value={expiredSourceFilter}
              onChange={(e) => {
                setExpiredSourceFilter(e.target.value as 'All' | 'Expired by Supplier' | 'Expired Inside Warehouse')
                setExpiredPage(1)
              }}
            >
              <option value="All">All expired products</option>
              <option value="Expired by Supplier">Expired by Supplier</option>
              <option value="Expired Inside Warehouse">Expired Inside Warehouse</option>
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Status</label>
            <select
              className="wm-select"
              value={expiredStatusFilter}
              onChange={(e) => {
                setExpiredStatusFilter(e.target.value)
                setExpiredPage(1)
              }}
            >
              {expiredStatuses.map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All statuses' : st === 'Open' ? 'Pending' : st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Product</th>
                <th>Expiry Category</th>
                <th>Expired Qty</th>
                <th>Supplier</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pagedExpired.length === 0 ? (
                <tr>
                  <td className="wm-empty-cell" colSpan={7}>
                    No expired products match the selected filter.
                  </td>
                </tr>
              ) : (
                pagedExpired.map((row) => {
                  const displayStatus = row.status === 'Open' ? 'Pending' : row.status
                  return (
                  <tr
                    key={`${row.sourceKind}-${row.id}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setRegisterModal({ kind: 'Expired', row })}
                  >
                    <td>
                      <strong>{row.id}</strong>
                    </td>
                    <td>
                      <strong>{row.product}</strong>
                      <small className="wm-d-block wm-td-muted">{row.sku}</small>
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          row.category === 'Expired by Supplier' ? 'wm-status-pill--low-stock' : 'wm-status-pill--out-of-stock'
                        }`}
                      >
                        <span className="wm-status-dot" />
                        {row.category}
                      </span>
                    </td>
                    <td>
                      <strong className="wm-text-red">{row.qty} {row.unit}</strong>
                    </td>
                    <td>
                      <strong>{row.supplier}</strong>
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          row.status === 'Resolved' || row.status === 'Approved'
                            ? 'wm-status-pill--approved'
                            : row.status === 'Rejected'
                            ? 'wm-status-pill--rejected'
                            : 'wm-status-pill--pending'
                        }`}
                      >
                        <span className="wm-status-dot" />
                        {displayStatus}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="wm-eye-btn"
                        title="View Expired Product Details & Approve / Reject"
                        onClick={(e) => {
                          e.stopPropagation()
                          setRegisterModal({ kind: 'Expired', row })
                        }}
                      >
                        <WarehouseIcon name="eye" size={16} />
                      </button>
                    </td>
                  </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="wm-pagination-bar">
          <span>
            Showing {filteredExpired.length === 0 ? 0 : (safeExpiredPage - 1) * expiredRowsPerPage + 1}–
            {Math.min(safeExpiredPage * expiredRowsPerPage, filteredExpired.length)} of {filteredExpired.length} records
          </span>
          <div className="wm-pagination-controls">
            <span>Rows per page</span>
            <select
              className="wm-select"
              style={{ width: '64px', height: '30px' }}
              value={expiredRowsPerPage}
              onChange={(e) => {
                setExpiredRowsPerPage(Number(e.target.value))
                setExpiredPage(1)
              }}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={20}>20</option>
            </select>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safeExpiredPage <= 1}
              onClick={() => setExpiredPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="wm-page-num">{safeExpiredPage}</span>
            <span>of {expiredTotalPages}</span>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safeExpiredPage >= expiredTotalPages}
              onClick={() => setExpiredPage((p) => Math.min(expiredTotalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Card 4: Stock Correction History */}
      <section id="wm-section-adjustments-history" className="wm-card" style={{ scrollMarginTop: '16px' }}>
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock Correction History</h3>
            <p>
              Completed manager decisions (Approved and Rejected stock correction requests). Approved entries update live inventory and appear under Product History.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-correction-history-${new Date().toISOString().slice(0, 10)}.csv`,
                ['ID', 'Request Type', 'SKU', 'Product', 'Location', 'Recorded Qty', 'Adjusted Balance', 'Difference', 'Reason', 'Reported By (Warehouse Staff)', 'Request Date & Time', 'Decision'],
                filteredHistory.map((a) => [
                  a.id,
                  classifyAdjustment(a).requestType,
                  a.sku,
                  a.product,
                  a.location,
                  a.recordedQty,
                  a.countedQty,
                  a.variance,
                  a.reason,
                  getReporterDisplayName(a),
                  formatWarehouseLocalDateTime(a.createdAtUtc || a.date),
                  a.status,
                ])
              )
              setConfirmNotice({ title: 'Correction History Exported', desc: 'Stock correction history exported to CSV.' })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="wm-filter-grid">
          <div className="wm-filter-field">
            <label>Search history</label>
            <div className="wm-search-wrap">
              <WarehouseIcon name="search" size={15} className="wm-search-icon" />
              <input
                type="text"
                placeholder="Search ID, product, SKU, staff name, or reason…"
                value={historySearch}
                onChange={(e) => {
                  setHistorySearch(e.target.value)
                  setHistoryPage(1)
                }}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Decision Status</label>
            <select
              className="wm-select"
              value={historyStatusFilter}
              onChange={(e) => {
                setHistoryStatusFilter(e.target.value as 'All' | 'Approved' | 'Rejected' | 'Recount Requested')
                setHistoryPage(1)
              }}
            >
              <option value="All">All reviewed</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Product / SKU</th>
                <th>Recorded</th>
                <th>Adjusted Balance</th>
                <th>Difference</th>
                <th>Reason &amp; Staff Scan</th>
                <th>Status</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {pagedHistory.length === 0 ? (
                <tr>
                  <td className="wm-empty-cell" colSpan={8}>
                    No approved or rejected stock correction requests match the current filter.
                  </td>
                </tr>
              ) : (
                pagedHistory.map((adj) => {
                  const info = classifyAdjustment(adj)
                  const reporterDisplay = getReporterDisplayName(adj)
                  return (
                    <tr
                      key={adj.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setReviewModalAdjId(adj.id)}
                    >
                      <td>
                        <strong>{adj.id}</strong>
                        <small className="wm-d-block wm-td-muted">{formatWarehouseLocalDateTime(adj.createdAtUtc || adj.date)}</small>
                      </td>
                      <td>
                        <strong>{adj.product} · {adj.sku}</strong>
                        <small className="wm-d-block wm-td-muted">{info.requestType}</small>
                      </td>
                      <td className="wm-td-muted">{adj.recordedQty} units</td>
                      <td><strong>{adj.countedQty} units</strong></td>
                      <td>
                        <strong className={adj.variance < 0 ? 'wm-text-red' : adj.variance > 0 ? 'wm-text-green' : ''}>
                          {adj.variance > 0 ? `+${adj.variance}` : adj.variance} units {info.varianceSuffix}
                        </strong>
                      </td>
                      <td>
                        <strong>{adj.reason}</strong>
                        <small className="wm-d-block wm-td-muted">By {reporterDisplay}</small>
                      </td>
                      <td>
                        <span
                          className={`wm-status-pill ${
                            adj.status === 'Approved' ? 'wm-status-pill--approved' : 'wm-status-pill--rejected'
                          }`}
                        >
                          <span className="wm-status-dot" />
                          {adj.status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="wm-eye-btn"
                          title="View Correction Decision"
                          onClick={(e) => {
                            e.stopPropagation()
                            setReviewModalAdjId(adj.id)
                          }}
                        >
                          <WarehouseIcon name="eye" size={16} />
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="wm-pagination-bar">
          <span>
            Showing {filteredHistory.length === 0 ? 0 : (safeHistoryPage - 1) * historyRowsPerPage + 1}–
            {Math.min(safeHistoryPage * historyRowsPerPage, filteredHistory.length)} of {filteredHistory.length} records
          </span>
          <div className="wm-pagination-controls">
            <span>Rows per page</span>
            <select
              className="wm-select"
              style={{ width: '64px', height: '30px' }}
              value={historyRowsPerPage}
              onChange={(e) => {
                setHistoryRowsPerPage(Number(e.target.value))
                setHistoryPage(1)
              }}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={20}>20</option>
            </select>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safeHistoryPage <= 1}
              onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="wm-page-num">{safeHistoryPage}</span>
            <span>of {historyTotalPages}</span>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safeHistoryPage >= historyTotalPages}
              onClick={() => setHistoryPage((p) => Math.min(historyTotalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {modalAdj && modalInfo && (() => {
        const receiptBoxMatch = /Receipt:\s*(\d+),\s*Box:\s*(\d+)/i.exec(modalAdj.reason)
        const formattedDate = formatWarehouseLocalDateTime(modalAdj.createdAtUtc || modalAdj.date)
        const reporterDisplay = getReporterDisplayName(modalAdj)
        return (
          <div
            className="wm-modal-scrim"
            role="presentation"
            onMouseDown={(e) => e.target === e.currentTarget && setReviewModalAdjId(null)}
          >
            <div className="wm-modal-card wm-modal-card--md" role="dialog" aria-label="Review Adjustment Request">
              <button
                type="button"
                className="wm-modal-close"
                onClick={() => setReviewModalAdjId(null)}
                aria-label="Close"
              >
                ×
              </button>

              <div className="wm-card-head" style={{ paddingRight: '32px' }}>
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Review Adjustment Request</h3>
                  <small className="wm-td-muted">{modalAdj.id} · {modalAdj.status} · {formattedDate}</small>
                </div>
                <span
                  className={`wm-status-pill ${
                    modalAdj.status === 'Approved'
                      ? 'wm-status-pill--approved'
                      : modalAdj.status === 'Pending Review'
                      ? 'wm-status-pill--pending'
                      : 'wm-status-pill--rejected'
                  }`}
                >
                  <span className="wm-status-dot" />
                  {modalAdj.status === 'Pending Review' ? 'Pending' : modalAdj.status}
                </span>
              </div>

              <div className="wm-kv-table">
                <div className="wm-kv-row"><span>Request Type</span><strong>{modalInfo.requestType}</strong></div>
                <div className="wm-kv-row"><span>Product / SKU</span><strong>{modalAdj.product} · {modalAdj.sku}</strong></div>
                {receiptBoxMatch && (
                  <div className="wm-kv-row">
                    <span>Supplier Receipt vs Actual Box</span>
                    <strong>Receipt: {receiptBoxMatch[1]} units · Actual Box: {receiptBoxMatch[2]} units</strong>
                  </div>
                )}
                <div className="wm-kv-row"><span>System Recorded Stock</span><strong>{modalAdj.recordedQty} units</strong></div>
                <div className="wm-kv-row"><span>Adjusted Balance (After Approval)</span><strong>{modalAdj.countedQty} units</strong></div>
                <div className="wm-kv-row">
                  <span>Stock Difference</span>
                  <strong className={modalAdj.variance < 0 ? 'wm-text-red' : modalAdj.variance > 0 ? 'wm-text-green' : ''}>
                    {modalAdj.variance > 0 ? `+${modalAdj.variance}` : modalAdj.variance} units {modalInfo.varianceSuffix}
                  </strong>
                </div>
                <div className="wm-kv-row">
                  <span>Discrepancy Reason</span>
                  <strong className={modalInfo.isDamaged || modalAdj.variance < 0 ? 'wm-text-red' : ''}>
                    {modalInfo.discrepancyLabel}
                  </strong>
                </div>
                <div className="wm-kv-row"><span>Request Date &amp; Time</span><strong>{formattedDate}</strong></div>
                <div className="wm-kv-row"><span>Reported By (Warehouse Staff)</span><strong>{reporterDisplay} ({modalAdj.location})</strong></div>
              </div>

              <div className="wm-notice-strip">
                <WarehouseIcon name="alert" size={15} />
                <span>
                  Approval changes recorded quantity {modalAdj.recordedQty} → {modalAdj.countedQty} and records the entry in Product History. Rejection keeps {modalAdj.recordedQty} units.
                </span>
              </div>

              {modalAdj.status === 'Pending Review' ? (
                <div className="wm-two-col" style={{ alignItems: 'end', marginTop: '4px' }}>
                  <div>
                    <button
                      type="button"
                      className="wm-btn wm-btn--primary"
                      onClick={() => void handleApprove(modalAdj)}
                    >
                      <WarehouseIcon name="arrowUpRight" size={16} />
                      <span>Approve Adjustment</span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        className="wm-btn wm-btn--danger wm-btn--sm"
                        onClick={() => void handleReject(modalAdj)}
                      >
                        Reject Adjustment
                      </button>
                      <button
                        type="button"
                        className="wm-btn wm-btn--outline wm-btn--sm"
                        onClick={() => setReviewModalAdjId(null)}
                      >
                        Close
                      </button>
                    </div>
                    <input
                      type="text"
                      className="wm-input"
                      hidden={isRealMode}
                      placeholder="Enter rejection reason"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline wm-btn--sm"
                    onClick={() => setReviewModalAdjId(null)}
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {registerModal && (() => {
        const { kind, row } = registerModal
        const isExpired = kind === 'Expired'
        const expRow = isExpired ? (row as ExpiredProductRow) : null
        const displayStatus = row.status === 'Open' ? 'Pending' : row.status
        const canDecide =
          row.status === 'Open' ||
          row.status === 'Investigating' ||
          row.status === 'Pending Review' ||
          row.status === 'Recount Requested' ||
          row.status === 'Already Expired'
        const reporterDisplay = resolveStaffDisplayName(row.reportedBy)
        const isInsideWarehouse = row.category.includes('Inside Warehouse') || row.sourceKind === 'Inventory Monitor'

        return (
          <div
            className="wm-modal-scrim"
            role="presentation"
            onMouseDown={(e) => e.target === e.currentTarget && setRegisterModal(null)}
          >
            <div
              className="wm-modal-card wm-modal-card--md"
              role="dialog"
              aria-label={isExpired ? 'Review Expired Product Report' : 'Review Damaged Product Report'}
            >
              <button
                type="button"
                className="wm-modal-close"
                onClick={() => setRegisterModal(null)}
                aria-label="Close"
              >
                ×
              </button>

              <div className="wm-card-head" style={{ paddingRight: '32px' }}>
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>
                    {isExpired ? 'Review Expired Product Details' : 'Review Damaged Product Details'}
                  </h3>
                  <small className="wm-td-muted">
                    {row.id} · {displayStatus} · {row.reportedDate}
                  </small>
                </div>
                <span
                  className={`wm-status-pill ${
                    row.status === 'Approved' || row.status === 'Resolved'
                      ? 'wm-status-pill--approved'
                      : row.status === 'Rejected'
                      ? 'wm-status-pill--rejected'
                      : 'wm-status-pill--pending'
                  }`}
                >
                  <span className="wm-status-dot" />
                  {displayStatus}
                </span>
              </div>

              <div className="wm-kv-table">
                <div className="wm-kv-row"><span>ID</span><strong>{row.id}</strong></div>
                <div className="wm-kv-row"><span>Product / SKU</span><strong>{row.product} · {row.sku}</strong></div>
                <div className="wm-kv-row">
                  <span>{isExpired ? 'Expiry Category' : 'Damage Category'}</span>
                  <strong className="wm-text-red">{row.category}</strong>
                </div>
                <div className="wm-kv-row">
                  <span>{isExpired ? 'Expired Quantity' : 'Affected Quantity'}</span>
                  <strong className="wm-text-red">{row.qty} {row.unit}</strong>
                </div>
                {expRow && (
                  <div className="wm-kv-row">
                    <span>Expiry Date</span>
                    <strong className="wm-text-red">
                      {expRow.expiryDate} ({expRow.overdueLabel})
                    </strong>
                  </div>
                )}
                <div className="wm-kv-row"><span>Department</span><strong>{row.department || 'Central Warehouse'}</strong></div>
                <div className="wm-kv-row"><span>Storage Zone &amp; Location</span><strong>{row.location}</strong></div>
                <div className="wm-kv-row">
                  <span>{isExpired ? 'Reason' : 'Damage Reason'}</span>
                  <strong>{row.reason || row.details}</strong>
                </div>
                <div className="wm-kv-row"><span>Supplier</span><strong>{row.supplier}</strong></div>
                <div className="wm-kv-row"><span>Reported By (Staff)</span><strong>{reporterDisplay}</strong></div>
                <div className="wm-kv-row"><span>Date &amp; Time</span><strong>{row.reportedDate}</strong></div>
                {row.additionalNotes && (
                  <div className="wm-kv-row">
                    <span>Additional Details / Notes</span>
                    <strong>{row.additionalNotes}</strong>
                  </div>
                )}
              </div>

              <div className="wm-notice-strip">
                <WarehouseIcon name="alert" size={15} />
                <span>
                  {isExpired
                    ? isInsideWarehouse
                      ? `Approving deducts ${row.qty} ${row.unit} from Warehouse Inventory (database) and logs the expired removal entry under Product History. Rejecting leaves live inventory unchanged.`
                      : `Approving records this supplier expiry claim without deducting stored warehouse inventory. Rejecting closes the report without stock changes.`
                    : isInsideWarehouse
                    ? `Approving marks this item Approved, deducts ${row.qty} ${row.unit} once from Warehouse Inventory (database), logs Product History, and opens Quick Deal, Disposal, Return, or Charity actions (which you can skip and complete anytime later).`
                    : `Approving marks this supplier damage report Approved without deducting stored warehouse inventory and opens Quick Deal, Disposal, Return, or Charity actions (which you can skip and complete anytime later).`}
                </span>
              </div>

              {canDecide ? (
                <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline wm-btn--sm"
                    onClick={() => setRegisterModal(null)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className="wm-btn wm-btn--danger wm-btn--sm"
                    onClick={() => void handleRejectRegisterRow(row, kind)}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="wm-btn wm-btn--primary"
                    onClick={() => void handleApproveRegisterRow(row, kind)}
                  >
                    <WarehouseIcon name="arrowUpRight" size={16} />
                    <span>Approve</span>
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline wm-btn--sm"
                    onClick={() => setRegisterModal(null)}
                  >
                    Close
                  </button>
                  {!isExpired && row.status === 'Approved' && (
                    <button
                      type="button"
                      className="wm-btn wm-btn--primary"
                      onClick={() => {
                        const damagedRow = row as DamagedProductRow
                        setRegisterModal(null)
                        openDamagedDispositionModal(damagedRow, true)
                      }}
                    >
                      <WarehouseIcon name="arrowUpRight" size={16} />
                      <span>Open Disposition Action</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {damagedDispositionTarget && (
        <ExceptionDispositionModal
          key={damagedDispositionTarget.exceptionId}
          target={damagedDispositionTarget}
          onClose={() => setDamagedDispositionTarget(null)}
          onCompleted={(notice) => {
            if (!isRealMode) {
              if (!damagedDispositionTarget.exceptionId.startsWith('ADJ-') && resolveException) {
                void resolveException(damagedDispositionTarget.exceptionId, notice.title)
              }
              setDemoDispTick((t) => t + 1)
            }
            setDamagedDispositionTarget(null)
            setConfirmNotice(notice)
          }}
        />
      )}

      {confirmNotice && (
        <WarehouseConfirmModal
          title={confirmNotice.title}
          description={confirmNotice.desc}
          badgeText="Completed"
          backLabel="Done"
          onClose={() => setConfirmNotice(null)}
        />
      )}
    </div>
  )
}
