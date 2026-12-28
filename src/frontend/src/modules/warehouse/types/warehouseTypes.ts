import type {
  ReplenishmentRequestApi,
  GoodsReceiptApi,
  InboundPurchaseOrderApi,
  KpiRevisionRequestApi,
  SupplyAdjustmentRequestApi,
  WarehouseSummaryApi,
  CreateShelfLocationInput,
  WarehouseReportsApi,
} from '../../../services/api/warehouseApiTypes'

export type WarehousePage =
  | 'home'
  | 'inventory'
  | 'requests'
  | 'adjustments'
  | 'locations'
  | 'exceptions'
  | 'sop'
  | 'kpi'
  | 'staff'
  | 'history'
  | 'reports'
  | 'profile'
  | 'settings'
  | 'chat'

export type WarehouseProduct = {
  sku: string
  name: string
  category: string
  zone: string
  rack: string
  bin: string
  stock: number
  reorder: number
  batch: string
  expiry: string
  unitPrice: string
  status: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Quarantined'
}

export type BranchRequest = {
  id: string
  branchName: string
  branchCode: string
  requestedDate: string
  approvedAt?: string
  approvedAtUtc?: string
  groupId?: string | null
  title?: string | null
  requestedBy?: string | null
  requiredOn?: string | null
  reason?: string | null
  additionalNotes?: string | null
  items: {
    sku: string
    name: string
    qty: number
    requestedQty?: number | null
    availableQty?: number
    fulfilledQty?: number
  }[]
  totalUnits: number
  priority: 'Urgent' | 'Standard' | 'High' | 'Medium' | 'Low'
  status: 'Pending' | 'Approved' | 'Dispatched' | 'Rejected'
  destinationBay: string
  remarks?: string
}

export type PickingTask = {
  id: string
  requestId: string
  branchName: string
  branchCode: string
  department: string
  assignedStaff: string
  productName: string
  sku: string
  barcode: string
  batchNumber: string
  expiryDate: string
  storageLocation: string
  rackShelf: string
  approvedQty: number
  pickedQty: number
  remainingQty: number
  status:
    | 'Pending'
    | 'In Progress'
    | 'Picked'
    | 'Packing'
    | 'Packed'
    | 'Discrepancy'
    | 'Ready for Dispatch'
    | 'Completed'
  progress: number
  fefoCompliant: boolean
  packingSlipId?: string
  discrepancyNote?: string
  startedAt?: string
  startedAtUtc?: string
  completedAt?: string
  completedAtUtc?: string
  dispatchedAt?: string
  dispatchedAtUtc?: string
}

export type StockAdjustment = {
  id: string
  sku: string
  product: string
  location: string
  recordedQty: number
  countedQty: number
  variance: number
  reason:
    'Cycle count discrepancy' | 'Damaged goods' | 'Packaging tear' | 'Spillage' | 'Missing items'
  date: string
  reportedBy: string
  status: 'Pending Review' | 'Approved' | 'Recount Requested' | 'Rejected'
}

export type StorageZone = {
  id: string
  name: string
  code: string
  category: string
  totalCapacity: number
  occupiedPallets: number
  capacityPercent: number
  temperature: string
  aisles: string
  assignedStaff: string
  status: 'Normal' | 'Near Capacity' | 'Critical'
  description: string
  emoji?: string
  totalShelves?: number
  occupiedShelves?: number
  availableShelves?: number
}

export type WarehouseShelfRow = {
  id: string
  apiId?: string
  locationCode: string
  zoneId?: string
  zoneCode: string
  zoneName: string
  zoneCategory: string
  rack: string
  shelf: string
  bin?: string
  product: string
  sku: string
  status: 'Occupied' | 'Available' | 'Unavailable / Maintenance'
  staff: string
  version?: number
}

