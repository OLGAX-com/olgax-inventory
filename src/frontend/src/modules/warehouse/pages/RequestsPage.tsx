import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type BranchRequest, type WarehouseProduct } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { RequestFulfillmentManagement } from '../components/RequestFulfillmentManagement'
import { downloadWarehouseCsv } from '../utils/warehouseExport'
import { PURCHASING_MANAGER_NAME } from '../data/warehouseConstants'
import type { InboundPurchaseOrderApi, RegularPurchaseScheduleApi } from '../../../services/api/warehouseService'

const replenishmentRows = [
  { id: 'RPL-2042', items: 'Araliya Rice 5kg, Kotmale Milk 1L', qty: '150 units', date: '18 Oct 2026', to: PURCHASING_MANAGER_NAME, status: 'Approved' },
  { id: 'RPL-2041', items: 'Brown Sugar 1kg, Watawala Tea 200g', qty: '120 units · 160 units', date: '17 Oct 2026', to: PURCHASING_MANAGER_NAME, status: 'In Progress' },
  { id: 'RPL-2040', items: 'Flour 1kg, Eggs 10pk', qty: '180 units', date: '15 Oct 2026', to: PURCHASING_MANAGER_NAME, status: 'Received' },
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

const QUANTITY_CHANGE_REASONS = [
  'Low stock in central warehouse',
  'Overstock in central warehouse (sending extra)',
  'Damaged stock in storage',
  'Expired batch removed',
  'Partial allocation for branch balance',
  'Pending supplier replenishment',
  'Quality hold / Quarantine',
  'Other',
] as const

function resolveRequestItemDisplay(
  item: { sku: string; name: string },
  products: WarehouseProduct[]
) {
  const exact = products.find((p) => p.sku.toLowerCase() === item.sku.toLowerCase())
  if (exact) return { sku: exact.sku, name: exact.name }
  if (item.sku.toUpperCase() === 'SAMPLE-RICE-01') {
    const riceMatch = products.find(
      (p) => p.sku.toUpperCase() === 'SKU-R25' || p.name.toLowerCase().includes('keeri samba rice')
    )
    if (riceMatch) return { sku: riceMatch.sku, name: riceMatch.name }
  }
  return { sku: item.sku, name: item.name }
}

type PaginatedResult<T> = {
  safePage: number
  totalPages: number
  pagedItems: T[]
}

function paginateRows<T>(items: T[], page: number, rowsPerPage: number): PaginatedResult<T> {
  const totalPages = Math.max(1, Math.ceil(items.length / rowsPerPage))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * rowsPerPage
  return {
    safePage,
    totalPages,
    pagedItems: items.slice(start, start + rowsPerPage),
  }
}

interface RequestTablePaginationProps {
  totalItems: number
  itemLabel: string
  rowsPerPage: number
  page: number
  onRowsPerPageChange: (nextRows: number) => void
  onPageChange: (nextPage: number) => void
}

function RequestTablePagination({
  totalItems,
  itemLabel,
  rowsPerPage,
  page,
  onRowsPerPageChange,
  onPageChange,
}: RequestTablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage))
  const safePage = Math.min(Math.max(1, page), totalPages)

  return (
    <div className="wm-pagination-bar">
      <span>
        Showing {totalItems === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
        {Math.min(safePage * rowsPerPage, totalItems)} of {totalItems} {itemLabel}
      </span>
      <div className="wm-pagination-controls">
        <span>Rows per page</span>
        <select
          className="wm-select"
          style={{ width: '64px', height: '30px' }}
          aria-label={`Rows per page for ${itemLabel}`}
          value={rowsPerPage}
          onChange={(e) => {
            onRowsPerPageChange(Number(e.target.value))
            onPageChange(1)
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
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
        >
          Previous
        </button>
        <span className="wm-page-num">{safePage}</span>
        <span>of {totalPages}</span>
        <button
          type="button"
          className="wm-btn wm-btn--outline wm-btn--sm"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
        >
          Next
        </button>
      </div>
    </div>
  )
}

function getProductSuggestions(
  products: WarehouseProduct[],
  query: string,
  excludeNames: Set<string> = new Set()
): WarehouseProduct[] {
  const normalizedQuery = query.trim().toLowerCase()
  const matches = products.filter((p) => {
    if (excludeNames.has(p.name.toLowerCase())) return false
    if (!normalizedQuery) return true
    return (
      p.name.toLowerCase().includes(normalizedQuery) ||
      p.sku.toLowerCase().includes(normalizedQuery) ||
      p.category.toLowerCase().includes(normalizedQuery)
    )
  })
  return matches
    .sort((a, b) => {
      const aStarts = normalizedQuery && a.name.toLowerCase().startsWith(normalizedQuery) ? 0 : 1
      const bStarts = normalizedQuery && b.name.toLowerCase().startsWith(normalizedQuery) ? 0 : 1
      if (aStarts !== bStarts) return aStarts - bStarts
      const aLow = a.status === 'Out of Stock' ? 0 : a.status === 'Low Stock' ? 1 : 2
      const bLow = b.status === 'Out of Stock' ? 0 : b.status === 'Low Stock' ? 1 : 2
      if (aLow !== bLow) return aLow - bLow
      return a.name.localeCompare(b.name)
    })
    .slice(0, 8)
}

function getDeliveryStatusPillClass(status: string): string {
  if (status === 'Arrived') return 'wm-status-pill--approved'
  if (status === 'Not Arrived' || status === 'Delayed') return 'wm-status-pill--rejected'
  if (status === 'Pending Delivery') return 'wm-status-pill--pending'
  if (status === 'New Product') return 'wm-status-pill--blue'
  return 'wm-status-pill--blue'
}

export function RequestsPage() {
  const {
    requests,
    pickingTasks,
    products,
    staff,
    assignableStaff = [],
    replenishments,
    regularPurchases = [],
    goodsReceipts,
    inboundPurchaseOrders,
    approveBranchRequest,
    rejectBranchRequest,
    adjustBranchRequestQuantity,
    createReplenishmentRequest,
    createRegularPurchase,
    updateRegularPurchase,
    deleteRegularPurchase,
    receiveInboundGoods,
    isRealMode,
  } = useWarehouse()

  const [incomingSearch, setIncomingSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('All')
  const [filterStatus, setFilterStatus] = useState<string>('All')
  const [rplStatus, setRplStatus] = useState('All')
  const [regStatus, setRegStatus] = useState('All')
  const [rcvStatus, setRcvStatus] = useState('All')
  const [dspStatus, setDspStatus] = useState('All')
  const [incomingPage, setIncomingPage] = useState(1)
  const [incomingRowsPerPage, setIncomingRowsPerPage] = useState(4)
  const [regPage, setRegPage] = useState(1)
  const [regRowsPerPage, setRegRowsPerPage] = useState(4)
  const [rplPage, setRplPage] = useState(1)
  const [rplRowsPerPage, setRplRowsPerPage] = useState(4)
  const [rcvPage, setRcvPage] = useState(1)
  const [rcvRowsPerPage, setRcvRowsPerPage] = useState(4)
  const [dspPage, setDspPage] = useState(1)
  const [dspRowsPerPage, setDspRowsPerPage] = useState(4)

  const [openedRequest, setSelectedRequest] = useState<BranchRequest | null>(null)
  const selectedRequest = openedRequest && requests.find(r => r.id === openedRequest.id)
  const [approveAssignee, setApproveAssignee] = useState('')
  const [rejectingRequest, setRejectingRequest] = useState<BranchRequest | null>(null)
  const [rejectReason, setRejectReason] = useState(isRealMode ? '' : 'Stock balance insufficient in central staging.')
  const [adjustingRequest, setAdjustingRequest] = useState<BranchRequest | null>(null)
  const [adjustQtys, setAdjustQtys] = useState<Record<string, string>>({})
  const [adjustReason, setAdjustReason] = useState<string>(QUANTITY_CHANGE_REASONS[0])
  const [adjustNote, setAdjustNote] = useState('')
  const [submittingAdjust, setSubmittingAdjust] = useState(false)
  const [confirmationNotice, setConfirmationNotice] = useState<{ title: string; desc: string } | null>(null)
  const [newRplOpen, setNewRplOpen] = useState(false)
  const [rplItemsInput, setRplItemsInput] = useState('')
  const [rplSuggestOpen, setRplSuggestOpen] = useState(false)
  const [rplActiveIdx, setRplActiveIdx] = useState(0)
  const [rplQtyNumber, setRplQtyNumber] = useState(isRealMode ? '' : '100')
  const [rplQtyUnit, setRplQtyUnit] = useState('units')
  const [rplNotesInput, setRplNotesInput] = useState('')
  const [regModalOpen, setRegModalOpen] = useState(false)
  const [editingReg, setEditingReg] = useState<RegularPurchaseScheduleApi | null>(null)
  const [removingReg, setRemovingReg] = useState<RegularPurchaseScheduleApi | null>(null)
  const [regItemSku, setRegItemSku] = useState('')
  const [regItemName, setRegItemName] = useState('')
  const [regSuggestOpen, setRegSuggestOpen] = useState(false)
  const [regActiveIdx, setRegActiveIdx] = useState(0)
  const [regQty, setRegQty] = useState('')
  const [regUnit, setRegUnit] = useState('units')
  const [regFrequencyDays, setRegFrequencyDays] = useState('7')
  const [regLastStatus, setRegLastStatus] = useState('New Product')
  const [regLastDate, setRegLastDate] = useState('')
  const [regNotes, setRegNotes] = useState('')
  const [submittingReg, setSubmittingReg] = useState(false)
  const [receiveModalOpen, setReceiveModalOpen] = useState(false)
  const [receiveRef, setReceiveRef] = useState('')
  const [receiveSupplier, setReceiveSupplier] = useState(isRealMode ? '' : 'Araliya Agro Mills')
  const [receiveSku, setReceiveSku] = useState(products[0]?.sku || (isRealMode ? '' : 'SKU-R25'))
  const [receiveQty, setReceiveQty] = useState(isRealMode ? '' : '50')
  const [submittingInbound, setSubmittingInbound] = useState(false)

  const branchRequestsSectionRef = useRef<HTMLElement | null>(null)
  const replenishmentsSectionRef = useRef<HTMLElement | null>(null)
  const receivedSectionRef = useRef<HTMLElement | null>(null)
  const stockSentSectionRef = useRef<HTMLElement | null>(null)

  const scrollToSection = (ref: { current: HTMLElement | null }) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const displayReplenishments = isRealMode || replenishments.length > 0 ? replenishments : replenishmentRows
  const displayReceived = isRealMode || goodsReceipts.length > 0 ? goodsReceipts : receivedRows
  const displayDispatches = useMemo(() => {
    if (!isRealMode) return dispatchRows
    const dispatchedRequests = requests.filter((r) => r.status === 'Dispatched')
    return dispatchedRequests.map((req) => {
      const donePick = pickingTasks.find((p) => p.requestId === req.id && (p.status === 'Completed' || p.status === 'Ready for Dispatch'))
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

  const rplSegments = rplItemsInput.split(',')
  const rplPrefixItems = rplSegments.slice(0, -1).map((s) => s.trim()).filter(Boolean)
  const rplActiveQuery = (rplSegments[rplSegments.length - 1] ?? '').trim().toLowerCase()

  const rplSuggestions = useMemo(() => {
    const chosenNames = new Set(rplPrefixItems.map((name) => name.toLowerCase()))
    return getProductSuggestions(products, rplActiveQuery, chosenNames)
  }, [products, rplActiveQuery, rplPrefixItems])

  const regSuggestions = useMemo(
    () => getProductSuggestions(products, regItemName || regItemSku),
    [products, regItemName, regItemSku]
  )

  const openNewRegularModal = () => {
    setEditingReg(null)
    setRegItemSku('')
    setRegItemName('')
    setRegQty('')
    setRegUnit('units')
    setRegFrequencyDays('7')
    setRegLastStatus('New Product')
    setRegLastDate('')
    setRegNotes('')
    setRegSuggestOpen(false)
    setRegActiveIdx(0)
    setRegModalOpen(true)
  }

  const openEditRegularModal = (schedule: RegularPurchaseScheduleApi) => {
    setEditingReg(schedule)
    setRegItemSku(schedule.itemSku)
    setRegItemName(schedule.itemName)
    setRegQty(String(schedule.quantity))
    setRegUnit(schedule.unit || 'units')
    setRegFrequencyDays(String(schedule.frequencyDays))
    setRegLastStatus(schedule.lastDeliveryStatus || 'Scheduled')
    setRegLastDate(schedule.lastDeliveryDate || '')
    setRegNotes(schedule.notes || '')
    setRegSuggestOpen(false)
    setRegActiveIdx(0)
    setRegModalOpen(true)
  }

  const applyRegularSuggestion = (product: WarehouseProduct) => {
    setRegItemSku(product.sku)
    setRegItemName(product.name)
    setRegSuggestOpen(false)
    setRegActiveIdx(0)
  }

  const handleRegularItemKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!regSuggestOpen || regSuggestions.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setRegActiveIdx((idx) => (idx + 1) % regSuggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setRegActiveIdx((idx) => (idx - 1 + regSuggestions.length) % regSuggestions.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const picked = regSuggestions[Math.min(regActiveIdx, regSuggestions.length - 1)]
      if (picked) applyRegularSuggestion(picked)
    } else if (e.key === 'Escape') {
      setRegSuggestOpen(false)
    }
  }

  const regQtyNum = Number(regQty)
  const regFreqNum = Number(regFrequencyDays)
  const validRegularForm = Boolean(
    regItemSku.trim() &&
    regItemName.trim() &&
    Number.isFinite(regQtyNum) &&
    regQtyNum > 0 &&
    Number.isInteger(regFreqNum) &&
    regFreqNum >= 1 &&
    regFreqNum <= 3650
  )

  const handleSaveRegularPurchase = async () => {
    if (!validRegularForm || submittingReg) return
    const payload = {
      itemSku: regItemSku.trim(),
      itemName: regItemName.trim(),
      quantity: regQtyNum,
      unit: regUnit,
      frequencyDays: regFreqNum,
      lastDeliveryStatus: regLastStatus,
      lastDeliveryDate: regLastDate.trim() || undefined,
      notes: regNotes.trim() || undefined,
    }
    setSubmittingReg(true)
    try {
      if (editingReg) {
        if (!updateRegularPurchase) return
        await updateRegularPurchase(editingReg.id, payload)
        setConfirmationNotice({
          title: 'Regular Purchasing Updated',
          desc: `Updated ${payload.itemSku} / ${payload.itemName} (${payload.quantity} ${payload.unit} every ${payload.frequencyDays} days) and synced with Purchasing Manager.`,
        })
      } else {
        if (!createRegularPurchase) return
        await createRegularPurchase(payload)
        setConfirmationNotice({
          title: 'Regular Purchasing Item Added',
          desc: `Added ${payload.itemSku} / ${payload.itemName} (${payload.quantity} ${payload.unit} every ${payload.frequencyDays} days) and sent to Purchasing Manager.`,
        })
      }
      setRegModalOpen(false)
      setEditingReg(null)
    } catch {
      // Provider surfaces errors while keeping modal open.
    } finally {
      setSubmittingReg(false)
    }
  }

  const handleConfirmDeleteRegular = async () => {
    if (!removingReg || !deleteRegularPurchase || submittingReg) return
    setSubmittingReg(true)
    try {
      await deleteRegularPurchase(removingReg.id)
      const label = `${removingReg.itemSku} / ${removingReg.itemName}`
      setRemovingReg(null)
      setConfirmationNotice({
        title: 'Regular Purchasing Item Removed',
        desc: `Removed ${label} from the regular purchasing schedule.`,
      })
    } catch {
      // Provider surfaces errors.
    } finally {
      setSubmittingReg(false)
    }
  }

  const applyReplenishmentSuggestion = (product: WarehouseProduct) => {
    const nextItems = [...rplPrefixItems, product.name].join(', ')
    setRplItemsInput(nextItems)
    setRplSuggestOpen(false)
    setRplActiveIdx(0)
  }

  const handleReplenishmentItemKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!rplSuggestOpen || rplSuggestions.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setRplActiveIdx((idx) => (idx + 1) % rplSuggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setRplActiveIdx((idx) => (idx - 1 + rplSuggestions.length) % rplSuggestions.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const picked = rplSuggestions[Math.min(rplActiveIdx, rplSuggestions.length - 1)]
      if (picked) applyReplenishmentSuggestion(picked)
    } else if (e.key === 'Escape') {
      setRplSuggestOpen(false)
    }
  }

  const rplQtyNumValue = Number(rplQtyNumber)
  const validReplenishmentQty = rplQtyNumber.trim() !== '' && Number.isFinite(rplQtyNumValue) && rplQtyNumValue > 0

  const handleSubmitReplenishment = async () => {
    if (!rplItemsInput.trim() || !validReplenishmentQty || submittingInbound) return
    const formattedQty = `${rplQtyNumber.trim()} ${rplQtyUnit}`
    setSubmittingInbound(true)
    try {
      await createReplenishmentRequest({
        items: rplItemsInput.trim(),
        quantities: formattedQty,
        purchasingOfficer: isRealMode ? undefined : 'Sakith Wijesinghe',
        notes: rplNotesInput.trim(),
      })
      setNewRplOpen(false)
      setRplItemsInput('')
      setRplQtyNumber(isRealMode ? '' : '100')
      setRplQtyUnit('units')
      setRplNotesInput('')
      setRplSuggestOpen(false)
      setConfirmationNotice({
        title: 'Replenishment Request Sent',
        desc: 'Sent to Purchasing Manager and recorded in warehouse replenishment history.',
      })
    } catch {
      // The provider reports the failure. Leave the form and its draft open.
    } finally {
      setSubmittingInbound(false)
    }
  }

  const selectedOrder = inboundPurchaseOrders.find(po => po.reference === receiveRef)
  const outstanding = selectedOrder?.lines.filter(line => line.orderedQty > line.receivedQty)
  const orderLine = outstanding?.find(line => line.productCode === receiveSku)
  const quantityLimit = orderLine ? orderLine.orderedQty - orderLine.receivedQty : undefined
  const validReference = selectedOrder || displayReplenishments.some(r => r.id === receiveRef.trim() && r.status !== 'Received')
  const validReceipt = Boolean(validReference && receiveSupplier.trim() && receiveSku &&
    Number.isSafeInteger(Number(receiveQty)) && Number(receiveQty) > 0 &&
    (!selectedOrder || (orderLine && Number(receiveQty) <= (quantityLimit ?? 0))))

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
    const q = incomingSearch.trim().toLowerCase()
    return requests.filter((r) => {
      const matchSearch =
        q === '' ||
        r.id.toLowerCase().includes(q) ||
        r.branchName.toLowerCase().includes(q) ||
        r.branchCode.toLowerCase().includes(q) ||
        r.title?.toLowerCase().includes(q) ||
        r.requestedBy?.toLowerCase().includes(q) ||
        r.groupId?.toLowerCase().includes(q) ||
        r.items.some((item) => {
          const resolved = resolveRequestItemDisplay(item, products)
          return (
            resolved.sku.toLowerCase().includes(q) ||
            resolved.name.toLowerCase().includes(q) ||
            item.sku.toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q)
          )
        })
      const matchBranch = branchFilter === 'All' || r.branchName === branchFilter
      const matchStatus = filterStatus === 'All' || r.status === filterStatus
      return matchSearch && matchBranch && matchStatus
    })
  }, [requests, incomingSearch, branchFilter, filterStatus, products])

  const visibleRegularPurchases = regularPurchases.filter((r) => regStatus === 'All' || r.lastDeliveryStatus === regStatus)
  const visibleReplenishments = displayReplenishments.filter((r) => rplStatus === 'All' || r.status === rplStatus)
  const visibleReceived = displayReceived.filter((r) => rcvStatus === 'All' || r.status === rcvStatus)
  const visibleDispatches = displayDispatches.filter((r) => dspStatus === 'All' || r.status === dspStatus)
  const { pagedItems: pagedRequests } = paginateRows(filteredRequests, incomingPage, incomingRowsPerPage)
  const { pagedItems: pagedRegularPurchases } = paginateRows(visibleRegularPurchases, regPage, regRowsPerPage)
  const { pagedItems: pagedReplenishments } = paginateRows(visibleReplenishments, rplPage, rplRowsPerPage)
  const { pagedItems: pagedReceived } = paginateRows(visibleReceived, rcvPage, rcvRowsPerPage)
  const { pagedItems: pagedDispatches } = paginateRows(visibleDispatches, dspPage, dspRowsPerPage)
  const pendingCount = requests.filter((r) => r.status === 'Pending').length

  const staffAssigneeOptions = isRealMode
    ? assignableStaff.map((member) => ({ value: `@${member.username}`, label: `${member.displayName} (@${member.username})` }))
    : staff.map((member) => ({ value: member.name, label: `${member.name} · ${member.zone}` }))
  const effectiveApproveAssignee = approveAssignee || '@pool'

  const handleApprove = async (req: BranchRequest) => {
    const assignee = effectiveApproveAssignee || undefined
    if (await approveBranchRequest(req.id, assignee) === false) return
    setSelectedRequest(null)
    setApproveAssignee('')
    setConfirmationNotice({
      title: 'Branch Request Approved',
      desc: `Approved ${req.totalUnits} units for ${req.branchName} (${req.id}).${
        assignee && assignee !== '@pool'
          ? ` Assigned to ${assignee} for picking & packing.`
          : ' Released to Warehouse Staff queue for picking & packing.'
      }`,
    })
  }

  const handleConfirmReject = async () => {
    if (!rejectingRequest) return
    if (await rejectBranchRequest(rejectingRequest.id, rejectReason) === false) return
    setRejectingRequest(null)
    setConfirmationNotice({
      title: 'Requisition Rejected',
      desc: `Marked ${rejectingRequest.id} as rejected: ${rejectReason}`,
    })
  }

  const handleOpenAdjustQuantity = (req: BranchRequest) => {
    const initial: Record<string, string> = {}
    for (const item of req.items) initial[item.sku] = String(item.qty)
    setAdjustQtys(initial)
    setAdjustReason(QUANTITY_CHANGE_REASONS[0])
    setAdjustNote('')
    setSelectedRequest(null)
    setAdjustingRequest(req)
  }

  const adjustItemsPayload = adjustingRequest
    ? adjustingRequest.items.map((item) => ({
        sku: item.sku,
        quantity: Number(adjustQtys[item.sku] ?? item.qty),
      }))
    : []

  const validAdjustInput = Boolean(
    adjustingRequest &&
    adjustItemsPayload.length > 0 &&
    adjustItemsPayload.every((line, i) => Number.isSafeInteger(line.quantity) && line.quantity >= 1 &&
      line.quantity <= (adjustingRequest.items[i].requestedQty ?? Number.MAX_SAFE_INTEGER)) &&
    adjustReason.trim() !== '' &&
    (adjustReason !== 'Other' || adjustNote.trim() !== '')
  )

  const handleConfirmAdjustQuantity = async () => {
    if (!adjustingRequest || !validAdjustInput || submittingAdjust) return
    setSubmittingAdjust(true)
    try {
      const ok = await adjustBranchRequestQuantity(
        adjustingRequest.id,
        adjustItemsPayload,
        adjustReason,
        adjustNote.trim() || undefined
      )
      if (ok === false) return
      const nextTotal = adjustItemsPayload.reduce((sum, item) => sum + item.quantity, 0)
      const reasonLabel = adjustNote.trim() ? `${adjustReason} — ${adjustNote.trim()}` : adjustReason
      const reqId = adjustingRequest.id
      setAdjustingRequest(null)
      setConfirmationNotice({
        title: 'Supply Quantity Updated',
        desc: `Updated ${reqId} supply quantity to ${nextTotal} units (${reasonLabel}). You can now approve the request.`,
      })
    } finally {
      setSubmittingAdjust(false)
    }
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
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? String(products.length).padStart(2, '0') : '442'}</span></div>
          <span className="wm-metric-foot">Product variants recorded in the warehouse</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">In Stock</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="box" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? String(products.filter(p => p.status === 'In Stock').length).padStart(2, '0') : '411'}</span></div>
          <span className="wm-metric-foot">SKUs with adequate stock</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Low Stock</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber"><WarehouseIcon name="exceptions" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? String(products.filter(p => p.status === 'Low Stock').length).padStart(2, '0') : '26'}</span></div>
          <span className="wm-metric-foot">Below reorder threshold</span>
        </div>

        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Out of Stock</span>
            <img src="/figma-assets/warehouse/kpi-out-stock.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? String(products.filter(p => p.stock === 0).length).padStart(2, '0') : '05'}</span></div>
          <span className="wm-metric-foot">SKUs with zero available stock</span>
        </div>

        <button
          type="button"
          className="wm-metric-card wm-metric-card--blue wm-metric-card--clickable"
          style={{ textAlign: 'left' }}
          onClick={() => scrollToSection(branchRequestsSectionRef)}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">Branch Requests</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue"><WarehouseIcon name="request" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{String(isRealMode ? pendingCount : pendingCount + 10).padStart(2, '0')}</span></div>
          <span className="wm-metric-foot">Incoming requests from branches</span>
        </button>

        <button
          type="button"
          className="wm-metric-card wm-metric-card--teal wm-metric-card--clickable"
          style={{ textAlign: 'left' }}
          onClick={() => scrollToSection(replenishmentsSectionRef)}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">Replenishment Requests</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="staff" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? String(replenishments.length).padStart(2, '0') : '30'}</span></div>
          <span className="wm-metric-foot">{isRealMode ? 'Recorded for purchasing' : 'Sent to Purchasing Manager'}</span>
        </button>

        <button
          type="button"
          className="wm-metric-card wm-metric-card--green wm-metric-card--clickable"
          style={{ textAlign: 'left' }}
          onClick={() => scrollToSection(receivedSectionRef)}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">Received Inventory</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="box" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? String(goodsReceipts.length).padStart(2, '0') : '05'}</span></div>
          <span className="wm-metric-foot">Stock received via Purchasing Manager</span>
        </button>

        <button
          type="button"
          className="wm-metric-card wm-metric-card--blue wm-metric-card--clickable"
          style={{ textAlign: 'left' }}
          onClick={() => scrollToSection(stockSentSectionRef)}
        >
          <div className="wm-metric-head">
            <span className="wm-metric-title">Stock Sent</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue"><WarehouseIcon name="locations" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? String(displayDispatches.length).padStart(2, '0') : '09'}</span></div>
          <span className="wm-metric-foot">Dispatched to branch destinations</span>
        </button>
      </div>

      {/* Section 1: Branch Incoming Requests */}
      <section id="wm-section-requests-incoming" ref={branchRequestsSectionRef} className="wm-card" style={{ scrollMarginTop: '16px' }}>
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
                onChange={(e) => { setIncomingSearch(e.target.value); setIncomingPage(1) }}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Branch</label>
            <select className="wm-select" value={branchFilter} onChange={(e) => { setBranchFilter(e.target.value); setIncomingPage(1) }}>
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
              {isRealMode && filteredRequests.length === 0 && <tr><td className="wm-empty-cell" colSpan={6}>No branch requests match this view.</td></tr>}
              {pagedRequests.map((req) => (
                <tr key={req.id}>
                  <td>
                    <strong>{req.id}</strong>
                    {req.title && <small className="wm-d-block wm-td-muted">{req.title}</small>}
                  </td>
                  <td>
                    <strong>{req.branchCode} / {req.branchName}</strong>
                    <small className="wm-d-block wm-td-muted">{req.requestedBy ?? req.destinationBay}</small>
                  </td>
                  <td>
                    <strong>
                      {req.items
                        .map((i) => {
                          const resolved = resolveRequestItemDisplay(i, products)
                          return `${resolved.sku} / ${resolved.name}`
                        })
                        .join(', ')}
                    </strong>
                    <small className="wm-d-block wm-td-muted">
                      {req.groupId
                        ? req.items.reduce((total, line) => total + (line.fulfilledQty ?? 0), 0) + ' of ' +
                          req.items.reduce((total, line) => total + (line.requestedQty ?? line.qty), 0) + ' units dispatched'
                        : req.totalUnits + ' units total'}
                    </small>
                  </td>
                  <td className="wm-td-muted">
                    {req.requestedDate}
                    {req.requiredOn && <small className="wm-d-block">{req.priority} · Due {req.requiredOn}</small>}
                  </td>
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

        <RequestTablePagination
          totalItems={filteredRequests.length}
          itemLabel="requests"
          rowsPerPage={incomingRowsPerPage}
          page={incomingPage}
          onRowsPerPageChange={setIncomingRowsPerPage}
          onPageChange={setIncomingPage}
        />
      </section>

      {/* Regular Purchasing Schedule (between Branch Requests & Replenishment Requests) */}
      <section id="wm-section-requests-regular" className="wm-card" style={{ scrollMarginTop: '16px' }}>
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Regular Purchasing Schedule</h3>
            <p>Recurring warehouse product orders sent to Purchasing Manager with delivery cycle (days) and previous arrival status.</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              onClick={() => {
                downloadWarehouseCsv(
                  `warehouse-regular-purchasing-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['Schedule ID', 'Item ID / SKU', 'Item Name', 'Quantity', 'Every (Days)', 'Previous Delivery Status', 'Last Delivery Date', 'Purchasing Status', 'Purchasing Officer'],
                  visibleRegularPurchases.map((r) => [
                    r.id,
                    r.itemSku,
                    r.itemName,
                    `${r.quantity} ${r.unit}`,
                    `Every ${r.frequencyDays} days`,
                    r.lastDeliveryStatus,
                    r.lastDeliveryDate || '—',
                    r.purchasingStatus,
                    r.purchasingOfficer || 'Purchasing Team',
                  ])
                )
                setConfirmationNotice({ title: 'Regular Purchasing CSV Exported', desc: 'Regular purchasing schedule exported to CSV.' })
              }}
            >
              <WarehouseIcon name="download" size={14} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              className="wm-btn wm-btn--primary wm-btn--sm"
              onClick={openNewRegularModal}
            >
              + Add Regular Item
            </button>
          </div>
        </div>

        <div className="wm-status-strip">
          <div className="wm-pill-tabs">
            {['All', 'New Product', 'Scheduled', 'Arrived', 'Pending Delivery', 'Not Arrived', 'Delayed'].map((st) => (
              <button
                key={st}
                type="button"
                className={`wm-pill-tab ${regStatus === st ? 'active' : ''}`}
                onClick={() => setRegStatus(st)}
              >
                {st}
              </button>
            ))}
          </div>
          <span className="wm-strip-note">Synced with Purchasing Manager · Editable by Warehouse Manager</span>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Item ID / SKU</th>
                <th>Item Name</th>
                <th>Quantity</th>
                <th>Cycle (Days)</th>
                <th>Previous Delivery</th>
                <th>Purchasing Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRegularPurchases.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={7}>
                    No regular purchasing schedules match this view. Click &ldquo;+ Add Regular Item&rdquo; to schedule recurring stock.
                  </td>
                </tr>
              )}
              {pagedRegularPurchases.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.itemSku}</strong>
                    <small className="wm-d-block wm-td-muted">{row.id}</small>
                  </td>
                  <td>
                    <strong>{row.itemName}</strong>
                    {row.notes && <small className="wm-d-block wm-td-muted">{row.notes}</small>}
                  </td>
                  <td>
                    <strong>{row.quantity} {row.unit}</strong>
                  </td>
                  <td>
                    <strong>Every {row.frequencyDays} {row.frequencyDays === 1 ? 'day' : 'days'}</strong>
                  </td>
                  <td>
                    <span className={`wm-status-pill ${getDeliveryStatusPillClass(row.lastDeliveryStatus)}`}>
                      <span className="wm-status-dot" />
                      {row.lastDeliveryStatus}
                    </span>
                    <small className="wm-d-block wm-td-muted">
                      {row.lastDeliveryDate
                        ? `Last: ${row.lastDeliveryDate}`
                        : row.lastDeliveryStatus === 'New Product'
                        ? 'New item · awaiting first delivery'
                        : 'No arrival date recorded'}
                    </small>
                  </td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        row.purchasingStatus === 'Approved'
                          ? 'wm-status-pill--approved'
                          : row.purchasingStatus === 'In Progress'
                          ? 'wm-status-pill--pending'
                          : 'wm-status-pill--blue'
                      }`}
                    >
                      <span className="wm-status-dot" />
                      {row.purchasingStatus}
                    </span>
                    <small className="wm-d-block wm-td-muted">{row.purchasingOfficer || 'Purchasing Team'}</small>
                  </td>
                  <td>
                    <div style={{ display: 'inline-flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="wm-btn wm-btn--outline wm-btn--xs"
                        onClick={() => openEditRegularModal(row)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="wm-btn wm-btn--danger wm-btn--xs"
                        onClick={() => setRemovingReg(row)}
                      >
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <RequestTablePagination
          totalItems={visibleRegularPurchases.length}
          itemLabel="schedules"
          rowsPerPage={regRowsPerPage}
          page={regPage}
          onRowsPerPageChange={setRegRowsPerPage}
          onPageChange={setRegPage}
        />
      </section>

      {/* Section 2: Replenishment Requests to Purchasing Manager */}
      <section id="wm-section-requests-replenishment" ref={replenishmentsSectionRef} className="wm-card" style={{ scrollMarginTop: '16px' }}>
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Replenishment Requests to Purchasing Manager</h3>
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
                  visibleReplenishments.map((r) => [r.id, r.items, r.qty, r.date, r.to, r.status])
                )
                setConfirmationNotice({ title: 'Replenishment CSV Exported', desc: 'Replenishment log exported to CSV.' })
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
              {isRealMode && visibleReplenishments.length === 0 && <tr><td className="wm-empty-cell" colSpan={5}>No replenishment requests match this view.</td></tr>}
              {pagedReplenishments.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.id}</strong></td>
                    <td>
                      <strong>{row.items}</strong>
                      <small className="wm-d-block wm-td-muted">{row.qty}</small>
                    </td>
                    <td className="wm-td-muted">{row.date}</td>
                    <td>{row.to || 'Unassigned'}</td>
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

        <RequestTablePagination
          totalItems={visibleReplenishments.length}
          itemLabel="requests"
          rowsPerPage={rplRowsPerPage}
          page={rplPage}
          onRowsPerPageChange={setRplRowsPerPage}
          onPageChange={setRplPage}
        />
      </section>

      {/* Section 3: Received Inventory & Inbound Purchasing */}
      <section id="wm-section-requests-inbound" ref={receivedSectionRef} className="wm-card" style={{ scrollMarginTop: '16px' }}>
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Received Inventory & Inbound Purchase Orders</h3>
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
                setReceiveRef(displayReplenishments.find(item => item.status !== 'Received')?.id || (isRealMode ? '' : 'GRN-DIRECT'))
                if (isRealMode) { setReceiveSupplier(''); setReceiveQty('') }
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
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--wm-muted)', marginBottom: '8px' }}>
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
                      <td><strong>{po.reference}</strong></td>
                      <td>{po.supplierName}</td>
                      <td>
                        {po.lines.map((l) => `${l.productName} (${l.receivedQty}/${l.orderedQty})`).join(', ')}
                      </td>
                      <td><span className="wm-status-pill wm-status-pill--blue">{po.status}</span></td>
                      <td>
                        <button
                          type="button"
                          className="wm-btn wm-btn--outline wm-btn--xs"
                          disabled={po.status === 'Draft' || po.status === 'Received' || !po.lines.some(line => line.orderedQty > line.receivedQty)}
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
              {isRealMode && visibleReceived.length === 0 && <tr><td className="wm-empty-cell" colSpan={5}>No goods receipts match this view.</td></tr>}
              {pagedReceived.map((row) => (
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

        <RequestTablePagination
          totalItems={visibleReceived.length}
          itemLabel="receipts"
          rowsPerPage={rcvRowsPerPage}
          page={rcvPage}
          onRowsPerPageChange={setRcvRowsPerPage}
          onPageChange={setRcvPage}
        />
      </section>

      {/* Section 4: Stock Sent to Branches */}
      <section id="wm-section-requests-dispatched" ref={stockSentSectionRef} className="wm-card wm-section-anchor" style={{ scrollMarginTop: '16px' }}>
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
              {isRealMode && visibleDispatches.length === 0 && <tr><td className="wm-empty-cell" colSpan={6}>No dispatches match this view.</td></tr>}
              {pagedDispatches.map((row) => (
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

        <RequestTablePagination
          totalItems={visibleDispatches.length}
          itemLabel="dispatches"
          rowsPerPage={dspRowsPerPage}
          page={dspPage}
          onRowsPerPageChange={setDspRowsPerPage}
          onPageChange={setDspPage}
        />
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
          <div className="wm-modal-card wm-branch-review" role="dialog" aria-label="Branch Request Details">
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
                  {[selectedRequest.branchCode, selectedRequest.destinationBay, selectedRequest.requestedDate].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>

            {selectedRequest.title && (
              <div className="wm-callout-box wm-branch-order">
                <strong>{selectedRequest.title}</strong>
                <div className="wm-callout-row">
                  <span>Requested by {selectedRequest.requestedBy}</span>
                  <strong>{selectedRequest.priority} · Due {selectedRequest.requiredOn}</strong>
                </div>
                <p>{selectedRequest.reason}</p>
                {selectedRequest.additionalNotes && <p>{selectedRequest.additionalNotes}</p>}
              </div>
            )}
            <div className="wm-callout-box wm-branch-order">
              {selectedRequest.items.map((item) => {
                const resolved = resolveRequestItemDisplay(item, products)
                return (
                  <div key={item.sku} className="wm-callout-row">
                    <div>
                      <strong>{resolved.name} ({resolved.sku})</strong>
                      {item.availableQty != null && <span className="wm-d-block">{item.availableQty} available · {item.fulfilledQty} dispatched</span>}
                    </div>
                    <div>
                      <strong>{item.requestedQty ?? item.qty} requested</strong>
                      {item.requestedQty != null && item.requestedQty !== item.qty &&
                        <span className="wm-d-block">{item.qty} for supply</span>}
                    </div>
                  </div>
                )
              })}
            </div>

            {selectedRequest.remarks && (!selectedRequest.title || !selectedRequest.remarks.startsWith(selectedRequest.title + ' · Required ')) && (
              <div className="wm-request-remark-note">
                <strong>Note:</strong> {selectedRequest.remarks}
              </div>
            )}

            {selectedRequest.status === 'Pending' && selectedRequest.items.some(
              item => item.availableQty != null && item.qty > item.availableQty
            ) && (
              <p className="wm-request-remark-note" role="alert">
                Available stock is below the supply quantity. Adjust quantities or review stock before approval.
              </p>
            )}
            {selectedRequest.status === 'Pending' && (
              <label className="wm-label">
                ASSIGN PICKING &amp; PACKING STAFF
                <select
                  className="wm-select"
                  value={effectiveApproveAssignee}
                  onChange={(e) => setApproveAssignee(e.target.value)}
                >
                  <option value="@pool">
                    Open to Warehouse Staff (First staff member to pick on Staff Page)
                  </option>
                  {staffAssigneeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="wm-modal-btn-row">
              {selectedRequest.status === 'Pending' && (
                <>
                  <button
                    type="button"
                    className="wm-btn wm-btn--danger"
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
                    className="wm-btn wm-btn--warning"
                    onClick={() => handleOpenAdjustQuantity(selectedRequest)}
                  >
                    Change Quantity
                  </button>
                  <button
                    type="button"
                    className="wm-btn wm-btn--success"
                    onClick={() => handleApprove(selectedRequest)}
                  >
                    Approve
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

      {/* Change Supply Quantity Modal */}
      {adjustingRequest && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setAdjustingRequest(null)}
        >
          <div className="wm-modal-card" role="dialog" aria-label="Change Supply Quantity">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setAdjustingRequest(null)}
            >
              ×
            </button>
            <div className="wm-modal-title-row">
              <div className="wm-modal-icon-badge">
                <WarehouseIcon name="adjustments" size={20} />
              </div>
              <div>
                <h2>Change Supply Quantity · {adjustingRequest.id}</h2>
                <p className="wm-modal-sub">
                  {adjustingRequest.branchName} ({adjustingRequest.branchCode}) · Enter the quantity warehouse can supply
                </p>
              </div>
            </div>

            <div className="wm-adjust-qty-list">
              {adjustingRequest.items.map((item) => {
                const resolved = resolveRequestItemDisplay(item, products)
                return (
                  <div key={item.sku} className="wm-adjust-qty-row">
                    <div className="wm-adjust-qty-info">
                      <strong>{resolved.name} ({resolved.sku})</strong>
                      <small>Branch requested: {item.requestedQty ?? item.qty} units{item.availableQty != null && ' · ' + item.availableQty + ' available'}</small>
                    </div>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      max={item.requestedQty ?? undefined}
                      className="wm-input"
                      aria-label={`Supply quantity for ${resolved.name}`}
                      value={adjustQtys[item.sku] ?? String(item.qty)}
                      onChange={(e) =>
                        setAdjustQtys((prev) => ({
                          ...prev,
                          [item.sku]: e.target.value,
                        }))
                      }
                    />
                  </div>
                )
              })}
            </div>

            <label className="wm-label">
              REASON FOR QUANTITY CHANGE
              <select
                className="wm-select"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
              >
                {QUANTITY_CHANGE_REASONS.map((reasonOption) => (
                  <option key={reasonOption} value={reasonOption}>
                    {reasonOption}
                  </option>
                ))}
              </select>
            </label>

            <label className="wm-label">
              {adjustReason === 'Other' ? 'SPECIFY REASON (REQUIRED)' : 'ADDITIONAL NOTE (OPTIONAL)'}
              <textarea
                rows={2}
                className="wm-textarea"
                placeholder="Add details for the branch manager..."
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
              />
            </label>

            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => {
                  const req = adjustingRequest
                  setAdjustingRequest(null)
                  setSelectedRequest(req)
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--warning"
                disabled={!validAdjustInput || submittingAdjust}
                onClick={() => void handleConfirmAdjustQuantity()}
              >
                {submittingAdjust ? 'Saving…' : 'Save'}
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
          <div className="wm-modal-card wm-modal-card--sm" style={{ textAlign: 'left', alignItems: 'stretch' }}>
            <h2>New Replenishment Request</h2>
            <div className="wm-label">
              <span>ITEMS TO REPLENISH</span>
              <div className="wm-autocomplete-wrap">
                <input
                  type="text"
                  className="wm-input"
                  role="combobox"
                  aria-expanded={rplSuggestOpen && rplSuggestions.length > 0}
                  aria-autocomplete="list"
                  aria-controls="wm-rpl-suggestions"
                  placeholder="Type product name or SKU, press Enter to auto-fill"
                  value={rplItemsInput}
                  onFocus={() => setRplSuggestOpen(true)}
                  onBlur={() => setRplSuggestOpen(false)}
                  onKeyDown={handleReplenishmentItemKeyDown}
                  onChange={(e) => {
                    setRplItemsInput(e.target.value)
                    setRplSuggestOpen(true)
                    setRplActiveIdx(0)
                  }}
                />
                {rplSuggestOpen && rplSuggestions.length > 0 && (
                  <div id="wm-rpl-suggestions" role="listbox" className="wm-autocomplete-menu">
                    {rplSuggestions.map((product, idx) => (
                      <button
                        key={product.sku}
                        type="button"
                        role="option"
                        aria-selected={idx === rplActiveIdx}
                        className={`wm-autocomplete-item ${idx === rplActiveIdx ? 'active' : ''}`}
                        onMouseDown={(e) => {
                          e.preventDefault()
                          applyReplenishmentSuggestion(product)
                        }}
                      >
                        <span className="wm-autocomplete-main">
                          <strong>{product.name}</strong>
                          <small>{product.sku} · {product.category} · {product.stock} in stock</small>
                        </span>
                        <span className="wm-autocomplete-meta">
                          {product.status !== 'In Stock' && (
                            <small className={product.status === 'Out of Stock' ? 'wm-text-red' : 'wm-text-amber'}>
                              {product.status}
                            </small>
                          )}
                          {idx === rplActiveIdx && <span className="wm-autocomplete-hint">Enter ↵</span>}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="wm-label">
              <span>QUANTITY &amp; UNIT</span>
              <div className="wm-qty-unit-row">
                <input
                  type="number"
                  min={1}
                  step="any"
                  className="wm-input"
                  aria-label="Replenishment quantity"
                  placeholder="e.g. 50"
                  value={rplQtyNumber}
                  onChange={(e) => setRplQtyNumber(e.target.value)}
                />
                <select
                  className="wm-select"
                  aria-label="Quantity unit"
                  value={rplQtyUnit}
                  onChange={(e) => setRplQtyUnit(e.target.value)}
                >
                  <option value="units">units</option>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="L">L</option>
                  <option value="mL">mL</option>
                  <option value="packs">packs</option>
                  <option value="boxes">boxes</option>
                  <option value="bottles">bottles</option>
                </select>
              </div>
            </div>
            <label className="wm-label">
              NOTES FOR PURCHASING
              <textarea
                rows={2}
                className="wm-textarea"
                placeholder="Optional urgency or delivery note for Purchasing Manager"
                value={rplNotesInput}
                onChange={(e) => setRplNotesInput(e.target.value)}
              />
            </label>
            <div className="wm-modal-btn-row">
              <button type="button" className="wm-btn wm-btn--outline" onClick={() => setNewRplOpen(false)}>Cancel</button>
              <button type="button" className="wm-btn wm-btn--primary" disabled={submittingInbound || !rplItemsInput.trim() || !validReplenishmentQty} onClick={() => void handleSubmitReplenishment()}>
                {submittingInbound ? 'Sending…' : 'Send to Purchasing'}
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
          <div className="wm-modal-card wm-modal-card--sm" style={{ textAlign: 'left', alignItems: 'stretch' }}>
            <h2>Record Inbound Goods Receipt (GRN)</h2>
            <label className="wm-label">
              LINKED PO / REPLENISHMENT REF
              <input type="text" className="wm-input" value={receiveRef} list="warehouse-references" onChange={e => {
                const order = inboundPurchaseOrders.find(po => po.reference === e.target.value)
                if (order) handleOpenReceiveOrder(order)
                else { setReceiveRef(e.target.value); if (selectedOrder) setReceiveSupplier('') }
              }} />
              <datalist id="warehouse-references">
                {displayReplenishments.filter(item => item.status !== 'Received').map(item => <option key={item.id} value={item.id} />)}
              </datalist>
            </label>
            <label className="wm-label">
              SUPPLIER NAME
              <input type="text" className="wm-input" value={receiveSupplier} readOnly={Boolean(selectedOrder)} onChange={(e) => setReceiveSupplier(e.target.value)} />
            </label>
            <label className="wm-label">
              PRODUCT SKU
              <select className="wm-select" value={receiveSku} onChange={e => {
                setReceiveSku(e.target.value)
                const line = outstanding?.find(item => item.productCode === e.target.value)
                if (line) setReceiveQty(String(line.orderedQty - line.receivedQty))
              }}>
                {outstanding ? outstanding.map(line => (
                  <option key={line.productCode} value={line.productCode}>{line.productName} · {line.orderedQty - line.receivedQty} outstanding</option>
                )) : products.map((p) => (
                  <option key={p.sku} value={p.sku}>{p.name} ({p.sku})</option>
                ))}
              </select>
            </label>
            <label className="wm-label">
              RECEIVED QUANTITY
              <input type="number" min={1} className="wm-input" value={receiveQty} max={quantityLimit} onChange={(e) => setReceiveQty(e.target.value)} />
            </label>
            <div className="wm-modal-btn-row">
              <button type="button" className="wm-btn wm-btn--outline" onClick={() => setReceiveModalOpen(false)}>Cancel</button>
              <button type="button" className="wm-btn wm-btn--primary" disabled={submittingInbound || (isRealMode && !validReceipt)} onClick={() => void handleSubmitReceiveGoods()}>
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

      {regModalOpen && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setRegModalOpen(false)}
        >
          <div className="wm-modal-card" role="dialog" aria-label={editingReg ? 'Edit Regular Purchasing Item' : 'Add Regular Purchasing Item'}>
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setRegModalOpen(false)}
            >
              ×
            </button>
            <div className="wm-modal-title-row">
              <div className="wm-modal-icon-badge">
                <WarehouseIcon name="request" size={20} />
              </div>
              <div>
                <h2>{editingReg ? `Edit Regular Schedule · ${editingReg.id}` : 'Add Regular Purchasing Item'}</h2>
                <p className="wm-modal-sub">
                  Schedule recurring deliveries and sync directly with Purchasing Manager
                </p>
              </div>
            </div>

            <div className="wm-label">
              <span>PRODUCT NAME (SEARCH &amp; PRESS ENTER TO AUTO-FILL SKU)</span>
              <div className="wm-autocomplete-wrap">
                <input
                  type="text"
                  className="wm-input"
                  role="combobox"
                  aria-expanded={regSuggestOpen && regSuggestions.length > 0}
                  aria-autocomplete="list"
                  aria-controls="wm-reg-suggestions"
                  placeholder="Type product name or SKU, press Enter to auto-fill"
                  value={regItemName}
                  onFocus={() => setRegSuggestOpen(true)}
                  onBlur={() => setRegSuggestOpen(false)}
                  onKeyDown={handleRegularItemKeyDown}
                  onChange={(e) => {
                    setRegItemName(e.target.value)
                    setRegSuggestOpen(true)
                    setRegActiveIdx(0)
                  }}
                />
                {regSuggestOpen && regSuggestions.length > 0 && (
                  <div id="wm-reg-suggestions" role="listbox" className="wm-autocomplete-menu">
                    {regSuggestions.map((product, idx) => (
                      <button
                        key={product.sku}
                        type="button"
                        role="option"
                        aria-selected={idx === regActiveIdx}
                        className={`wm-autocomplete-item ${idx === regActiveIdx ? 'active' : ''}`}
                        onMouseDown={(e) => {
                          e.preventDefault()
                          applyRegularSuggestion(product)
                        }}
                      >
                        <span className="wm-autocomplete-main">
                          <strong>{product.name}</strong>
                          <small>{product.sku} · {product.category} · {product.stock} in stock</small>
                        </span>
                        <span className="wm-autocomplete-meta">
                          {idx === regActiveIdx && <span className="wm-autocomplete-hint">Enter ↵</span>}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <label className="wm-label">
              ITEM ID / SKU
              <input
                type="text"
                className="wm-input"
                placeholder="e.g. SKU-R25"
                value={regItemSku}
                onChange={(e) => setRegItemSku(e.target.value)}
              />
            </label>

            <div className="wm-label">
              <span>QUANTITY &amp; UNIT</span>
              <div className="wm-qty-unit-row">
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  className="wm-input"
                  aria-label="Regular purchase quantity"
                  placeholder="e.g. 150"
                  value={regQty}
                  onChange={(e) => setRegQty(e.target.value)}
                />
                <select
                  className="wm-select"
                  aria-label="Regular purchase unit"
                  value={regUnit}
                  onChange={(e) => setRegUnit(e.target.value)}
                >
                  <option value="units">units</option>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="L">L</option>
                  <option value="mL">mL</option>
                  <option value="packs">packs</option>
                  <option value="boxes">boxes</option>
                  <option value="bottles">bottles</option>
                </select>
              </div>
            </div>

            <div className="wm-label">
              <span>DELIVERY FREQUENCY (EVERY HOW MANY DAYS)</span>
              <div className="wm-qty-unit-row">
                <input
                  type="number"
                  min={1}
                  max={3650}
                  step={1}
                  className="wm-input"
                  aria-label="Frequency in days"
                  value={regFrequencyDays}
                  onChange={(e) => setRegFrequencyDays(e.target.value)}
                />
                <select
                  className="wm-select"
                  aria-label="Preset days"
                  value={['3', '7', '14', '30'].includes(regFrequencyDays) ? regFrequencyDays : ''}
                  onChange={(e) => { if (e.target.value) setRegFrequencyDays(e.target.value) }}
                >
                  <option value="">Custom days</option>
                  <option value="3">Every 3 days</option>
                  <option value="7">Every 7 days</option>
                  <option value="14">Every 14 days</option>
                  <option value="30">Every 30 days</option>
                </select>
              </div>
            </div>

            <div className="wm-qty-unit-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <label className="wm-label">
                {editingReg ? 'PREVIOUS DELIVERY ARRIVAL STATUS' : 'PRODUCT & DELIVERY STATUS'}
                <select
                  className="wm-select"
                  value={regLastStatus}
                  onChange={(e) => setRegLastStatus(e.target.value)}
                >
                  <option value="New Product">New Product</option>
                  <option value="Scheduled">Scheduled</option>
                  <option value="Arrived">Arrived</option>
                  <option value="Pending Delivery">Pending Delivery</option>
                  <option value="Not Arrived">Not Arrived</option>
                  <option value="Delayed">Delayed</option>
                </select>
              </label>
              <label className="wm-label">
                LAST DELIVERY DATE
                <input
                  type="date"
                  className="wm-input"
                  value={regLastDate}
                  onChange={(e) => setRegLastDate(e.target.value)}
                />
              </label>
            </div>

            <label className="wm-label">
              NOTES FOR PURCHASING
              <textarea
                rows={2}
                className="wm-textarea"
                placeholder="Supplier preference, delivery window, or arrival remarks..."
                value={regNotes}
                onChange={(e) => setRegNotes(e.target.value)}
              />
            </label>

            <div className="wm-modal-btn-row">
              <button type="button" className="wm-btn wm-btn--outline" onClick={() => setRegModalOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                disabled={!validRegularForm || submittingReg}
                onClick={() => void handleSaveRegularPurchase()}
              >
                {submittingReg ? 'Saving…' : editingReg ? 'Save Changes' : 'Send to Purchasing'}
              </button>
            </div>
          </div>
        </div>
      )}

      {removingReg && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setRemovingReg(null)}
        >
          <div className="wm-modal-card wm-modal-card--sm" style={{ textAlign: 'left', alignItems: 'stretch' }}>
            <h2>Remove Regular Schedule?</h2>
            <p className="wm-modal-sub">
              Remove <strong>{removingReg.itemSku} / {removingReg.itemName}</strong> ({removingReg.quantity} {removingReg.unit} every {removingReg.frequencyDays} days) from the regular purchasing list?
            </p>
            <div className="wm-modal-btn-row">
              <button type="button" className="wm-btn wm-btn--outline" onClick={() => setRemovingReg(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--danger"
                disabled={submittingReg}
                onClick={() => void handleConfirmDeleteRegular()}
              >
                {submittingReg ? 'Removing…' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
