import { useCallback, useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehouseAuditLog } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { WarehousePaginationBar } from '../components/WarehousePaginationBar'
import { downloadWarehouseCsv } from '../utils/warehouseExport'
import { DEFAULT_TABLE_ROWS } from '../data/warehouseConstants'
import { formatWarehouseLocalDateTime, loadExceptionDispositions } from '../data/expiryRulesAndSpecs'

type HistoryTab =
  | 'All'
  | 'Stock Movements'
  | 'Approved Requests'
  | 'Completed Requests'
  | 'Stock Corrections'
  | 'Damaged Products'
  | 'Expired Products'
  | 'Quick Deals'
  | 'Returns'
  | 'Charity'
  | 'Disposed Products'
  | 'Storage Locations'
  | 'Exceptions'

/**
 * Slices an ordered collection cleanly to the active 1-based page window.
 */
function paginateRows<T>(items: T[], page: number, rowsPerPage: number): T[] {
  const totalPages = Math.max(1, Math.ceil(items.length / rowsPerPage))
  const safePage = Math.min(page, totalPages)
  return items.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage)
}

/** Formats stock correction variance into a signed human-readable delta string. */
function formatAdjustmentDiff(variance: number): string {
  if (variance < 0) return `${variance} units (${Math.abs(variance)} short)`
  if (variance > 0) return `+${variance} units (+${variance} extra)`
  return '0 units (matched)'
}

/** Renders a semantic status pill badge for Approved, Rejected, or Pending decisions. */
function renderDecisionBadge(status: string) {
  const display = status === 'Open' ? 'Pending' : status
  const cls =
    status === 'Approved' || status === 'Resolved'
      ? 'wm-status-pill--approved'
      : status === 'Rejected'
      ? 'wm-status-pill--rejected'
      : 'wm-status-pill--pending'
  return (
    <span className={`wm-status-pill ${cls}`}>
      <span className="wm-status-dot" />
      {display}
    </span>
  )
}

/**
 * Displays complete historical ledgers across warehouse movements, stock corrections,
 * damaged/expired reviews, exception dispositions (Quick Deals, Returns, Charity, Disposals),
 * storage relocations, and reported exceptions.
 */
