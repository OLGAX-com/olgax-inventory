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
  assignedProductName?: string | null
  assignedProductSku?: string | null
  assignedProductQty?: number
  assignedAtUtc?: string | null
  assignedProductExpiry?: string | null
  assignedProductUnitPrice?: string | null
  assignedProductSupplier?: string | null
  assignedProductBarcode?: string | null
  recentEntries?: WarehouseStockEntryApi[] | null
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
  eventCode?: string
  actorName?: string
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
  locationStaff?: { username: string; displayName: string }[] | null
}

export type BranchRequestApi = {
  id: string
  branchName: string
  branchCode: string
  requestedDate: string
  approvedAt?: string
  approvedAtUtc?: string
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
  status: 'Pending' | 'In Progress' | 'Picked' | 'Packing' | 'Packed' | 'Discrepancy' | 'Ready for Dispatch' | 'On Hold' | 'Rejected' | 'Completed'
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

export type StockAdjustmentHistoryApi = {
  id: string
  adjustmentCode: string
  sku: string
  product: string
  location: string
  recordedQty: number
  countedQty: number
  variance: number
  reason: string
  date: string
  reportedBy: string
  reportedByName: string
  actionBy: string
  actionByName: string
  actionType: 'Submitted' | 'Approved' | 'Rejected' | 'Resubmitted' | 'Deleted' | string
  status: string
  recordedAtUtc: string
}

export type StockAdjustmentApi = {
  id: string
  sku: string
  product: string
  location: string
  recordedQty: number
  countedQty: number
  variance: number
  reason: string
  date: string
  reportedBy: string
  reportedByName?: string
  status: 'Pending Review' | 'Approved' | 'Recount Requested' | 'Rejected'
  createdAtUtc?: string
}

export type ExceptionRecordApi = {
  id: string
  sku: string
  product: string
  zone: string
  type: string
  severity: 'High' | 'Medium' | 'Low'
  source: string
  batch: string
  supplier?: string
  expiryDate?: string
  qty: number
  reportedDate: string
  reportedBy: string
  managerStatus: 'Open' | 'Investigating' | 'Resolved' | 'Approved' | 'Rejected'
  staffStatus: 'Pending Review' | 'Task Issued' | 'Awaiting Action' | 'Resolved' | 'Approved' | 'Rejected'
  notes: string
  actionRequired: string
  createdAtUtc?: string
  reportedByName?: string
  unit?: string
  department?: string
  reason?: string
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
  role: 'Forklift Operator' | 'Inbound Receiver' | 'Inventory Auditor' | 'Dispatch Coordinator' | 'Quality Checker'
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

export type RegularPurchaseScheduleApi = {
  id: string
  itemSku: string
  itemName: string
  quantity: number
  unit: string
  frequencyDays: number
  lastDeliveryStatus: string
  lastDeliveryDate: string
  purchasingOfficer: string
  purchasingStatus: string
  notes: string
  updatedBy: string
}

export type UpsertRegularPurchaseInput = {
  itemSku: string
  itemName: string
  quantity: number
  unit: string
  frequencyDays: number
  lastDeliveryStatus: string
  lastDeliveryDate?: string
  notes?: string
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

export type ProductExpiryRuleApi = {
  sku: string
  thresholdDays: number
  updatedBy: string
  updatedAtUtc: string
}

export type ExceptionDispositionApi = {
  id: string
  dispositionType: 'QuickDeal' | 'Disposal' | 'Return' | 'Charity'
  exceptionId: string
  sku: string
  productName: string
  qty: number
  originalUnitPriceLkr: number
  discountPercent: number
  discountedUnitPriceLkr: number
  targetOrOrganization: string
  reason: string
  notes: string
  expiryDate: string
  createdAt: string
  createdAtUtc?: string
  status: string
  measureLabel?: string
}

export type CreateExceptionDispositionInput = {
  dispositionType: 'QuickDeal' | 'Disposal' | 'Return' | 'Charity'
  exceptionId: string
  sku: string
  productName: string
  qty: number
  originalUnitPriceLkr: number
  discountPercent: number
  targetOrOrganization: string
  reason?: string
  notes?: string
  expiryDate?: string
  measureLabel?: string
  deductWarehouseStock?: boolean
}

export type ExceptionDecisionHistoryApi = {
  id: string
  exceptionCode: string
  issueCategory: 'Damaged' | 'Expired' | string
  categoryLabel: string
  sku: string
  product: string
  qty: number
  unit: string
  supplier: string
  location: string
  reason: string
  expiryDate: string
  reportedBy: string
  reportedByName: string
  decidedBy: string
  decidedByName: string
  decisionStatus: 'Approved' | 'Rejected' | string
  notes: string
  dateLabel: string
  recordedAtUtc: string
}

export type ApprovedRequestHistoryApi = {
  id: string
  requestCode: string
  branchCode: string
  branchName: string
  itemsSummary: string
  totalUnits: number
  approvedBy: string
  approvedByName: string
  approvedAtLabel: string
  approvedAtUtc: string
}

export type CompletedDispatchHistoryApi = {
  id: string
  taskCode: string
  requestCode: string
  packingSlipId: string
  branchCode: string
  branchName: string
  sku: string
  productName: string
  units: number
  staffMember: string
  staffMemberName: string
  approvedBy: string
  approvedByName: string
  completedAtLabel: string
  completedAtUtc: string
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
  regularPurchases?: RegularPurchaseScheduleApi[]
  expiryRules?: ProductExpiryRuleApi[]
  exceptionDispositions?: ExceptionDispositionApi[]
  adjustmentHistory?: StockAdjustmentHistoryApi[]
  scanIntakeHistory?: WarehouseStockEntryApi[]
  exceptionDecisionHistory?: ExceptionDecisionHistoryApi[]
  homePriorities?: WarehouseHomePriorityApi[]
  homeSupportingMetrics?: WarehouseHomeSupportingMetricsApi
  homeKpiCards?: WarehouseHomeKpiCardApi[]
  inventoryOperations?: WarehouseInventoryOperationApi[]
  staffDutySchedules?: StaffDutyScheduleApi[]
  staffCounts?: StaffSummaryCountsApi | null
  approvedRequestHistory?: ApprovedRequestHistoryApi[]
  completedDispatchHistory?: CompletedDispatchHistoryApi[]
}

export type StaffSummaryCountsApi = {
  totalStaff: number
  warehouseManagers: number
  warehouseStaff: number
}

export type StaffLiveDutyItemApi = {
  sourcePage: string
  summary: string
  status: string
}

export type StaffDutyScheduleApi = {
  staffId: string
  username: string
  name: string
  role: string
  workingHours: string
  workDaysPerWeek: number
  workingDays: string[]
  assignedDuties: string[]
  liveDuties: StaffLiveDutyItemApi[]
  updatedBy: string
  updatedAtUtc?: string | null
  version: number
}

export type UpdateStaffDutyScheduleInput = {
  workingHours: string
  workDaysPerWeek: number
  workingDays: string[]
  assignedDuties: string[]
}

export type WarehouseInventoryOperationApi = {
  key: string
  title: string
  subtitle: string
  targetPage: string
  targetSection: string
  count: number
}

export type WarehouseHomeKpiCardApi = {
  key: string
  title: string
  count: number
  targetPage: string
  targetSection: string
  targetFilter: string
  tone: string
}

export type WarehouseHomeSupportingMetricsApi = {
  todayMovementsCount: number
  todayDateLabel: string
  activeChatsCount: number
  unreadChatMessagesCount: number
  branchesServedCount: number
  movementsTarget: string
  quickChatTarget: string
  branchesServedTarget: string
}

export type WarehouseHomePriorityApi = {
  key: string
  title: string
  subtitle: string
  count: number
  targetPage: string
  targetSection: string
  targetFilter?: string | null
  tone: string
}

export type CreateShelfLocationInput = {
  locationCode: string
  zoneCode: string
  rack: string
  shelf: string
  bin?: string
  assignedStaff: string
}

export type CreateZoneWithLocationsInput = {
  zoneLetter?: string
  zoneName: string
  category?: string
  totalRacks: number
  shelvesPerRack: number
  temperature?: string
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
  expiryDate?: string
  category?: string
  unitPriceLkr?: number
  brandName?: string
  manufacturer?: string
  netWeight?: string
  variant?: string
  countryOfRegistration?: string
  department?: string
  batchNumber?: string
  version?: number
}

export type WarehouseStockEntryApi = {
  id: string
  sku: string
  barcode: string
  productName: string
  entryType: string
  addedQty: number
  stockBefore: number
  stockAfter: number
  unitPriceLkr: number
  unitPriceFormatted: string
  totalPriceLkr: number
  totalPriceFormatted: string
  expiryDate: string
  zoneCode: string
  locationSummary: string
  actor: string
  notes: string
  recordedAtUtc: string
  brandName?: string | null
  manufacturer?: string | null
  netWeight?: string | null
  variant?: string | null
  countryOfRegistration?: string | null
  department?: string | null
  batchNumber?: string | null
}

export type UpdateReorderLevelInput = {
  reorderLevel: number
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
  brandName?: string
  manufacturer?: string
  netWeight?: string
  variant?: string
  countryOfRegistration?: string
  department?: string
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => null) as
    | { title?: string; message?: string; errors?: Record<string, string[]> }
    | null
  if (body?.errors) {
    const first = Object.values(body.errors).flat()[0]
    if (first) return first
  }
  return body?.title || body?.message || fallback
}

export class WarehouseApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function apiRequest<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
  fallbackError = 'Warehouse request failed.'
): Promise<T> {
  if (!accessToken.trim()) throw new WarehouseApiError(401, 'Sign in to use the warehouse.')
  const response = await fetch(url, {
    cache: 'no-store',
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  })
  if (!response.ok) {
    const message = response.status === 401 ? 'Session expired. Sign in again.'
      : response.status === 403 ? 'Your account cannot perform this warehouse operation.'
      : response.status >= 500 ? fallbackError : await readErrorMessage(response, fallbackError)
    throw new WarehouseApiError(response.status, message)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const warehouseService = {
  getOverview(accessToken: string): Promise<WarehouseOverviewApi> {
    return apiRequest('/api/warehouse/overview', accessToken, {}, 'Failed to load warehouse overview.')
  },

  getFullWorkspace(accessToken: string, signal?: AbortSignal): Promise<WarehouseFullWorkspaceApi> {
    return apiRequest('/api/warehouse/workspace', accessToken, { signal }, 'Failed to load warehouse workspace.')
  },

  createShelfLocation(accessToken: string, payload: CreateShelfLocationInput): Promise<WarehouseShelfLocationApi> {
    return apiRequest('/api/warehouse/locations', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 'Failed to create storage location.')
  },

  createZoneWithLocations(accessToken: string, payload: CreateZoneWithLocationsInput): Promise<WarehouseOverviewApi> {
    return apiRequest('/api/warehouse/zones/locations', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 'Failed to create storage zone and shelf locations.')
  },

  updateShelfLocation(
    accessToken: string,
    id: string,
    payload: { status: 'Occupied' | 'Available' | 'Unavailable / Maintenance'; assignedStaff: string; version: number }
  ): Promise<WarehouseShelfLocationApi> {
    return apiRequest(`/api/warehouse/locations/${encodeURIComponent(id)}`, accessToken, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, 'Failed to update storage location.')
  },

  initializeZones(accessToken: string): Promise<WarehouseZoneApi[]> {
    return apiRequest('/api/warehouse/zones/initialize', accessToken, {
      method: 'POST',
    }, 'Failed to initialize storage zones.')
  },

  initializeLocationCatalog(accessToken: string): Promise<WarehouseOverviewApi> {
    return apiRequest('/api/warehouse/locations/initialize-catalog', accessToken, {
      method: 'POST',
    }, 'Failed to initialize zone products and shelf locations.')
  },

  updateStock(accessToken: string, sku: string, payload: UpdateWarehouseStockInput): Promise<WarehouseStockItemApi> {
    return apiRequest(`/api/warehouse/inventory/${encodeURIComponent(sku)}/stock`, accessToken, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, 'Failed to update warehouse stock.')
  },

  addScannedProduct(accessToken: string, payload: CreateScannedStockItemInput): Promise<WarehouseStockItemApi> {
    return apiRequest('/api/warehouse/inventory/scan-add', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 'Failed to add scanned product to inventory.')
  },

  getStockHistory(accessToken: string, sku: string, signal?: AbortSignal): Promise<WarehouseStockEntryApi[]> {
    return apiRequest(`/api/warehouse/inventory/${encodeURIComponent(sku)}/history`, accessToken, { signal }, 'Failed to load product stock history.')
  },

  updateReorderLevel(accessToken: string, sku: string, payload: UpdateReorderLevelInput): Promise<WarehouseStockItemApi> {
    return apiRequest(`/api/warehouse/inventory/${encodeURIComponent(sku)}/reorder-level`, accessToken, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }, 'Failed to update reorder threshold.')
  },

  approveBranchRequest(accessToken: string, requestCode: string, assignedStaff?: string): Promise<void> {
    return apiRequest(`/api/warehouse/requests/${encodeURIComponent(requestCode)}/approve`, accessToken, assignedStaff
      ? { method: 'POST', body: JSON.stringify({ assignedStaff }) }
      : { method: 'POST' })
  },

  rejectBranchRequest(accessToken: string, requestCode: string, reason: string): Promise<void> {
    return apiRequest(`/api/warehouse/requests/${encodeURIComponent(requestCode)}/reject`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    })
  },

  adjustBranchRequestQuantity(
    accessToken: string,
    requestCode: string,
    payload: { items: { sku: string; quantity: number }[]; reason: string; note?: string }
  ): Promise<void> {
    return apiRequest(`/api/warehouse/requests/${encodeURIComponent(requestCode)}/adjust-quantity`, accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  createPickingList(accessToken: string, requestCode: string, assignedStaff?: string): Promise<void> {
    return apiRequest(`/api/warehouse/requests/${encodeURIComponent(requestCode)}/picking-list`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ assignedStaff }),
    })
  },

  assignPickingStaff(accessToken: string, taskCode: string, staffName: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/assign`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ staffName }),
    })
  },

  startPickingTask(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/start`, accessToken, { method: 'POST' })
  },

  confirmPickedQty(accessToken: string, taskCode: string, pickedQty: number, barcode?: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/confirm-qty`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ pickedQty, barcode }),
    })
  },

  reportPickingDiscrepancy(accessToken: string, taskCode: string, note: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/discrepancy`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })
  },

  verifyPickingTask(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/verify`, accessToken, { method: 'POST' })
  },

  startPackingTask(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/start-packing`, accessToken, { method: 'POST' })
  },

  completePackingTask(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/complete-packing`, accessToken, { method: 'POST' })
  },

  reopenPickingPacking(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/reopen-packing`, accessToken, { method: 'POST' })
  },

  submitPickingToDispatch(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/submit-dispatch`, accessToken, { method: 'POST' })
  },

  markReadyForDispatch(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/ready-dispatch`, accessToken, { method: 'POST' })
  },

  holdDispatchTask(accessToken: string, taskCode: string, reason?: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/hold-dispatch`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ reason: reason ?? '' }),
    })
  },

  rejectDispatchTask(accessToken: string, taskCode: string, reason?: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/reject-dispatch`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ reason: reason ?? '' }),
    })
  },

  completeFulfillmentTask(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/picking-tasks/${encodeURIComponent(taskCode)}/complete`, accessToken, { method: 'POST' })
  },

  confirmRelocation(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/relocations/${encodeURIComponent(taskCode)}/confirm`, accessToken, { method: 'POST' })
  },

  createRelocationTask(
    accessToken: string,
    payload: { sku: string; destLocationCode: string; qty: number; assignedStaff: string; title?: string; priorityTone?: 'blue' | 'amber' }
  ): Promise<RelocationTaskApi> {
    return apiRequest('/api/warehouse/relocations', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 'Failed to assign relocation task.')
  },

  createStaffTask(
    accessToken: string,
    payload: { title: string; detail: string; tone?: 'blue' | 'amber' | 'green' | 'red'; referenceCode?: string }
  ): Promise<StaffTaskApi> {
    return apiRequest('/api/warehouse/staff-tasks', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 'Failed to assign shift task.')
  },

  toggleStaffTask(accessToken: string, taskCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/staff-tasks/${encodeURIComponent(taskCode)}/toggle`, accessToken, { method: 'POST' })
  },

  createAdjustment(
    accessToken: string,
    payload: { sku: string; product: string; location: string; recordedQty: number; countedQty: number; reason: string; reportedBy?: string }
  ): Promise<StockAdjustmentApi> {
    return apiRequest('/api/warehouse/adjustments', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  approveAdjustment(accessToken: string, code: string): Promise<void> {
    return apiRequest(`/api/warehouse/adjustments/${encodeURIComponent(code)}/approve`, accessToken, { method: 'POST' })
  },

  rejectAdjustment(accessToken: string, code: string): Promise<void> {
    return apiRequest(`/api/warehouse/adjustments/${encodeURIComponent(code)}/reject`, accessToken, { method: 'POST' })
  },

  resubmitAdjustment(
    accessToken: string,
    code: string,
    payload: { sku: string; product: string; location: string; recordedQty: number; countedQty: number; reason: string; reportedBy?: string }
  ): Promise<StockAdjustmentApi> {
    return apiRequest(`/api/warehouse/adjustments/${encodeURIComponent(code)}/resubmit`, accessToken, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteAdjustment(accessToken: string, code: string): Promise<void> {
    return apiRequest(`/api/warehouse/adjustments/${encodeURIComponent(code)}`, accessToken, { method: 'DELETE' })
  },

  createException(
    accessToken: string,
    payload: {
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
      unit?: string
      department?: string
      reason?: string
    }
  ): Promise<ExceptionRecordApi> {
    return apiRequest('/api/warehouse/exceptions', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  addExceptionNote(
    accessToken: string,
    code: string,
    text: string,
    status?: string,
    actionRequired?: string
  ): Promise<void> {
    return apiRequest(`/api/warehouse/exceptions/${encodeURIComponent(code)}/notes`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        text,
        ...(status ? { status } : {}),
        ...(actionRequired ? { actionRequired } : {}),
      }),
    })
  },

  resolveException(accessToken: string, code: string, text: string): Promise<void> {
    return apiRequest(`/api/warehouse/exceptions/${encodeURIComponent(code)}/resolve`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ text }),
    })
  },

  approveException(accessToken: string, code: string, note?: string): Promise<void> {
    return apiRequest(`/api/warehouse/exceptions/${encodeURIComponent(code)}/approve`, accessToken, {
      method: 'POST',
      body: JSON.stringify(note ? { note } : {}),
    })
  },

  rejectException(accessToken: string, code: string, note?: string): Promise<void> {
    return apiRequest(`/api/warehouse/exceptions/${encodeURIComponent(code)}/reject`, accessToken, {
      method: 'POST',
      body: JSON.stringify(note ? { note } : {}),
    })
  },

  writeOffExpiredException(
    accessToken: string,
    payload: {
      sku: string
      qty: number
      expiryDate?: string
      reason?: string
      source?: string
      note?: string
      reject?: boolean
      deferRemovalToExceptionsRegister?: boolean
    }
  ): Promise<ExceptionRecordApi> {
    return apiRequest('/api/warehouse/exceptions/writeoff-expired', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  createManagerInstruction(
    accessToken: string,
    payload: { title: string; product: string; detail: string; tag?: string; actionLabel?: string; tone?: 'blue' | 'amber' | 'red'; note?: string }
  ): Promise<ManagerInstructionApi> {
    return apiRequest('/api/warehouse/instructions', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, 'Failed to issue staff instruction.')
  },

  acknowledgeInstruction(accessToken: string, code: string): Promise<void> {
    return apiRequest(`/api/warehouse/instructions/${encodeURIComponent(code)}/acknowledge`, accessToken, { method: 'POST' })
  },

  submitSopEvidence(accessToken: string, findingCode: string, evidenceNote: string): Promise<void> {
    return apiRequest(`/api/warehouse/sop/findings/${encodeURIComponent(findingCode)}/evidence`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ evidenceNote }),
    })
  },

  signOffSop(accessToken: string, findingCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/sop/findings/${encodeURIComponent(findingCode)}/sign-off`, accessToken, { method: 'POST' })
  },

  acknowledgeSopFinding(accessToken: string, findingCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/sop/findings/${encodeURIComponent(findingCode)}/acknowledge`, accessToken, { method: 'POST' })
  },

  getReports(
    accessToken: string,
    params: { period?: string; reportType?: string; category?: string }
  ): Promise<WarehouseReportsApi> {
    const query = new URLSearchParams()
    if (params.period) query.set('period', params.period)
    if (params.reportType) query.set('reportType', params.reportType)
    if (params.category) query.set('category', params.category)
    return apiRequest(`/api/warehouse/reports?${query.toString()}`, accessToken)
  },

  createReplenishmentRequest(
    accessToken: string,
    payload: { items: string; quantities: string; purchasingOfficer?: string; notes?: string }
  ): Promise<ReplenishmentRequestApi> {
    return apiRequest('/api/warehouse/replenishment-requests', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  createRegularPurchase(
    accessToken: string,
    payload: UpsertRegularPurchaseInput
  ): Promise<RegularPurchaseScheduleApi> {
    return apiRequest('/api/warehouse/regular-purchases', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateRegularPurchase(
    accessToken: string,
    scheduleCode: string,
    payload: UpsertRegularPurchaseInput
  ): Promise<RegularPurchaseScheduleApi> {
    return apiRequest(`/api/warehouse/regular-purchases/${encodeURIComponent(scheduleCode)}`, accessToken, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteRegularPurchase(accessToken: string, scheduleCode: string): Promise<void> {
    return apiRequest(`/api/warehouse/regular-purchases/${encodeURIComponent(scheduleCode)}`, accessToken, {
      method: 'DELETE',
    })
  },

  receiveInboundGoods(
    accessToken: string,
    payload: {
      linkedReference: string
      supplierName: string
      notes?: string
      lines: { sku: string; productName: string; orderedQty: number; receivedQty: number; batchNumber?: string }[]
    }
  ): Promise<GoodsReceiptApi> {
    return apiRequest('/api/warehouse/inbound-orders/receive', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  createKpiRevisionRequest(
    accessToken: string,
    payload: { kpiCode: string; kpiName: string; currentTarget: number; requestedTarget: number; reason: string }
  ): Promise<KpiRevisionRequestApi> {
    return apiRequest('/api/warehouse/kpi/revision-requests', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  createSupplyAdjustment(
    accessToken: string,
    payload: { product: string; currentQty?: string; requestedQty: string; deliveryFrequency?: string; effectiveDate?: string; reason: string }
  ): Promise<SupplyAdjustmentRequestApi> {
    return apiRequest('/api/warehouse/supply-adjustments', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  initializeSopAudit(accessToken: string): Promise<void> {
    return apiRequest('/api/warehouse/sop/initialize', accessToken, { method: 'POST' }, 'Failed to initialize SOP audit data.')
  },

  requestSopFollowUp(accessToken: string): Promise<void> {
    return apiRequest('/api/warehouse/sop/follow-up', accessToken, { method: 'POST' })
  },

  toggleSopChecklist(accessToken: string, code: string): Promise<SopChecklistItemApi> {
    return apiRequest(`/api/warehouse/sop/checklist/${encodeURIComponent(code)}/toggle`, accessToken, {
      method: 'POST',
    })
  },

  readAllNotifications(accessToken: string): Promise<void> {
    return apiRequest('/api/warehouse/notifications/read-all', accessToken, { method: 'POST' })
  },

  dismissNotification(accessToken: string, id: string): Promise<void> {
    return apiRequest(`/api/warehouse/notifications/${encodeURIComponent(id)}`, accessToken, { method: 'DELETE' })
  },

  startChat(accessToken: string, payload: { name: string; username: string; role: string }): Promise<{ id: string }> {
    return apiRequest('/api/warehouse/chat/start', accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  sendChatMessage(accessToken: string, slug: string, body: string): Promise<void> {
    return apiRequest(`/api/warehouse/chat/${encodeURIComponent(slug)}/messages`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ body }),
    })
  },

  updateProfile(accessToken: string, payload: Record<string, string>): Promise<UserProfileApi> {
    return apiRequest('/api/warehouse/profile', accessToken, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  updatePreferences(
    accessToken: string,
    payload: { themePreference?: 'light' | 'dark'; notificationsEnabled?: boolean }
  ): Promise<UserProfileApi> {
    return apiRequest('/api/warehouse/preferences', accessToken, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  upsertProductExpiryRule(
    accessToken: string,
    sku: string,
    thresholdDays: number
  ): Promise<ProductExpiryRuleApi> {
    return apiRequest(`/api/warehouse/expiry-rules/${encodeURIComponent(sku)}`, accessToken, {
      method: 'PUT',
      body: JSON.stringify({ thresholdDays }),
    })
  },

  createExceptionDisposition(
    accessToken: string,
    input: CreateExceptionDispositionInput
  ): Promise<ExceptionDispositionApi> {
    return apiRequest('/api/warehouse/exception-dispositions', accessToken, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  saveStaffDutySchedule(
    accessToken: string,
    username: string,
    input: UpdateStaffDutyScheduleInput
  ): Promise<StaffDutyScheduleApi> {
    return apiRequest(`/api/warehouse/staff/${encodeURIComponent(username)}/duty-schedule`, accessToken, {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },

  async changePassword(
    accessToken: string,
    currentPassword: string,
    newPassword: string
  ): Promise<'ok' | 'unauthorized'> {
    let response: Response
    try {
      response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ currentPassword, newPassword }),
        cache: 'no-store',
      })
    } catch {
      throw new Error('Could not reach the authentication service. Try again.')
    }
    if (response.status === 401) {
      return 'unauthorized'
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { message?: string }
      throw new Error(body.message || 'Password change failed. Check your current password and try again.')
    }
    return 'ok'
  },
}
