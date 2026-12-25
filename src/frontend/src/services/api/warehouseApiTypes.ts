export type WarehouseZoneApi = {
  id: string
  code: string
  name: string
  category: string
  emoji: string
  totalCapacity: number
  occupiedPallets: number
  capacityPercent: number
  temperature: string
  aisles: string
  assignedStaff: string
  status: 'Normal' | 'Near Capacity' | 'Critical'
  description: string
  totalShelves: number
  occupiedShelves: number
  availableShelves: number
  version: number
}

export type WarehouseShelfLocationApi = {
  id: string
  locationCode: string
  zoneId: string
  zoneCode: string
  zoneName: string
  zoneCategory: string
  rack: string
  shelf: string
  bin: string
  status: 'Occupied' | 'Available' | 'Unavailable / Maintenance'
  assignedStaff: string
  assignedProductSummary: string
  assignedSkuSummary: string
  version: number
}

export type WarehouseStockItemApi = {
  id: string
  sku: string
  barcode: string
  name: string
  category: string
  supplier: string
  zoneId: string
  zoneCode: string
  zoneName: string
  zoneEmoji: string
  shelfLocationId: string | null
  rack: string
  bin: string
  stockQty: number
  reorderLevel: number
  batchNumber: string
  expiryDate: string
  unitPriceLkr: number
  unitPriceFormatted: string
  managerStatus: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Quarantined'
  staffStorageStatus: 'Stored' | 'Needs Relocation' | 'Awaiting Putaway' | 'Quarantined'
  updatedAtUtc: string
  version: number
}

export type WarehouseAuditLogApi = {
  id: string
  type: string
  reference: string
  detail: string
  actor: string
  location: string
  createdAtUtc: string
}

export type WarehouseSummaryApi = {
  totalSkus: number
  inStockCount: number
  lowStockCount: number
  outOfStockCount: number
  totalUnits: number
  totalShelves: number
  occupiedShelves: number
  availableShelves: number
  activeZones: number
}

export type WarehouseOverviewApi = {
  summary: WarehouseSummaryApi
  zones: WarehouseZoneApi[]
  shelfLocations: WarehouseShelfLocationApi[]
  inventory: WarehouseStockItemApi[]
  recentLogs: WarehouseAuditLogApi[]
}

export type BranchRequestApi = {
  id: string
  branchName: string
  branchCode: string
  requestedDate: string
  items: { sku: string; name: string; qty: number }[]
  totalUnits: number
  priority: 'Urgent' | 'Standard' | 'Low'
  status: 'Pending' | 'Approved' | 'Dispatched' | 'Rejected'
  destinationBay: string
  remarks?: string
}

export type PickingTaskApi = {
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
}

export type RelocationTaskApi = {
  id: string
  sku: string
  product: string
  title: string
  sourceLocation: string
  destLocation: string
  qty: number
  batch: string
  status: 'Relocation requested' | 'Putaway assigned' | 'Completed'
  priorityTone: 'blue' | 'amber'
  assignedStaff: string
}

export type StaffTaskApi = {
  id: string
  title: string
  detail: string
  status: 'In Progress' | 'Pending' | 'Completed'
  tone: 'blue' | 'amber' | 'green' | 'red'
  reference?: string
}