export function HistoryPage() {
  const {
    logs,
    adjustments,
    exceptions,
    requests,
    pickingTasks,
    exceptionDispositions = [],
    adjustmentHistory = [],
    exceptionDecisionHistory = [],
    approvedRequestHistory = [],
    completedDispatchHistory = [],
    isRealMode,
    staff,
    profile,
    username,
  } = useWarehouse()

  const [search, setSearch] = useState('')
  const [typeTab, setTypeTab] = useState<HistoryTab>('All')
  const [since, setSince] = useState(0)
  const [range, setRange] = useState('All')

  const [activityRowsPerPage, setActivityRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [activityPage, setActivityPage] = useState(1)
  const [approvedReqRowsPerPage, setApprovedReqRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [approvedReqPage, setApprovedReqPage] = useState(1)
  const [completedDispRowsPerPage, setCompletedDispRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [completedDispPage, setCompletedDispPage] = useState(1)
  const [correctionRowsPerPage, setCorrectionRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [correctionPage, setCorrectionPage] = useState(1)
  const [damagedRowsPerPage, setDamagedRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [damagedPage, setDamagedPage] = useState(1)
  const [expiredRowsPerPage, setExpiredRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [expiredPage, setExpiredPage] = useState(1)
  const [quickDealRowsPerPage, setQuickDealRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [quickDealPage, setQuickDealPage] = useState(1)
  const [returnRowsPerPage, setReturnRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [returnPage, setReturnPage] = useState(1)
  const [charityRowsPerPage, setCharityRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [charityPage, setCharityPage] = useState(1)
  const [disposalRowsPerPage, setDisposalRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [disposalPage, setDisposalPage] = useState(1)
  const [locationRowsPerPage, setLocationRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [locationPage, setLocationPage] = useState(1)
  const [exceptionRowsPerPage, setExceptionRowsPerPage] = useState(DEFAULT_TABLE_ROWS)
  const [exceptionPage, setExceptionPage] = useState(1)
  const [downloadModal, setDownloadModal] = useState(false)

  const resolveDisplayByIdentifier = useCallback(
    (rawActor?: string, preferredName?: string): string => {
      const raw = (rawActor || '').trim()
      if (preferredName && preferredName.trim() && preferredName.trim().toLowerCase() !== raw.toLowerCase()) {
        return preferredName.trim()
      }
      const key = raw.toLowerCase()
      if (key && username && key === username.trim().toLowerCase() && profile.name) {
        return profile.name
      }
      const matched = staff.find(
        (m) => m.username?.trim().toLowerCase() === key || m.name.trim().toLowerCase() === key
      )
      if (matched?.name) return matched.name
      if (profile.name && key && profile.name.toLowerCase().includes(key)) return profile.name
      return preferredName?.trim() || raw || 'Warehouse Staff'
    },
    [staff, profile.name, username]
  )

  const getShortLogCode = (log: WarehouseAuditLog, prefix: 'MOV' | 'LOC', fallbackIdx: number): string => {
    if (log.eventCode && log.eventCode.trim()) return log.eventCode.trim()
    if (/^(MOV|LOC)-\d+$/i.test(log.id)) return log.id.toUpperCase()
    return `${prefix}-${String(fallbackIdx + 1).padStart(3, '0')}`
  }

  const matchesRange = useCallback(
    (isoOrLabel?: string) => {
      if (range === 'All' || !isoOrLabel) return true
      const parsed = Date.parse(isoOrLabel)
      return Number.isNaN(parsed) ? true : parsed >= since
    },
    [range, since]
  )

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return logs.filter((log) => {
      const displayActor = resolveDisplayByIdentifier(log.actor, log.actorName).toLowerCase()
      const shortId = (log.eventCode || log.id).toLowerCase()
      const mSearch =
        q === '' ||
        shortId.includes(q) ||
        log.reference.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q) ||
        log.actor.toLowerCase().includes(q) ||
        displayActor.includes(q) ||
        log.location.toLowerCase().includes(q)
      return mSearch && matchesRange(log.createdAt)
    })
  }, [logs, search, matchesRange, resolveDisplayByIdentifier])

  const movementLogs =
    isRealMode && typeTab === 'All'
      ? filteredLogs
      : filteredLogs.filter((l) => l.type === 'Receipt' || l.type === 'Dispatch')
  const pagedMovementLogs = paginateRows(movementLogs, activityPage, activityRowsPerPage)

  const correctionHistoryRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (isRealMode && adjustmentHistory.length > 0) {
      return adjustmentHistory
        .filter((h) => h.actionType === 'Approved' || h.actionType === 'Rejected')
        .map((h) => ({
          key: h.id,
          code: h.adjustmentCode,
          sku: h.sku,
          product: h.product,
          recordedQty: h.recordedQty,
          countedQty: h.countedQty,
          variance: h.variance,
          reason: h.reason,
          reportedBy: resolveDisplayByIdentifier(h.reportedBy, h.reportedByName),
          decidedBy: resolveDisplayByIdentifier(h.actionBy, h.actionByName),
          decisionStatus: h.actionType,
          dateLabel: formatWarehouseLocalDateTime(h.recordedAtUtc || h.date),
          timestampIso: h.recordedAtUtc,
        }))
        .filter((row) => {
          const mSearch =
            q === '' ||
            row.code.toLowerCase().includes(q) ||
            row.product.toLowerCase().includes(q) ||
            row.sku.toLowerCase().includes(q) ||
            row.reason.toLowerCase().includes(q) ||
            row.reportedBy.toLowerCase().includes(q) ||
            row.decidedBy.toLowerCase().includes(q) ||
            row.decisionStatus.toLowerCase().includes(q)
          return mSearch && matchesRange(row.timestampIso)
        })
    }

    return adjustments
      .filter((adj) => adj.status === 'Approved' || adj.status === 'Rejected')
      .map((adj) => ({
        key: adj.id,
        code: adj.id,
        sku: adj.sku,
        product: adj.product,
        recordedQty: adj.recordedQty,
        countedQty: adj.countedQty,
        variance: adj.variance,
        reason: adj.reason,
        reportedBy: resolveDisplayByIdentifier(adj.reportedBy, adj.reportedByName),
        decidedBy: profile.name || 'Warehouse Manager',
        decisionStatus: adj.status,
        dateLabel: formatWarehouseLocalDateTime(adj.createdAtUtc || adj.date),
        timestampIso: adj.createdAtUtc || adj.date,
      }))
      .filter((row) => {
        const mSearch =
          q === '' ||
          row.code.toLowerCase().includes(q) ||
          row.product.toLowerCase().includes(q) ||
          row.sku.toLowerCase().includes(q) ||
          row.reason.toLowerCase().includes(q) ||
          row.reportedBy.toLowerCase().includes(q)
        return mSearch && matchesRange(row.timestampIso)
      })
  }, [isRealMode, adjustmentHistory, adjustments, search, matchesRange, resolveDisplayByIdentifier, profile.name])

  const pagedCorrections = paginateRows(correctionHistoryRows, correctionPage, correctionRowsPerPage)

  const buildFallbackDecisionRows = useCallback(
    (issueKind: 'Damaged' | 'Expired') => {
      const targetRegex = issueKind === 'Damaged' ? /damag|tear|spoil|spillage|pest|fung|rot|broken|leak|rust/i : /expir|overdue/i
      return exceptions
        .filter((exc) => {
          const isReviewed = exc.status === 'Approved' || exc.status === 'Resolved' || exc.status === 'Rejected'
          if (!isReviewed) return false
          const combined = `${exc.type} ${exc.reason || ''} ${exc.notes}`
          return issueKind === 'Damaged' ? targetRegex.test(combined) && !/expir/i.test(exc.type) : targetRegex.test(combined)
        })
        .map((exc) => {
          const isSupplier = /supplier|arrival/i.test(`${exc.source || ''} ${exc.notes}`)
          const categoryLabel =
            issueKind === 'Damaged'
              ? isSupplier
                ? 'Damaged by Supplier'
                : 'Damaged Inside Warehouse'
              : isSupplier
              ? 'Expired by Supplier'
              : 'Expired Inside Warehouse'
          return {
            id: exc.id,
            exceptionCode: exc.id,
            categoryLabel,
            sku: exc.sku,
            product: exc.product,
            qty: Math.max(0, exc.qty),
            unit: exc.unit || 'units',
            supplier: exc.supplier || 'Central Supplier',
            location: exc.zone || 'Central Warehouse',
            reason: exc.reason || exc.type,
            expiryDate: exc.expiryDate || 'N/A',
            reportedByName: resolveDisplayByIdentifier(exc.reportedBy, exc.reportedByName),
            decidedByName: profile.name || 'Warehouse Manager',
            decisionStatus: exc.status === 'Rejected' ? 'Rejected' : 'Approved',
            dateLabel: formatWarehouseLocalDateTime(exc.createdAtUtc || exc.reportedDate),
            recordedAtUtc: exc.createdAtUtc || exc.reportedDate,
          }
        })
    },
    [exceptions, resolveDisplayByIdentifier, profile.name]
  )

  const damagedHistoryRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base =
      isRealMode && exceptionDecisionHistory.length > 0
        ? exceptionDecisionHistory
            .filter((h) => h.issueCategory === 'Damaged')
            .map((h) => ({
              id: h.id,
              exceptionCode: h.exceptionCode,
              categoryLabel: h.categoryLabel,
              sku: h.sku,
              product: h.product,
              qty: h.qty,
              unit: h.unit || 'units',
              supplier: h.supplier,
              location: h.location,
              reason: h.reason,
              expiryDate: h.expiryDate,
              reportedByName: resolveDisplayByIdentifier(h.reportedBy, h.reportedByName),
              decidedByName: resolveDisplayByIdentifier(h.decidedBy, h.decidedByName),
              decisionStatus: h.decisionStatus,
              dateLabel: formatWarehouseLocalDateTime(h.recordedAtUtc || h.dateLabel),
              recordedAtUtc: h.recordedAtUtc,
            }))
        : buildFallbackDecisionRows('Damaged')

    return base.filter((row) => {
      const mSearch =
        q === '' ||
        row.exceptionCode.toLowerCase().includes(q) ||
        row.product.toLowerCase().includes(q) ||
        row.sku.toLowerCase().includes(q) ||
        row.categoryLabel.toLowerCase().includes(q) ||
        row.reason.toLowerCase().includes(q) ||
        row.supplier.toLowerCase().includes(q) ||
        row.reportedByName.toLowerCase().includes(q) ||
        row.decidedByName.toLowerCase().includes(q)
      return mSearch && matchesRange(row.recordedAtUtc)
    })
  }, [isRealMode, exceptionDecisionHistory, buildFallbackDecisionRows, search, matchesRange, resolveDisplayByIdentifier])

  const pagedDamagedHistory = paginateRows(damagedHistoryRows, damagedPage, damagedRowsPerPage)

  const expiredHistoryRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base =
      isRealMode && exceptionDecisionHistory.length > 0
        ? exceptionDecisionHistory
            .filter((h) => h.issueCategory === 'Expired')
            .map((h) => ({
              id: h.id,
              exceptionCode: h.exceptionCode,
              categoryLabel: h.categoryLabel,
              sku: h.sku,
              product: h.product,
              qty: h.qty,
              unit: h.unit || 'units',
              supplier: h.supplier,
              location: h.location,
              reason: h.reason,
              expiryDate: h.expiryDate,
              reportedByName: resolveDisplayByIdentifier(h.reportedBy, h.reportedByName),
              decidedByName: resolveDisplayByIdentifier(h.decidedBy, h.decidedByName),
              decisionStatus: h.decisionStatus,
              dateLabel: formatWarehouseLocalDateTime(h.recordedAtUtc || h.dateLabel),
              recordedAtUtc: h.recordedAtUtc,
            }))
        : buildFallbackDecisionRows('Expired')

    return base.filter((row) => {
      const mSearch =
        q === '' ||
        row.exceptionCode.toLowerCase().includes(q) ||
        row.product.toLowerCase().includes(q) ||
        row.sku.toLowerCase().includes(q) ||
        row.categoryLabel.toLowerCase().includes(q) ||
        row.reason.toLowerCase().includes(q) ||
        row.supplier.toLowerCase().includes(q) ||
        row.reportedByName.toLowerCase().includes(q) ||
        row.decidedByName.toLowerCase().includes(q)
      return mSearch && matchesRange(row.recordedAtUtc)
    })
  }, [isRealMode, exceptionDecisionHistory, buildFallbackDecisionRows, search, matchesRange, resolveDisplayByIdentifier])

  const pagedExpiredHistory = paginateRows(expiredHistoryRows, expiredPage, expiredRowsPerPage)

  const normalizedDispositions = useMemo(() => {
    if (isRealMode) return exceptionDispositions
    const demoStore = loadExceptionDispositions()
    return [
      ...demoStore.quickDeals.map((d) => ({
        id: d.id,
        dispositionType: 'QuickDeal' as const,
        exceptionId: d.exceptionId,
        sku: d.sku,
        productName: d.productName,
        qty: d.qty,
        originalUnitPriceLkr: d.originalUnitPriceLkr,
        discountPercent: d.discountPercent,
        discountedUnitPriceLkr: d.discountedUnitPriceLkr,
        targetOrOrganization: d.targetBranch,
        reason: d.reason,
        notes: '',
        expiryDate: d.expiryDate,
        createdAt: d.createdAt,
        createdAtUtc: d.createdAtUtc,
        status: d.status,
        measureLabel: d.measureLabel,
      })),
      ...demoStore.returns.map((d) => ({
        id: d.id,
        dispositionType: 'Return' as const,
        exceptionId: d.exceptionId,
        sku: d.sku,
        productName: d.productName,
        qty: d.qty,
        originalUnitPriceLkr: 0,
        discountPercent: 0,
        discountedUnitPriceLkr: 0,
        targetOrOrganization: d.purchasingManager,
        reason: d.reason,
        notes: d.notes,
        expiryDate: d.expiryDate,
        createdAt: d.createdAt,
        createdAtUtc: d.createdAtUtc,
        status: d.status,
        measureLabel: d.measureLabel,
      })),
      ...demoStore.charities.map((d) => ({
        id: d.id,
        dispositionType: 'Charity' as const,
        exceptionId: d.exceptionId,
        sku: d.sku,
        productName: d.productName,
        qty: d.qty,
        originalUnitPriceLkr: 0,
        discountPercent: 0,
        discountedUnitPriceLkr: 0,
        targetOrOrganization: d.organization,
        reason: '',
        notes: d.notes,
        expiryDate: d.expiryDate,
        createdAt: d.createdAt,
        createdAtUtc: d.createdAtUtc,
        status: d.status,
        measureLabel: d.measureLabel,
      })),
      ...demoStore.disposals.map((d) => ({
        id: d.id,
        dispositionType: 'Disposal' as const,
        exceptionId: d.exceptionId,
        sku: d.sku,
        productName: d.productName,
        qty: d.qty,
        originalUnitPriceLkr: 0,
        discountPercent: 0,
        discountedUnitPriceLkr: 0,
        targetOrOrganization: d.disposalMethod,
        reason: d.reason,
        notes: d.notes,
        expiryDate: d.expiryDate,
        createdAt: d.createdAt,
        createdAtUtc: d.createdAtUtc,
        status: d.status,
        measureLabel: d.measureLabel,
      })),
    ]
  }, [isRealMode, exceptionDispositions])

  const filterDispositionRows = useCallback(
    (kind: 'QuickDeal' | 'Return' | 'Charity' | 'Disposal') => {
      const q = search.trim().toLowerCase()
      return normalizedDispositions.filter((d) => {
        if (d.dispositionType !== kind) return false
        const mSearch =
          q === '' ||
          d.id.toLowerCase().includes(q) ||
          d.exceptionId.toLowerCase().includes(q) ||
          d.productName.toLowerCase().includes(q) ||
          d.sku.toLowerCase().includes(q) ||
          d.targetOrOrganization.toLowerCase().includes(q) ||
          d.reason.toLowerCase().includes(q) ||
          d.notes.toLowerCase().includes(q)
        return mSearch && matchesRange(d.createdAtUtc || d.createdAt)
      })
    },
    [normalizedDispositions, search, matchesRange]
  )

  const quickDealRows = useMemo(() => filterDispositionRows('QuickDeal'), [filterDispositionRows])
  const returnRows = useMemo(() => filterDispositionRows('Return'), [filterDispositionRows])
  const charityRows = useMemo(() => filterDispositionRows('Charity'), [filterDispositionRows])
  const disposalRows = useMemo(() => filterDispositionRows('Disposal'), [filterDispositionRows])

  const pagedQuickDeals = paginateRows(quickDealRows, quickDealPage, quickDealRowsPerPage)
  const pagedReturns = paginateRows(returnRows, returnPage, returnRowsPerPage)
  const pagedCharities = paginateRows(charityRows, charityPage, charityRowsPerPage)
  const pagedDisposals = paginateRows(disposalRows, disposalPage, disposalRowsPerPage)

  const relocationLogs = filteredLogs.filter((l) => l.type === 'Relocation')
  const pagedRelocationLogs = paginateRows(relocationLogs, locationPage, locationRowsPerPage)

  const filteredExceptions = useMemo(() => {
    const q = search.trim().toLowerCase()
    return exceptions.filter((exc) => {
      const reporterName = resolveDisplayByIdentifier(exc.reportedBy, exc.reportedByName)
      const mSearch =
        q === '' ||
        exc.id.toLowerCase().includes(q) ||
        exc.product.toLowerCase().includes(q) ||
        exc.sku.toLowerCase().includes(q) ||
        exc.type.toLowerCase().includes(q) ||
        reporterName.toLowerCase().includes(q)
      return mSearch && matchesRange(exc.createdAtUtc || exc.reportedDate)
    })
  }, [exceptions, search, resolveDisplayByIdentifier, matchesRange])

  const pagedExceptions = paginateRows(filteredExceptions, exceptionPage, exceptionRowsPerPage)

  const approvedRequestHistoryRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base =
      approvedRequestHistory.length > 0
        ? approvedRequestHistory.map((h) => ({
            id: h.id,
            requestCode: h.requestCode,
            branchName: h.branchName,
            branchCode: h.branchCode,
            itemsSummary: h.itemsSummary,
            totalUnits: h.totalUnits,
            approvedBy: resolveDisplayByIdentifier(h.approvedBy, h.approvedByName),
            dateLabel: h.approvedAtUtc ? formatWarehouseLocalDateTime(h.approvedAtUtc) : h.approvedAtLabel,
            approvedAtUtc: h.approvedAtUtc,
          }))
        : requests
            .filter((r) => r.status === 'Approved' || r.status === 'Dispatched')
            .map((r) => ({
              id: r.id,
              requestCode: r.id,
              branchName: r.branchName,
              branchCode: r.branchCode,
              itemsSummary: r.items.map((i) => `${i.name} (${i.qty})`).join(', '),
              totalUnits: r.totalUnits,
              approvedBy: profile.displayName || 'Warehouse Manager',
              dateLabel: r.approvedAtUtc
                ? formatWarehouseLocalDateTime(r.approvedAtUtc)
                : r.approvedAt || r.requestedDate,
              approvedAtUtc: r.approvedAtUtc || '',
            }))

    return base.filter((row) => {
      const mSearch =
        q === '' ||
        row.requestCode.toLowerCase().includes(q) ||
        row.branchName.toLowerCase().includes(q) ||
        row.branchCode.toLowerCase().includes(q) ||
        row.itemsSummary.toLowerCase().includes(q) ||
        row.approvedBy.toLowerCase().includes(q)
      return mSearch && matchesRange(row.approvedAtUtc)
    })
  }, [approvedRequestHistory, requests, search, matchesRange, resolveDisplayByIdentifier, profile.displayName])

  const pagedApprovedRequestHistory = paginateRows(
    approvedRequestHistoryRows,
    approvedReqPage,
    approvedReqRowsPerPage
  )

  const completedDispatchHistoryRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base =
      completedDispatchHistory.length > 0
        ? completedDispatchHistory.map((h) => ({
            id: h.id,
            packingSlipId: h.packingSlipId,
            taskCode: h.taskCode,
            requestCode: h.requestCode,
            branchName: h.branchName,
            branchCode: h.branchCode,
            sku: h.sku,
            productName: h.productName,
            units: h.units,
            staffMember: resolveDisplayByIdentifier(h.staffMember, h.staffMemberName),
            approvedBy: resolveDisplayByIdentifier(h.approvedBy, h.approvedByName),
            dateLabel: h.completedAtUtc ? formatWarehouseLocalDateTime(h.completedAtUtc) : h.completedAtLabel,
            completedAtUtc: h.completedAtUtc,
          }))
        : pickingTasks
            .filter((t) => t.status === 'Completed')
            .map((t) => ({
              id: t.id,
              packingSlipId: t.packingSlipId || t.id,
              taskCode: t.id,
              requestCode: t.requestId,
              branchName: t.branchName,
              branchCode: t.branchCode,
              sku: t.sku,
              productName: t.productName,
              units: t.approvedQty,
              staffMember: resolveDisplayByIdentifier(t.assignedStaff),
              approvedBy: profile.displayName || 'Warehouse Manager',
              dateLabel: t.dispatchedAtUtc
                ? formatWarehouseLocalDateTime(t.dispatchedAtUtc)
                : t.dispatchedAt || t.completedAt || 'Completed',
              completedAtUtc: t.dispatchedAtUtc || t.completedAtUtc || '',
            }))

    return base.filter((row) => {
      const mSearch =
        q === '' ||
        row.packingSlipId.toLowerCase().includes(q) ||
        row.taskCode.toLowerCase().includes(q) ||
        row.requestCode.toLowerCase().includes(q) ||
        row.branchName.toLowerCase().includes(q) ||
        row.productName.toLowerCase().includes(q) ||
        row.sku.toLowerCase().includes(q) ||
        row.staffMember.toLowerCase().includes(q) ||
        row.approvedBy.toLowerCase().includes(q)
      return mSearch && matchesRange(row.completedAtUtc)
    })
  }, [completedDispatchHistory, pickingTasks, search, matchesRange, resolveDisplayByIdentifier, profile.displayName])

  const pagedCompletedDispatchHistory = paginateRows(
    completedDispatchHistoryRows,
    completedDispPage,
    completedDispRowsPerPage
  )

  const exportLogs =
    !isRealMode || typeTab === 'All'
      ? filteredLogs
      : typeTab === 'Stock Movements'
      ? movementLogs
      : typeTab === 'Storage Locations'
      ? relocationLogs
      : filteredLogs.filter((log) => log.type === (typeTab === 'Stock Corrections' ? 'Adjustment' : 'Exception'))

  const resetAllPages = () => {
    setActivityPage(1)
    setApprovedReqPage(1)
    setCompletedDispPage(1)
    setCorrectionPage(1)
    setDamagedPage(1)
    setExpiredPage(1)
    setQuickDealPage(1)
    setReturnPage(1)
    setCharityPage(1)
    setDisposalPage(1)
    setLocationPage(1)
    setExceptionPage(1)
  }

  const resetFilters = () => {
    setSearch('')
    setTypeTab('All')
    setRange('All')
    resetAllPages()
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <span className="wm-eyebrow">CENTRAL WAREHOUSE / HISTORY</span>
          <h2>Warehouse History</h2>
          <p>
            Track warehouse movements, approved &amp; rejected adjustments, damaged/expired reviews, Quick Deals,
            Returns, Charity allocations, and Disposed stock in one place.
          </p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-audit-history-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Timestamp', 'Type', 'Reference', 'Detail', 'Actor', 'Location'],
                exportLogs.map((l) => [l.timestamp, l.type, l.reference, l.detail, l.actor, l.location])
              )
              setDownloadModal(true)
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export History</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards (Figma 846:3607) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">{isRealMode ? 'Recent activity' : 'Total Movements'}</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="history" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? logs.length : '1,248'}</span>
          </div>
          <span className="wm-metric-foot">Overall logged warehouse events</span>
        </div>
        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Received / Purchasing</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="truck" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? logs.filter((l) => l.type === 'Receipt').length : 486}</span>
          </div>
          <span className="wm-metric-foot">Supplier inbound receipts</span>
        </div>
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">{isRealMode ? 'Dispatch activity' : 'Dispatched / Branches'}</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="arrowUpRight" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? logs.filter((l) => l.type === 'Dispatch').length : 592}</span>
          </div>
          <span className="wm-metric-foot">Branch replenishment dispatches</span>
        </div>
        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Reviewed Adjustments</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="adjustments" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? correctionHistoryRows.length : 170}</span>
          </div>
          <span className="wm-metric-foot">Approved &amp; rejected stock corrections</span>
        </div>
      </div>

      {/* Select History Type Filter Card */}
      <section className="wm-card">
        <div>
          <h3 className="wm-card-title-sm">Select History Type</h3>
          <div className="wm-pill-tabs">
            {(
              [
                'All',
                'Stock Movements',
                'Approved Requests',
                'Completed Requests',
                'Stock Corrections',
                'Damaged Products',
                'Expired Products',
                'Quick Deals',
                'Returns',
                'Charity',
                'Disposed Products',
                'Storage Locations',
                'Exceptions',
              ] as const
            ).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`wm-pill-tab ${typeTab === tab ? 'active' : ''}`}
                onClick={() => setTypeTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="wm-filter-grid">
          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={14} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search ID, product, SKU, branch, charity, or staff"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                resetAllPages()
              }}
            />
          </div>
          <select
            className="wm-select"
            value={range}
            onChange={(event) => {
              setRange(event.target.value)
              setSince(Date.now() - Number.parseInt(event.target.value, 10) * 86400000)
              resetAllPages()
            }}
            disabled={!isRealMode}
          >
            <option value="All">Date Range ▾</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
          <button type="button" className="wm-btn wm-btn--tint" onClick={resetFilters}>
            Reset Filters
          </button>
        </div>
      </section>

      {/* Section 1: Stock Movement History */}
      {(typeTab === 'All' || typeTab === 'Stock Movements') && (
        <section id="wm-section-history-movements" className="wm-card wm-section-anchor" style={{ scrollMarginTop: '16px' }}>
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">
                {isRealMode && typeTab === 'All' ? 'Recent warehouse activity' : 'Stock Movement History'}
              </h3>
              <p>Incoming deliveries from Purchasing and outgoing stock to branches.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Movement ID</th>
                  <th>Date &amp; Time</th>
                  <th>Movement Type</th>
                  <th>Product / Detail</th>
                  <th>Reference</th>
                  <th>Performed By</th>
                </tr>
              </thead>
              <tbody>
                {isRealMode && movementLogs.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={6}>
                      No activity records match this view.
                    </td>
                  </tr>
                )}
                {pagedMovementLogs.map((log, index) => {
                  const safePage = Math.min(activityPage, Math.max(1, Math.ceil(movementLogs.length / activityRowsPerPage)))
                  const shortCode = getShortLogCode(log, 'MOV', (safePage - 1) * activityRowsPerPage + index)
                  const displayTime = log.createdAt ? formatWarehouseLocalDateTime(log.createdAt) : log.timestamp
                  return (
                    <tr key={log.id + '-' + index}>
                      <td><strong>{shortCode}</strong></td>
                      <td className="wm-td-muted">{displayTime}</td>
                      <td>
                        <span className={log.type === 'Receipt' ? 'wm-text-green' : 'wm-text-red'} style={{ fontWeight: 600 }}>
                          {log.type}
                        </span>
                      </td>
                      <td>{log.detail}</td>
                      <td className="wm-td-muted">{log.reference}</td>
                      <td>{resolveDisplayByIdentifier(log.actor, log.actorName)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={movementLogs.length}
            page={activityPage}
            rowsPerPage={activityRowsPerPage}
            label="activities"
            onPageChange={setActivityPage}
            onRowsPerPageChange={(next) => {
              setActivityRowsPerPage(next)
              setActivityPage(1)
            }}
          />
        </section>
      )}

      {/* Section 2: Stock Correction History */}
      {(typeTab === 'All' || typeTab === 'Stock Corrections') && (
        <section id="wm-section-history-corrections" className="wm-card wm-section-anchor">
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Stock Correction History</h3>
              <p>Approved and rejected decisions from Stock Adjustments → Stock Correction Requests.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Correction ID</th>
                  <th>Product / SKU</th>
                  <th>Recorded → Adjusted</th>
                  <th>Difference</th>
                  <th>Reason &amp; Staff</th>
                  <th>Reviewed By &amp; Decision</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {pagedCorrections.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={7}>
                      No stock correction history records match this view.
                    </td>
                  </tr>
                )}
                {pagedCorrections.map((row) => (
                  <tr key={row.key}>
                    <td><strong>{row.code}</strong></td>
                    <td>
                      <strong>{row.product}</strong>
                      <small className="wm-d-block wm-td-muted">{row.sku}</small>
                    </td>
                    <td>{row.recordedQty} → <strong>{row.countedQty} units</strong></td>
                    <td>
                      <strong className={row.variance < 0 ? 'wm-text-red' : 'wm-text-green'}>
                        {formatAdjustmentDiff(row.variance)}
                      </strong>
                    </td>
                    <td>
                      <span>{row.reason}</span>
                      <small className="wm-d-block wm-td-muted">Reported by {row.reportedBy}</small>
                    </td>
                    <td>
                      {renderDecisionBadge(row.decisionStatus)}
                      <small className="wm-d-block wm-td-muted" style={{ marginTop: '4px' }}>By {row.decidedBy}</small>
                    </td>
                    <td className="wm-td-muted">{row.dateLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={correctionHistoryRows.length}
            page={correctionPage}
            rowsPerPage={correctionRowsPerPage}
            label="corrections"
            onPageChange={setCorrectionPage}
            onRowsPerPageChange={(next) => {
              setCorrectionRowsPerPage(next)
              setCorrectionPage(1)
            }}
          />
        </section>
      )}

      {/* Section 3: Damaged Product History */}
      {(typeTab === 'All' || typeTab === 'Damaged Products') && (
        <section id="wm-section-history-damaged" className="wm-card wm-section-anchor">
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Damaged Product History</h3>
              <p>Approved and rejected decisions from Stock Adjustments → Damaged Products Details.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Product / SKU</th>
                  <th>Damage Category</th>
                  <th>Affected Qty</th>
                  <th>Reason &amp; Supplier</th>
                  <th>Reported / Reviewed By</th>
                  <th>Decision</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {pagedDamagedHistory.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={8}>
                      No damaged product history records match this view.
                    </td>
                  </tr>
                )}
                {pagedDamagedHistory.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.exceptionCode}</strong></td>
                    <td>
                      <strong>{row.product}</strong>
                      <small className="wm-d-block wm-td-muted">{row.sku} · {row.location}</small>
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          row.categoryLabel === 'Damaged by Supplier' ? 'wm-status-pill--low-stock' : 'wm-status-pill--out-of-stock'
                        }`}
                      >
                        <span className="wm-status-dot" />
                        {row.categoryLabel}
                      </span>
                    </td>
                    <td><strong className="wm-text-red">{row.qty} {row.unit}</strong></td>
                    <td>
                      <span>{row.reason}</span>
                      <small className="wm-d-block wm-td-muted">{row.supplier}</small>
                    </td>
                    <td>
                      <span>{row.reportedByName}</span>
                      <small className="wm-d-block wm-td-muted">Decision: {row.decidedByName}</small>
                    </td>
                    <td>{renderDecisionBadge(row.decisionStatus)}</td>
                    <td className="wm-td-muted">{row.dateLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={damagedHistoryRows.length}
            page={damagedPage}
            rowsPerPage={damagedRowsPerPage}
            label="damaged records"
            onPageChange={setDamagedPage}
            onRowsPerPageChange={(next) => {
              setDamagedRowsPerPage(next)
              setDamagedPage(1)
            }}
          />
        </section>
      )}

      {/* Section 4: Expired Product History */}
      {(typeTab === 'All' || typeTab === 'Expired Products') && (
        <section id="wm-section-history-expired" className="wm-card wm-section-anchor">
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Expired Product History</h3>
              <p>Approved and rejected decisions from Stock Adjustments → Expired Products Details.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Product / SKU</th>
                  <th>Expiry Category</th>
                  <th>Expired Qty</th>
                  <th>Reason &amp; Expiry</th>
                  <th>Reported / Reviewed By</th>
                  <th>Decision</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {pagedExpiredHistory.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={8}>
                      No expired product history records match this view.
                    </td>
                  </tr>
                )}
                {pagedExpiredHistory.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.exceptionCode}</strong></td>
                    <td>
                      <strong>{row.product}</strong>
                      <small className="wm-d-block wm-td-muted">{row.sku} · {row.location}</small>
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          row.categoryLabel === 'Expired by Supplier' ? 'wm-status-pill--low-stock' : 'wm-status-pill--out-of-stock'
                        }`}
                      >
                        <span className="wm-status-dot" />
                        {row.categoryLabel}
                      </span>
                    </td>
                    <td><strong className="wm-text-red">{row.qty} {row.unit}</strong></td>
                    <td>
                      <span>{row.reason}</span>
                      <small className="wm-d-block wm-td-muted">{row.supplier} · Exp: {row.expiryDate}</small>
                    </td>
                    <td>
                      <span>{row.reportedByName}</span>
                      <small className="wm-d-block wm-td-muted">Decision: {row.decidedByName}</small>
                    </td>
                    <td>{renderDecisionBadge(row.decisionStatus)}</td>
                    <td className="wm-td-muted">{row.dateLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={expiredHistoryRows.length}
            page={expiredPage}
            rowsPerPage={expiredRowsPerPage}
            label="expired records"
            onPageChange={setExpiredPage}
            onRowsPerPageChange={(next) => {
              setExpiredRowsPerPage(next)
              setExpiredPage(1)
            }}
          />
        </section>
      )}

      {/* Section 5: Quick Deals Sent to Branches */}
      {(typeTab === 'All' || typeTab === 'Quick Deals') && (
        <section id="wm-section-history-quick-deals" className="wm-card wm-section-anchor">
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Quick Deals Sent to Branches</h3>
              <p>Clearance price-reduction dispatches sent to branches from Exceptions and Damaged stock reviews.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Deal ID</th>
                  <th>Product / SKU</th>
                  <th>Quantity</th>
                  <th>Discount &amp; Price</th>
                  <th>Target Branch</th>
                  <th>Reason &amp; Expiry</th>
                  <th>Status</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {pagedQuickDeals.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={8}>
                      No Quick Deal history records match this view.
                    </td>
                  </tr>
                )}
                {pagedQuickDeals.map((qd) => (
                  <tr key={qd.id}>
                    <td>
                      <strong>{qd.id}</strong>
                      <small className="wm-d-block wm-td-muted">{qd.exceptionId}</small>
                    </td>
                    <td>
                      <strong>{qd.productName}</strong>
                      <small className="wm-d-block wm-td-muted">{qd.sku}</small>
                    </td>
                    <td><strong>{qd.measureLabel || `${qd.qty} units`}</strong></td>
                    <td>
                      <strong className="wm-text-primary">{qd.discountPercent}% Off</strong>
                      <small className="wm-d-block wm-td-muted">
                        LKR {qd.discountedUnitPriceLkr.toLocaleString()} (was LKR {qd.originalUnitPriceLkr.toLocaleString()})
                      </small>
                    </td>
                    <td>{qd.targetOrOrganization}</td>
                    <td>
                      <span>{qd.reason || 'Clearance offer'}</span>
                      <small className="wm-d-block wm-td-muted">Exp: {qd.expiryDate || '—'}</small>
                    </td>
                    <td>
                      <span className="wm-status-pill wm-status-pill--approved">
                        <span className="wm-status-dot" />
                        {qd.status}
                      </span>
                    </td>
                    <td className="wm-td-muted">{formatWarehouseLocalDateTime(qd.createdAtUtc || qd.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={quickDealRows.length}
            page={quickDealPage}
            rowsPerPage={quickDealRowsPerPage}
            label="quick deals"
            onPageChange={setQuickDealPage}
            onRowsPerPageChange={(next) => {
              setQuickDealRowsPerPage(next)
              setQuickDealPage(1)
            }}
          />
        </section>
      )}

      {/* Section 6: Returns Sent to Purchasing Manager */}
      {(typeTab === 'All' || typeTab === 'Returns') && (
        <section id="wm-section-history-returns" className="wm-card wm-section-anchor">
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Returns Sent to Purchasing Manager</h3>
              <p>Supplier return and credit replacement requests sent to Purchasing Manager.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Return ID</th>
                  <th>Product / SKU</th>
                  <th>Quantity</th>
                  <th>Purchasing Manager</th>
                  <th>Reason &amp; Notes</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {pagedReturns.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={8}>
                      No return history records match this view.
                    </td>
                  </tr>
                )}
                {pagedReturns.map((ret) => (
                  <tr key={ret.id}>
                    <td>
                      <strong>{ret.id}</strong>
                      <small className="wm-d-block wm-td-muted">{ret.exceptionId}</small>
                    </td>
                    <td>
                      <strong>{ret.productName}</strong>
                      <small className="wm-d-block wm-td-muted">{ret.sku}</small>
                    </td>
                    <td><strong>{ret.measureLabel || `${ret.qty} units`}</strong></td>
                    <td>{ret.targetOrOrganization}</td>
                    <td>
                      <span>{ret.reason || 'Supplier return'}</span>
                      {ret.notes && <small className="wm-d-block wm-td-muted">{ret.notes}</small>}
                    </td>
                    <td>{ret.expiryDate || '—'}</td>
                    <td>
                      <span className="wm-status-pill wm-status-pill--pending">
                        <span className="wm-status-dot" />
                        {ret.status}
                      </span>
                    </td>
                    <td className="wm-td-muted">{formatWarehouseLocalDateTime(ret.createdAtUtc || ret.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={returnRows.length}
            page={returnPage}
            rowsPerPage={returnRowsPerPage}
            label="returns"
            onPageChange={setReturnPage}
            onRowsPerPageChange={(next) => {
              setReturnRowsPerPage(next)
              setReturnPage(1)
            }}
          />
        </section>
      )}

      {/* Section 7: Charity Allocations */}
      {(typeTab === 'All' || typeTab === 'Charity') && (
        <section id="wm-section-history-charity" className="wm-card wm-section-anchor">
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Charity Allocations</h3>
              <p>Stock cleared after quality screening for community &amp; charity donation.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Allocation ID</th>
                  <th>Product / SKU</th>
                  <th>Quantity</th>
                  <th>Charity Organization</th>
                  <th>Handling Notes</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {pagedCharities.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={8}>
                      No charity allocation history records match this view.
                    </td>
                  </tr>
                )}
                {pagedCharities.map((chr) => (
                  <tr key={chr.id}>
                    <td>
                      <strong>{chr.id}</strong>
                      <small className="wm-d-block wm-td-muted">{chr.exceptionId}</small>
                    </td>
                    <td>
                      <strong>{chr.productName}</strong>
                      <small className="wm-d-block wm-td-muted">{chr.sku}</small>
                    </td>
                    <td><strong>{chr.measureLabel || `${chr.qty} units`}</strong></td>
                    <td>{chr.targetOrOrganization}</td>
                    <td>{chr.notes || '—'}</td>
                    <td>{chr.expiryDate || '—'}</td>
                    <td>
                      <span className="wm-status-pill wm-status-pill--approved">
                        <span className="wm-status-dot" />
                        {chr.status}
                      </span>
                    </td>
                    <td className="wm-td-muted">{formatWarehouseLocalDateTime(chr.createdAtUtc || chr.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={charityRows.length}
            page={charityPage}
            rowsPerPage={charityRowsPerPage}
            label="allocations"
            onPageChange={setCharityPage}
            onRowsPerPageChange={(next) => {
              setCharityRowsPerPage(next)
              setCharityPage(1)
            }}
          />
        </section>
      )}

      {/* Section 8: Disposed Products */}
      {(typeTab === 'All' || typeTab === 'Disposed Products') && (
        <section id="wm-section-history-disposals" className="wm-card wm-section-anchor">
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Disposed Products</h3>
              <p>Expired and unsellable damaged stock logged for certified disposal.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Disposal ID</th>
                  <th>Product / SKU</th>
                  <th>Quantity</th>
                  <th>Disposal Method</th>
                  <th>Reason &amp; Verification</th>
                  <th>Expiry Date</th>
                  <th>Status</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {pagedDisposals.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={8}>
                      No disposed product history records match this view.
                    </td>
                  </tr>
                )}
                {pagedDisposals.map((dsp) => (
                  <tr key={dsp.id}>
                    <td>
                      <strong>{dsp.id}</strong>
                      <small className="wm-d-block wm-td-muted">{dsp.exceptionId}</small>
                    </td>
                    <td>
                      <strong>{dsp.productName}</strong>
                      <small className="wm-d-block wm-td-muted">{dsp.sku}</small>
                    </td>
                    <td><strong className="wm-text-red">{dsp.measureLabel || `${dsp.qty} units`}</strong></td>
                    <td>{dsp.targetOrOrganization}</td>
                    <td>
                      <span>{dsp.reason || 'Write-off disposal'}</span>
                      {dsp.notes && <small className="wm-d-block wm-td-muted">{dsp.notes}</small>}
                    </td>
                    <td>{dsp.expiryDate || '—'}</td>
                    <td>
                      <span className="wm-status-pill wm-status-pill--rejected">
                        <span className="wm-status-dot" />
                        {dsp.status}
                      </span>
                    </td>
                    <td className="wm-td-muted">{formatWarehouseLocalDateTime(dsp.createdAtUtc || dsp.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={disposalRows.length}
            page={disposalPage}
            rowsPerPage={disposalRowsPerPage}
            label="disposals"
            onPageChange={setDisposalPage}
            onRowsPerPageChange={(next) => {
              setDisposalRowsPerPage(next)
              setDisposalPage(1)
            }}
          />
        </section>
      )}

      {/* Section 9: Storage Location Update History */}
      {(typeTab === 'All' || typeTab === 'Storage Locations') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Storage Location Update History</h3>
              <p>Track product relocations and zone, rack or shelf changes.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Location Event</th>
                  <th>Reference</th>
                  <th>Movement Detail</th>
                  <th>Updated By</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {isRealMode && relocationLogs.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={5}>
                      No relocations match this view.
                    </td>
                  </tr>
                )}
                {pagedRelocationLogs.map((log, index) => {
                  const safeLocPage = Math.min(locationPage, Math.max(1, Math.ceil(relocationLogs.length / locationRowsPerPage)))
                  const shortLocCode = getShortLogCode(log, 'LOC', (safeLocPage - 1) * locationRowsPerPage + index)
                  const displayTime = log.createdAt ? formatWarehouseLocalDateTime(log.createdAt) : log.timestamp
                  return (
                    <tr key={log.id + '-loc-' + index}>
                      <td><strong>{shortLocCode}</strong></td>
                      <td className="wm-td-muted">{log.reference}</td>
                      <td>{log.detail}</td>
                      <td>{resolveDisplayByIdentifier(log.actor, log.actorName)}</td>
                      <td className="wm-td-muted">{displayTime}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={relocationLogs.length}
            page={locationPage}
            rowsPerPage={locationRowsPerPage}
            label="location events"
            onPageChange={setLocationPage}
            onRowsPerPageChange={(next) => {
              setLocationRowsPerPage(next)
              setLocationPage(1)
            }}
          />
        </section>
      )}

      {/* Section 10: Exceptions History */}
      {(typeTab === 'All' || typeTab === 'Exceptions') && (
        <section className="wm-card">
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Exceptions History</h3>
              <p>Warehouse and branch-reported damages, expiry and transfer issues.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Exception ID</th>
                  <th>Issue / Product</th>
                  <th>Reported By</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Date &amp; Time</th>
                </tr>
              </thead>
              <tbody>
                {isRealMode && filteredExceptions.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={6}>
                      No exceptions match this view.
                    </td>
                  </tr>
                )}
                {pagedExceptions.map((exc) => (
                  <tr key={exc.id}>
                    <td><strong>{exc.id}</strong></td>
                    <td>{exc.type} · {exc.product}</td>
                    <td className="wm-td-muted">{resolveDisplayByIdentifier(exc.reportedBy, exc.reportedByName)}</td>
                    <td>
                      <strong className={exc.severity === 'High' ? 'wm-text-red' : 'wm-text-amber'}>
                        {exc.severity}
                      </strong>
                    </td>
                    <td>{renderDecisionBadge(exc.status)}</td>
                    <td className="wm-td-muted">{formatWarehouseLocalDateTime(exc.createdAtUtc || exc.reportedDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={filteredExceptions.length}
            page={exceptionPage}
            rowsPerPage={exceptionRowsPerPage}
            label="exceptions"
            onPageChange={setExceptionPage}
            onRowsPerPageChange={(next) => {
              setExceptionRowsPerPage(next)
              setExceptionPage(1)
            }}
          />
        </section>
      )}

      {/* Section 11: Approved Branch Requests History */}
      {(typeTab === 'All' || typeTab === 'Approved Requests') && (
        <section id="wm-section-history-approved" className="wm-card wm-section-anchor" style={{ scrollMarginTop: '16px' }}>
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Approved Requests History</h3>
              <p>Permanent ledger of all approved branch requisitions, quantities, and approval timestamps (retained beyond the 2-day queue window).</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Destination Branch</th>
                  <th>Products Approved</th>
                  <th>Units Approved</th>
                  <th>Approved By</th>
                  <th>Approved Date &amp; Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {approvedRequestHistoryRows.length === 0 ? (
                  <tr>
                    <td className="wm-empty-cell" colSpan={7}>
                      No approved request history records match this view.
                    </td>
                  </tr>
                ) : (
                  pagedApprovedRequestHistory.map((row) => (
                    <tr key={row.id}>
                      <td><strong>{row.requestCode}</strong></td>
                      <td>
                        <strong>{row.branchName}</strong>
                        <small className="wm-d-block wm-td-muted">{row.branchCode}</small>
                      </td>
                      <td>{row.itemsSummary || '—'}</td>
                      <td><strong>{row.totalUnits} units</strong></td>
                      <td>{row.approvedBy}</td>
                      <td className="wm-td-muted">{row.dateLabel}</td>
                      <td>{renderDecisionBadge('Approved')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={approvedRequestHistoryRows.length}
            page={approvedReqPage}
            rowsPerPage={approvedReqRowsPerPage}
            label="approved requests"
            onPageChange={setApprovedReqPage}
            onRowsPerPageChange={(next) => {
              setApprovedReqRowsPerPage(next)
              setApprovedReqPage(1)
            }}
          />
        </section>
      )}

      {/* Section 12: Completed Branch Dispatches History */}
      {(typeTab === 'All' || typeTab === 'Completed Requests') && (
        <section id="wm-section-history-completed" className="wm-card wm-section-anchor" style={{ scrollMarginTop: '16px' }}>
          <div className="wm-card-head">
            <div>
              <h3 className="wm-card-title">Completed Requests History</h3>
              <p>Permanent ledger of completed branch dispatches, delivered quantities, assigned staff, and completion timestamps.</p>
            </div>
          </div>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Packing Slip / Picking ID</th>
                  <th>Request ID</th>
                  <th>Destination Branch</th>
                  <th>Product &amp; SKU</th>
                  <th>Units Delivered</th>
                  <th>Staff Member</th>
                  <th>Approved By</th>
                  <th>Completed Date &amp; Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {completedDispatchHistoryRows.length === 0 ? (
                  <tr>
                    <td className="wm-empty-cell" colSpan={9}>
                      No completed dispatch history records match this view.
                    </td>
                  </tr>
                ) : (
                  pagedCompletedDispatchHistory.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.packingSlipId}</strong>
                        {row.packingSlipId !== row.taskCode && (
                          <small className="wm-d-block wm-td-muted">{row.taskCode}</small>
                        )}
                      </td>
                      <td>{row.requestCode}</td>
                      <td>
                        <strong>{row.branchName}</strong>
                        <small className="wm-d-block wm-td-muted">{row.branchCode}</small>
                      </td>
                      <td>
                        <strong>{row.productName}</strong>
                        <small className="wm-d-block wm-td-muted">SKU: {row.sku}</small>
                      </td>
                      <td><strong>{row.units} units</strong></td>
                      <td>{row.staffMember}</td>
                      <td>{row.approvedBy}</td>
                      <td className="wm-td-muted">{row.dateLabel}</td>
                      <td>{renderDecisionBadge('Resolved')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <WarehousePaginationBar
            total={completedDispatchHistoryRows.length}
            page={completedDispPage}
            rowsPerPage={completedDispRowsPerPage}
            label="completed dispatches"
            onPageChange={setCompletedDispPage}
            onRowsPerPageChange={(next) => {
              setCompletedDispRowsPerPage(next)
              setCompletedDispPage(1)
            }}
          />
        </section>
      )}

      {downloadModal && (
        <WarehouseConfirmModal
          title="Audit History Exported"
          description="The selected activity records have been exported to CSV."
          badgeText="CSV Exported"
          backLabel="Done"
          onClose={() => setDownloadModal(false)}
        />
      )}
    </div>
  )
}
