import { type warehouseService } from '../../../services/api/warehouseService'
import type {
  WarehouseFullWorkspaceApi,
  WarehouseZoneApi,
  WarehouseShelfLocationApi,
  WarehouseSummaryApi,
  SopChecklistItemApi,
  CreateScannedStockItemInput,
} from '../../../services/api/warehouseApiTypes'

export type WarehouseStaffPage =
  'home' | 'scan' | 'sop' | 'kpi' | 'exceptions' | 'locations' | 'profile' | 'settings' | 'chat'

export type WarehouseSopFinding = {
  id: string
  title: string
  reference: string
  department: string
  zone: string
  points: number
  status: 'Critical' | 'Assigned' | 'Warning' | 'Awaiting admin review' | 'Verified correction'
  actionLabel: string
  evidenceNote?: string
  evidenceSubmittedAt?: string
  containmentAction?: string
}

export type WarehouseSopDepartmentScore = {
  department: string
  symbol: string
  score: string
  maxScore?: string
  deductions?: number
  restored?: number
  status: string
  movement: string
  zones: string
  focus: string
}

export type WarehouseProduct = {
  version?: number
  zoneCode?: string
  sku: string
  name: string
  category: string
  barcode: string
  supplier: string
  stock: number
  batch: string
  expiry: string
  price: string
  zone: string
  rack: string
  bin: string
  zoneEmoji: string
  status: 'Stored' | 'Needs Relocation' | 'Awaiting Putaway' | 'Quarantined'
}

export type WarehouseTask = {
  id: string
  title: string
  detail: string
  status: 'In Progress' | 'Pending' | 'Completed'
  tone: 'blue' | 'amber' | 'green' | 'red'
  reference?: string
}

export type WarehouseActivity = {
  id: string
  product: string
  sku: string
  action: string
  qty?: number
  location: string
  time: string
  status: 'Scanned' | 'Put Away' | 'Flagged' | 'Verified' | 'Received' | 'Recorded'
}

export type WarehouseException = {
  id: string
  sku: string
  product: string
  type: string
  source: 'Supplier arrival' | 'Stored stock'
  qty: number
  batch: string
  date: string
  status: 'Pending Review' | 'Task Issued' | 'Awaiting Action' | 'Resolved'
  note: string
  actionRequired?: string
  supplier?: string
  expiryDate?: string
  location?: string
}

export type ManagerInstruction = {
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

export type RelocationTask = {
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
}

export type WarehouseChatMessage = {
  id: number
  from: 'me' | 'other'
  body: string
  time: string
}

export type WarehouseChat = {
  id: string
  name: string
  username: string
  role: string
  initials: string
  snippet: string
  messages: WarehouseChatMessage[]
}

export type WarehouseStaffProfile = {
  firstName: string
  middleName: string
  lastName: string
  displayName: string
  birth: string
  nic: string
  gender: string
  homeTown: string
  age: string
  email: string
  mobile: string
  address: string
  city: string
  province: string
  photo: string
  employeeId: string
  facility: string
  shift: string
  assignedZones: string
  joinedDate: string
}

export type WarehouseNotification = {
  id: string
  title: string
  detail: string
  time: string
  categoryAccent: string // hex color
  symbol: string
  read: boolean
}

type WarehouseApi = typeof warehouseService

export type StaffOperations = Pick<
  WarehouseFullWorkspaceApi,
  'pickingTasks' | 'adjustments' | 'goodsReceipts' | 'replenishments' | 'inboundPurchaseOrders'
> & {
  startPicking: (code: string) => Promise<boolean>
  confirmPicked: (code: string, qty: number, barcode: string) => Promise<boolean>
  discrepancy: (code: string, note: string) => Promise<boolean>
  startPacking: (code: string) => Promise<boolean>
  completePacking: (code: string) => Promise<boolean>
  adjust: (input: Parameters<WarehouseApi['createAdjustment']>[1]) => Promise<boolean>
  receive: (input: Parameters<WarehouseApi['receiveInboundGoods']>[1]) => Promise<boolean>
}

export type WarehouseStaffStore = {
  live?: StaffOperations
  accountActive?: boolean
  products: WarehouseProduct[]
  zones: WarehouseZoneApi[]
  shelfLocations: WarehouseShelfLocationApi[]
  realSummary: WarehouseSummaryApi | null
  isRealMode: boolean
  username: string
  notificationsEnabled: boolean
  syncLoading: boolean
  syncError: string
  tasks: WarehouseTask[]
  activities: WarehouseActivity[]
  managerInstructions: ManagerInstruction[]
  relocationTasks: RelocationTask[]
  exceptions: WarehouseException[]
  chats: WarehouseChat[]
  profile: WarehouseStaffProfile
  notifications: WarehouseNotification[]
  unreadCount: number
  sopScorecards: WarehouseSopDepartmentScore[]
  sopFindings: WarehouseSopFinding[]
  sopChecklist: SopChecklistItemApi[]
  refreshStaffWarehouse: () => Promise<void>
  markNotificationsAllRead: () => void | Promise<boolean>
  dismissNotification: (id: string) => void | Promise<boolean>
  updateStock: (
    sku: string,
    newQty: number,
    destBin?: string,
    version?: number,
  ) => Promise<boolean | void> | void
  addScannedProduct: (input: CreateScannedStockItemInput) => Promise<WarehouseProduct | null>
  toggleTask: (id: string) => void | Promise<boolean>
  acknowledgeInstruction: (id: string) => void | Promise<boolean>
  confirmRelocation: (id: string) => void | Promise<boolean>
  addException: (ex: Omit<WarehouseException, 'id' | 'date' | 'status'>) => string | Promise<string>
  updateProfile: (draft: WarehouseStaffProfile) => Promise<void> | void
  updatePreferences: (prefs: {
    themePreference?: 'light' | 'dark'
    notificationsEnabled?: boolean
  }) => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  sendChatMessage: (chatId: string, body: string) => void
  startNewChat: (name: string, username: string, role: string) => string
  submitSopEvidence: (findingId: string, note: string) => void | Promise<boolean>
  acknowledgeSopFinding: (findingId: string) => void | Promise<boolean>
  toggleSopChecklist: (code: string) => Promise<boolean | void>
}