export type WarehouseException = {
  id: string
  sku: string
  product: string
  zone: string
  type:
    | 'Damaged in transit'
    | 'Expiry within 48h'
    | 'Temperature break'
    | 'Packaging tear'
    | 'Barcode unreadable'
  severity: 'High' | 'Medium' | 'Low'
  qty: number
  reportedDate: string
  reportedBy: string
  status: 'Open' | 'Investigating' | 'Resolved'
  notes: string
  actionRequired: string
}

export type ManagerSopScorecard = {
  department: string
  symbol: string
  score: string
  maxScore: string
  status: 'Needs attention' | 'Improving' | 'Critical findings' | 'Compliant' | 'Needs action'
  deductions: number
  restored: number
  zones: string
  keyFocus: string
}

export type ManagerSopDeduction = {
  id: string
  criterion: string
  department: string
  zone: string
  marksDeducted: number
  status: 'Pending Action' | 'Restoration Requested' | 'Verified & Restored' | 'Warning'
  assignedStaff: string
  evidenceNote?: string
}

export type WarehouseStaffMember = {
  username?: string
  id: string
  name: string
  role:
    | 'Forklift Operator'
    | 'Inbound Receiver'
    | 'Inventory Auditor'
    | 'Dispatch Coordinator'
    | 'Quality Checker'
    | 'Warehouse Staff'
  zone: string
  shift: 'Day Shift' | 'Night Shift'
  status: 'On Duty' | 'Break' | 'Off Duty'
  phone: string
  email: string
  completedTasks: number
}

export type WarehouseAuditLog = {
  createdAt?: string
  id: string
  timestamp: string
  type:
    | 'Receipt'
    | 'Dispatch'
    | 'Adjustment'
    | 'Relocation'
    | 'Exception'
    | 'Profile'
    | 'Task'
    | 'KPI'
    | 'SOP'
    | 'Request'
  reference: string
  detail: string
  actor: string
  location: string
}

export type WarehouseNotification = {
  id: string
  title: string
  detail: string
  time: string
  tone: 'blue' | 'amber' | 'red' | 'green'
  read: boolean
  page?: WarehousePage
}

export type WarehouseChatMessage = {
  id: number
  from: 'me' | 'them'
  text: string
  time: string
}

export type WarehouseConversation = {
  id: string
  name: string
  username: string
  role: string
  initials: string
  snippet: string
  online: boolean
  messages: WarehouseChatMessage[]
}

export type WarehouseManagerProfile = {
  isActive?: boolean
  name: string
  displayName: string
  role: string
  employeeId: string
  facility: string
  facilityCode: string
  email: string
  phone: string
  address: string
  joinedDate: string
  shiftHours: string
  photo: string
}

/* ========================================================
   STORE INTERFACE
   ======================================================== */

// Demo commands complete synchronously. Real commands return false on rejection
// so a dialog can retain its draft and suppress success feedback.
export type CommandResult = void | Promise<boolean>

