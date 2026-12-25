import { useStoredState } from '../../../utils/useStoredState'
import { currentClockTime } from '../../../utils/dateTime'
import {
  addNote,
  buildPickingTasks,
  recordPickedQty,
  takeRequestedStock,
  withStock,
} from './demoRules'
import { initialGoodsReceipts, initialReplenishments } from './demo/purchasing'
import { type ReactNode, useState, useMemo } from 'react'
import type {
  WarehouseProduct,
  BranchRequest,
  StockAdjustment,
  WarehouseShelfRow,
  WarehouseNotification,
  WarehouseConversation,
  PickingTask,
  WarehouseStore,
} from '../types/warehouseTypes'
import {
  initialProfile,
  initialStaff,
  initialNotifications,
  initialConversations,
} from './demo/people'
import { initialProducts } from './demo/products'
import { initialRequests, initialPickingTasks } from './demo/requests'
import { initialAdjustments, initialExceptions, initialLogs } from './demo/stockChecks'
import { initialZones } from './demo/zones'
import { initialShelfRows } from './demo/shelves'
import { initialSopScorecards, initialSopDeductions } from './demo/sop'
import type {
  KpiRevisionRequestApi,
  SupplyAdjustmentRequestApi,
} from '../../../services/api/warehouseApiTypes'
import { WarehouseContext } from './warehouseStore'

// The notification examples need something to show, so a few always start unread.
const MINIMUM_UNREAD = 3
function keepUnreadExamples(saved: WarehouseNotification[]) {
  if (saved.filter((n) => !n.read).length >= MINIMUM_UNREAD) return saved
  return initialNotifications.map((n, i) => (i < MINIMUM_UNREAD ? { ...n, read: false } : n))
}

const today = () =>
  new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

/** Picks the first staff member of the product's zone ("Zone A", "Zone B", ...). */
function staffForZone(product: WarehouseProduct | undefined) {
  const zone = (product?.zone ?? 'Zone C').toLowerCase().slice(0, 6)
  return initialStaff.find((s) => s.zone.toLowerCase().includes(zone))?.name || 'Roshan Silva'
}