export type StockAdjustmentApi = {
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

export type ExceptionRecordApi = {
  id: string
  sku: string
  product: string
  zone: string
  type: string
  severity: 'High' | 'Medium' | 'Low'
  source: 'Supplier arrival' | 'Stored stock'
  batch: string
  supplier?: string
  expiryDate?: string
  qty: number
  reportedDate: string
  reportedBy: string
  managerStatus: 'Open' | 'Investigating' | 'Resolved'
  staffStatus: 'Pending Review' | 'Task Issued' | 'Awaiting Action' | 'Resolved'
  notes: string
  actionRequired: string
}

export type ManagerInstructionApi = {
  id: string
  title: string
  product: string
  detail: string
  tag: string
  actionLabel: string
  tone: 'blue' | 'red' | 'amber'
  note: string
  acknowledged: boolean
}

export type SopScorecardApi = {
  department: string
  symbol: string
  score: string
  maxScore: string
  status: 'Needs attention' | 'Improving' | 'Critical findings' | 'Compliant'
  deductions: number
  restored: number
  movement: string
  zones: string
  keyFocus: string
}

export type SopFindingApi = {
  id: string
  title: string
  criterion: string
  department: string
  zone: string
  points: number
  managerStatus: 'Pending Action' | 'Restoration Requested' | 'Verified & Restored' | 'Warning'
  staffStatus: 'Critical' | 'Assigned' | 'Warning' | 'Awaiting admin review' | 'Verified correction'
  assignedStaff: string
  actionLabel: string
  containmentAction?: string
  evidenceNote?: string
  evidenceSubmittedAt?: string
}

export type StaffMemberApi = {
  id: string
  name: string
  username: string
  role:
    | 'Forklift Operator'
    | 'Inbound Receiver'
    | 'Inventory Auditor'
    | 'Dispatch Coordinator'
    | 'Quality Checker'
  zone: string
  shift: 'Day Shift' | 'Night Shift'
  status: 'On Duty' | 'Break' | 'Off Duty'
  phone: string
  email: string
  completedTasks: number
}

export type NotificationApi = {
  id: string
  title: string
  detail: string
  time: string
  tone: 'blue' | 'amber' | 'red' | 'green'
  symbol: string
  categoryAccent: string
  read: boolean
  page?: string
}

export type ChatConversationApi = {
  id: string
  name: string
  username: string
  role: string
  initials: string
  snippet: string
  online: boolean
  messages: {
    id: number
    from: 'me' | 'other'
    senderUsername: string
    body: string
    time: string
  }[]
}

export type UserProfileApi = {
  isActive?: boolean
  username: string
  role: string
  firstName: string
  middleName: string
  lastName: string
  displayName: string
  employeeId: string
  facility: string
  facilityCode: string
  email: string
  phone: string
  address: string
  city: string
  province: string
  birth: string
  nic: string
  gender: string
  homeTown: string
  age: string
  shiftHours: string
  assignedZones: string
  joinedDate: string
  photo: string
  themePreference?: 'light' | 'dark'
  notificationsEnabled?: boolean
}

export type ReplenishmentRequestApi = {
  id: string
  items: string
  qty: string
  date: string
  to: string
  status: string
  notes: string
}

export type GoodsReceiptApi = {
  ref: string
  linked: string
  supplier: string
  items: string
  qty: string
  date: string
  receivedBy: string
  status: string
}

export type InboundPurchaseOrderApi = {
  id: string
  reference: string
  status: string
  supplierName: string
  warehouseName: string
  expectedDeliveryDate?: string
  notes?: string
  lines: {
    productCode: string
    productName: string
    unit: string
    orderedQty: number
    receivedQty: number
  }[]
}

export type KpiRevisionRequestApi = {
  id: string
  kpiCode: string
  kpiName: string
  currentTarget: number
  requestedTarget: number
  reason: string
  requestedBy: string
  status: string
  createdAt: string
}

export type SupplyAdjustmentRequestApi = {
  id: string
  product: string
  current: string
  requested: string
  frequency: string
  effectiveDate: string
  reason: string
  requestedBy: string
  status: string
}

export type SopChecklistItemApi = {
  code: string
  title: string
  description: string
  isChecked: boolean
  updatedBy: string
  updatedAt: string
}

export type WarehouseReportsApi = {
  period: string
  reportType: string
  category: string
  totalStockUnits: number
  inventoryValueLkr: number
  lowStockCount: number
  urgentLowStockCount: number
  expiredUnits: number
  affectedExpiredBatches: number
  branchFulfillmentPct: number
  stockMovementDeltaPct: number
  exceptionExposureLkr: number
  movementSeries: { day: string; received: number; dispatched: number }[]
  categoryBreakdown: { label: string; units: number; pct: number; color: string }[]
  snapshots: { name: string; period: string; type: string; updated: string; status: string }[]
}

export type WarehouseFullWorkspaceApi = {
  assignableStaff?: { username: string; displayName: string }[]
  overview: WarehouseOverviewApi
  requests: BranchRequestApi[]
  pickingTasks: PickingTaskApi[]
  relocationTasks: RelocationTaskApi[]
  staffTasks: StaffTaskApi[]
  adjustments: StockAdjustmentApi[]
  exceptions: ExceptionRecordApi[]
  instructions: ManagerInstructionApi[]
  sopScorecards: SopScorecardApi[]
  sopFindings: SopFindingApi[]
  staff: StaffMemberApi[]
  notifications: NotificationApi[]
  conversations: ChatConversationApi[]
  profile: UserProfileApi
  replenishments?: ReplenishmentRequestApi[]
  goodsReceipts?: GoodsReceiptApi[]
  inboundPurchaseOrders?: InboundPurchaseOrderApi[]
  kpiRevisionRequests?: KpiRevisionRequestApi[]
  supplyAdjustments?: SupplyAdjustmentRequestApi[]
  sopChecklist?: SopChecklistItemApi[]
}

export type CreateShelfLocationInput = {
  locationCode: string
  zoneCode: string
  rack: string
  shelf: string
  bin?: string
  assignedStaff: string
}

export type UpdateWarehouseStockInput = {
  stockQty: number
  bin?: string
  rack?: string
  zoneCode?: string
  staffStorageStatus?: 'Stored' | 'Needs Relocation' | 'Awaiting Putaway' | 'Quarantined'
  isQuarantined?: boolean
  reason?: string
  version?: number
}

export type CreateScannedStockItemInput = {
  sku: string
  barcode: string
  name: string
  category?: string
  supplier?: string
  zoneCode: string
  locationCode?: string
  stockQty: number
  reorderLevel?: number
  batchNumber?: string
  expiryDate?: string
  unitPriceLkr?: number
}

export type ShelfLocationChange = {
  status: WarehouseShelfLocationApi['status']
  assignedStaff: string
  version: number
}

export type CreateRelocationInput = {
  sku: string
  destLocationCode: string
  qty: number
  assignedStaff: string
  title?: string
  priorityTone?: 'blue' | 'amber'
}

export type CreateStaffTaskInput = {
  title: string
  detail: string
  tone?: 'blue' | 'amber' | 'green' | 'red'
  referenceCode?: string
}

export type CreateAdjustmentInput = {
  sku: string
  product: string
  location: string
  recordedQty: number
  countedQty: number
  reason: string
  reportedBy?: string
}

export type CreateExceptionInput = {
  sku: string
  product: string
  type: string
  source?: string
  severity?: string
  qty: number
  batch?: string
  note: string
  supplier?: string
  expiryDate?: string
  location?: string
}

export type CreateInstructionInput = {
  title: string
  product: string
  detail: string
  tag?: string
  actionLabel?: string
  tone?: 'blue' | 'amber' | 'red'
  note?: string
}

export type ReportFilter = { period?: string; reportType?: string; category?: string }

export type CreateReplenishmentInput = {
  items: string
  quantities: string
  purchasingOfficer?: string
  notes?: string
}

export type ReceiveGoodsInput = {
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
}

export type CreateKpiRevisionInput = {
  kpiCode: string
  kpiName: string
  currentTarget: number
  requestedTarget: number
  reason: string
}

export type CreateSupplyAdjustmentInput = {
  product: string
  currentQty?: string
  requestedQty: string
  deliveryFrequency?: string
  effectiveDate?: string
  reason: string
}

export type WarehousePreferences = {
  themePreference?: 'light' | 'dark'
  notificationsEnabled?: boolean
}