export type WarehouseStore = {
  profile: WarehouseManagerProfile
  products: WarehouseProduct[]
  requests: BranchRequest[]
  adjustments: StockAdjustment[]
  zones: StorageZone[]
  exceptions: WarehouseException[]
  sopScorecards: ManagerSopScorecard[]
  sopDeductions: ManagerSopDeduction[]
  assignableStaff?: { username: string; displayName: string }[]
  staff: WarehouseStaffMember[]
  logs: WarehouseAuditLog[]
  notifications: WarehouseNotification[]
  conversations: WarehouseConversation[]
  unreadNotificationsCount: number
  pickingTasks: PickingTask[]
  replenishments: ReplenishmentRequestApi[]
  goodsReceipts: GoodsReceiptApi[]
  inboundPurchaseOrders: InboundPurchaseOrderApi[]
  kpiRevisionRequests: KpiRevisionRequestApi[]
  supplyAdjustments: SupplyAdjustmentRequestApi[]
  isRealMode: boolean
  realSummary: WarehouseSummaryApi | null
  shelfLocations: WarehouseShelfRow[]
  syncLoading: boolean
  syncError: string
  username: string
  notificationsEnabled: boolean

  // Actions
  refreshWarehouse: () => Promise<void>
  initializeZones: () => Promise<void>
  initializeLocationCatalog: () => Promise<void>
  addShelfLocation: (input: CreateShelfLocationInput) => Promise<void>
  updateShelfLocation: (
    id: string,
    input: {
      status: 'Occupied' | 'Available' | 'Unavailable / Maintenance'
      assignedStaff: string
      version: number
    },
  ) => Promise<void>
  createStaffTask: (input: {
    title: string
    detail: string
    tone?: 'blue' | 'amber' | 'green' | 'red'
    referenceCode?: string
  }) => Promise<void>
  createRelocationTask: (input: {
    sku: string
    destLocationCode: string
    qty: number
    assignedStaff: string
    title?: string
    priorityTone?: 'blue' | 'amber'
  }) => Promise<void>
  createManagerInstruction: (input: {
    title: string
    product: string
    detail: string
    tag?: string
    actionLabel?: string
    tone?: 'blue' | 'amber' | 'red'
    note?: string
  }) => Promise<void>
  updateProfile: (draft: WarehouseManagerProfile) => Promise<void> | void
  updatePreferences: (prefs: {
    themePreference?: 'light' | 'dark'
    notificationsEnabled?: boolean
  }) => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  approveBranchRequest: (requestId: string) => CommandResult
  rejectBranchRequest: (requestId: string, reason: string) => CommandResult
  createStockAdjustment: (adj: Omit<StockAdjustment, 'id' | 'date' | 'status'>) => CommandResult
  approveStockAdjustment: (adjId: string) => CommandResult
  rejectStockAdjustment: (adjId: string) => CommandResult
  resolveException: (excId: string, resolutionNotes: string) => CommandResult
  addExceptionNote: (
    excId: string,
    note: string,
    status?: string,
    actionRequired?: string,
  ) => CommandResult
  submitSopRestorationSignoff: (deductionId: string) => CommandResult
  sendChatMessage: (conversationId: string, text: string) => CommandResult
  startNewChat: (name: string, username: string, role: string) => string
  markAllNotificationsRead: () => CommandResult
  dismissNotification: (id: string) => CommandResult
  createPickingList: (requestId: string, assignedStaff?: string) => CommandResult
  assignPickingStaff: (taskId: string, staffName: string) => CommandResult
  startPickingTask: (taskId: string) => CommandResult
  confirmPickedQty: (taskId: string, qty: number) => CommandResult
  reportPickingDiscrepancy: (taskId: string, note: string) => CommandResult
  verifyPickingTask: (taskId: string) => CommandResult
  startPackingTask: (taskId: string) => CommandResult
  completePackingTask: (taskId: string) => CommandResult
  markReadyForDispatch: (taskId: string) => CommandResult
  completeFulfillmentTask: (taskId: string) => CommandResult
  fetchReports: (params: {
    period?: string
    reportType?: string
    category?: string
  }) => Promise<WarehouseReportsApi | null>
  createReplenishmentRequest: (payload: {
    items: string
    quantities: string
    purchasingOfficer?: string
    notes?: string
  }) => Promise<void>
  receiveInboundGoods: (payload: {
    linkedReference: string
    supplierName: string
    notes?: string
    lines: {
      sku: string
      productName: string
      orderedQty: number
      receivedQty: number
      batchNumber?: string
    }[]
  }) => Promise<void>
  createKpiRevisionRequest: (payload: {
    kpiCode: string
    kpiName: string
    currentTarget: number
    requestedTarget: number
    reason: string
  }) => Promise<void>
  createSupplyAdjustment: (payload: {
    product: string
    currentQty?: string
    requestedQty: string
    deliveryFrequency?: string
    effectiveDate?: string
    reason: string
  }) => Promise<void>
  initializeSopAudit: () => Promise<void>
  requestSopFollowUp: () => Promise<void>
}

/** Text of the confirmation window shown after an action. */
export type PageNotice = { title: string; desc: string }