export function WarehouseProvider({
  username = 'demo.pasindu',
  children,
}: {
  username?: string
  children: ReactNode
}) {
  const prefix = `aurevix-wm-v3-${username}-`

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true)
  const [profile, setProfile] = useStoredState(prefix + 'profile', initialProfile)
  const [products, setProducts] = useStoredState(prefix + 'products', initialProducts)
  const [requests, setRequests] = useStoredState(prefix + 'requests', initialRequests)
  const [adjustments, setAdjustments] = useStoredState(prefix + 'adjustments', initialAdjustments)
  const [shelfLocations, setShelfLocations] = useStoredState(prefix + 'shelves', initialShelfRows)
  const [exceptions, setExceptions] = useStoredState(prefix + 'exceptions', initialExceptions)
  const [sopDeductions, setSopDeductions] = useStoredState(
    prefix + 'sop-deductions',
    initialSopDeductions,
  )
  const [logs, setLogs] = useStoredState(prefix + 'logs', initialLogs)
  const [notifications, setNotifications] = useStoredState(
    prefix + 'notifications',
    initialNotifications,
    keepUnreadExamples,
  )
  const [conversations, setConversations] = useStoredState(
    prefix + 'conversations',
    initialConversations,
  )
  const [pickingTasks, setPickingTasks] = useStoredState(
    prefix + 'picking-tasks',
    initialPickingTasks,
  )
  const [replenishments, setReplenishments] = useState(initialReplenishments)
  const [goodsReceipts, setGoodsReceipts] = useState(initialGoodsReceipts)
  const [kpiRevisionRequests, setKpiRevisionRequests] = useState<KpiRevisionRequestApi[]>([])
  const [supplyAdjustments, setSupplyAdjustments] = useState<SupplyAdjustmentRequestApi[]>([])

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  )

  const computedZones = useMemo(
    () =>
      initialZones.map((zone) => {
        const zoneShelves = shelfLocations.filter(
          (s) => s.zoneCode === zone.code || s.zoneName === zone.name,
        )
        const totalShelves = zoneShelves.length
        const occupiedShelves = zoneShelves.filter((s) => s.status === 'Occupied').length
        const availableShelves = zoneShelves.filter((s) => s.status === 'Available').length
        return {
          ...zone,
          totalShelves,
          occupiedShelves,
          availableShelves,
        }
      }),
    [shelfLocations],
  )

  const updateTask = (taskId: string, changes: Partial<PickingTask>) =>
    setPickingTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...changes } : t)))
  // A request gets its picking tasks once, even if both buttons are used.
  const addPickingTasks = (
    request: BranchRequest,
    chooseStaff: Parameters<typeof buildPickingTasks>[2],
  ) =>
    setPickingTasks((prev) =>
      prev.some((t) => t.requestId === request.id)
        ? prev
        : [...buildPickingTasks(request, products, chooseStaff), ...prev],
    )
  const value: WarehouseStore = {
    profile,
    products,
    requests,
    adjustments,
    zones: computedZones,
    exceptions,
    sopScorecards: initialSopScorecards,
    sopDeductions,
    staff: initialStaff,
    logs,
    notifications,
    conversations,
    unreadNotificationsCount,
    pickingTasks,
    replenishments,
    goodsReceipts,
    inboundPurchaseOrders: [],
    kpiRevisionRequests,
    supplyAdjustments,
    isRealMode: false,
    realSummary: null,
    shelfLocations,
    syncLoading: false,
    syncError: '',
    username,
    notificationsEnabled,

    refreshWarehouse: async () => {},
    initializeZones: async () => {},
    initializeLocationCatalog: async () => {},

    async addShelfLocation(input) {
      const matchedZone = initialZones.find(
        (z) => z.code === input.zoneCode || z.name.startsWith(input.zoneCode),
      )
      const newRow: WarehouseShelfRow = {
        id: input.locationCode.trim() || 'C-R05-S02',
        locationCode: input.locationCode.trim() || 'C-R05-S02',
        zoneCode: input.zoneCode,
        zoneName: matchedZone?.name || input.zoneCode,
        zoneCategory: matchedZone?.category || 'General Storage',
        rack: input.rack,
        shelf: input.shelf,
        bin: input.bin,
        product: 'No stock assigned',
        sku: '0 stock · usable shelf',
        status: 'Available',
        staff: input.assignedStaff,
      }
      setShelfLocations((prev) => [newRow, ...prev])
    },

    async updateShelfLocation(id, input) {
      setShelfLocations((prev) =>
        prev.map((row) =>
          row.id === id || row.apiId === id
            ? {
                ...row,
                status: input.status,
                staff: input.assignedStaff,
                version: (row.version ?? 1) + 1,
              }
            : row,
        ),
      )
    },

    async createStaffTask() {},
    async createRelocationTask() {},
    async createManagerInstruction() {},

    async updateProfile(draft) {
      setProfile(draft)
    },

    async updatePreferences(prefs) {
      if (typeof prefs.notificationsEnabled === 'boolean') {
        setNotificationsEnabled(prefs.notificationsEnabled)
      }
    },

    async changePassword() {
      throw new Error('Password changes are unavailable in Demo mode.')
    },

    approveBranchRequest(requestId) {
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: 'Approved' } : r)),
      )
      const target = requests.find((r) => r.id === requestId)
      if (!target) return
      setProducts((prev) => takeRequestedStock(prev, target))
      setLogs((prev) => [
        {
          id: `LOG-${Date.now()}`,
          timestamp: 'Just now',
          type: 'Dispatch',
          reference: target.id,
          detail: `Approved dispatch of ${target.totalUnits} units to ${target.branchName}.`,
          actor: 'Sahiru Sheyan',
          location: target.destinationBay,
        },
        ...prev,
      ])
      addPickingTasks(target, staffForZone)
    },

    createPickingList(requestId, assignedStaffName) {
      const targetReq = requests.find((r) => r.id === requestId)
      if (!targetReq) return
      addPickingTasks(
        targetReq,
        (_, index) => assignedStaffName || initialStaff[index % initialStaff.length].name,
      )
    },

    assignPickingStaff(taskId, staffName) {
      updateTask(taskId, { assignedStaff: staffName })
    },

    startPickingTask(taskId) {
      updateTask(taskId, { status: 'In Progress' })
    },

    confirmPickedQty(taskId, qty) {
      setPickingTasks((prev) => prev.map((t) => (t.id === taskId ? recordPickedQty(t, qty) : t)))
    },

    reportPickingDiscrepancy(taskId, note) {
      updateTask(taskId, { status: 'Discrepancy', discrepancyNote: note })
    },

    verifyPickingTask(taskId) {
      updateTask(taskId, { status: 'Picked' })
    },

    startPackingTask(taskId) {
      updateTask(taskId, { status: 'Packing' })
    },

    completePackingTask(taskId) {
      const slipId = `PSL-${Date.now().toString().slice(-4)}`
      setPickingTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, status: 'Packed', packingSlipId: t.packingSlipId || slipId }
            : t,
        ),
      )
    },

    markReadyForDispatch(taskId) {
      updateTask(taskId, { status: 'Ready for Dispatch' })
    },

    completeFulfillmentTask(taskId) {
      updateTask(taskId, { status: 'Completed' })
    },

    rejectBranchRequest(requestId, reason) {
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: 'Rejected', remarks: reason } : r)),
      )
    },

    createStockAdjustment(adj) {
      const id = `ADJ-WH-${Date.now().toString().slice(-3)}`
      const date = 'Today · ' + currentClockTime()
      const record: StockAdjustment = { ...adj, id, date, status: 'Pending Review' }
      setAdjustments((prev) => [record, ...prev])
      setLogs((prev) => [
        {
          id: `LOG-${Date.now()}`,
          timestamp: 'Just now',
          type: 'Adjustment',
          reference: id,
          detail: `Count adjustment logged for ${adj.product} (${adj.variance > 0 ? '+' : ''}${adj.variance} units).`,
          actor: adj.reportedBy,
          location: adj.location,
        },
        ...prev,
      ])
    },

    approveStockAdjustment(adjId) {
      setAdjustments((prev) => prev.map((a) => (a.id === adjId ? { ...a, status: 'Approved' } : a)))
      const target = adjustments.find((a) => a.id === adjId)
      if (target) {
        setProducts((prev) =>
          prev.map((p) => (p.sku === target.sku ? withStock(p, target.countedQty) : p)),
        )
      }
    },

    rejectStockAdjustment(adjId) {
      setAdjustments((prev) => prev.map((a) => (a.id === adjId ? { ...a, status: 'Rejected' } : a)))
    },

    resolveException(excId, resolutionNotes) {
      setExceptions((prev) =>
        prev.map((e) =>
          e.id === excId
            ? { ...e, status: 'Resolved', notes: e.notes + ' · Resolved: ' + resolutionNotes }
            : e,
        ),
      )
    },

    addExceptionNote(excId, note, status, actionRequired) {
      setExceptions((prev) =>
        prev.map((e) =>
          e.id === excId
            ? {
                ...e,
                notes: addNote(e.notes, note),
                ...(status === 'Open' || status === 'Investigating' ? { status } : {}),
                ...(actionRequired ? { actionRequired } : {}),
              }
            : e,
        ),
      )
    },

    submitSopRestorationSignoff(deductionId) {
      setSopDeductions((prev) =>
        prev.map((d) => (d.id === deductionId ? { ...d, status: 'Verified & Restored' } : d)),
      )
    },

    sendChatMessage(conversationId, text) {
      const time = currentClockTime()
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === conversationId) {
            return {
              ...c,
              snippet: text,
              messages: [...c.messages, { id: Date.now(), from: 'me', text, time }],
            }
          }
          return c
        }),
      )
    },

    startNewChat(name, username, role) {
      const id = username.replace('@', '').toLowerCase()
      const existing = conversations.find((c) => c.id === id)
      if (existing) return existing.id
      const initials = name
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
      const newConvo: WarehouseConversation = {
        id,
        name,
        username,
        role,
        initials,
        snippet: 'Chat started.',
        online: true,
        messages: [
          {
            id: 1,
            from: 'me',
            text: `Hello ${name}, starting private warehouse coordination.`,
            time: currentClockTime(),
          },
        ],
      }
      setConversations((prev) => [newConvo, ...prev])
      return id
    },

    markAllNotificationsRead() {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    },

    dismissNotification(id) {
      setNotifications((prev) => prev.filter((n) => n.id !== id))
    },

    async fetchReports() {
      return null
    },

    async createReplenishmentRequest(payload) {
      setReplenishments((prev) => [
        {
          id: `RPL-${2040 + prev.length}`,
          items: payload.items,
          qty: payload.quantities,
          date: today(),
          to: payload.purchasingOfficer || 'Sakith Wijesinghe',
          status: 'Pending',
          notes: payload.notes || '',
        },
        ...prev,
      ])
    },

    async receiveInboundGoods(payload) {
      const total = payload.lines.reduce((s, l) => s + l.receivedQty, 0)
      setGoodsReceipts((prev) => [
        {
          ref: `RCV-${2040 + prev.length}`,
          linked: payload.linkedReference,
          supplier: payload.supplierName,
          items: payload.lines.map((l) => l.productName).join(', '),
          qty: `${total} units`,
          date: today(),
          receivedBy: profile.displayName,
          status: payload.lines.some((l) => l.orderedQty > 0 && l.receivedQty < l.orderedQty)
            ? 'Partially Received'
            : 'Received',
        },
        ...prev,
      ])
    },

    async createKpiRevisionRequest(payload) {
      setKpiRevisionRequests((prev) => [
        {
          id: `KPI-REQ-${Date.now()}`,
          kpiCode: payload.kpiCode,
          kpiName: payload.kpiName,
          currentTarget: payload.currentTarget,
          requestedTarget: payload.requestedTarget,
          reason: payload.reason,
          requestedBy: profile.displayName,
          status: 'Pending Audit',
          createdAt: currentClockTime(),
        },
        ...prev,
      ])
    },

    async createSupplyAdjustment(payload) {
      setSupplyAdjustments((prev) => [
        {
          id: `SUP-2026-${String(15 + prev.length).padStart(3, '0')}`,
          product: payload.product,
          current: payload.currentQty || '200 units',
          requested: payload.requestedQty,
          frequency: payload.deliveryFrequency || 'Weekly',
          effectiveDate: payload.effectiveDate || 'Next cycle',
          reason: payload.reason,
          requestedBy: profile.displayName,
          status: 'Pending Review',
        },
        ...prev,
      ])
    },

    async initializeSopAudit() {},
    async requestSopFollowUp() {},
  }

  return <WarehouseContext.Provider value={value}>{children}</WarehouseContext.Provider>
}
