import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  type ApprovedRequestHistoryApi,
  type CompletedDispatchHistoryApi,
  type CreateExceptionDispositionInput,
  type CreateShelfLocationInput,
  type CreateZoneWithLocationsInput,
  type ExceptionDecisionHistoryApi,
  type ExceptionDispositionApi,
  type GoodsReceiptApi,
  type InboundPurchaseOrderApi,
  type KpiRevisionRequestApi,
  type ProductExpiryRuleApi,
  type RegularPurchaseScheduleApi,
  type ReplenishmentRequestApi,
  type StockAdjustmentHistoryApi,
  type SupplyAdjustmentRequestApi,
  type UpsertRegularPurchaseInput,
  type WarehouseReportsApi,
  type WarehouseStockEntryApi,
  type WarehouseHomePriorityApi,
  type WarehouseHomeSupportingMetricsApi,
  type WarehouseHomeKpiCardApi,
  type WarehouseInventoryOperationApi,
  type WarehouseSummaryApi,
  type StaffDutyScheduleApi,
  type StaffLiveDutyItemApi,
  type StaffSummaryCountsApi,
  type UpdateStaffDutyScheduleInput,
} from '../../../services/api/warehouseService'
import {
  formatWarehouseLocalDateTime,
  loadDemoProductHistoryEntries,
  loadDemoScannedInventorySync,
  parseUnitPriceNumber,
  pushDemoProductHistoryEntry,
  type DemoScannedProductSyncRecord,
} from './expiryRulesAndSpecs'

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
  barcode?: string
  brandName?: string
  manufacturer?: string
  netWeight?: string
  variant?: string
  countryOfRegistration?: string
  department?: string
  unitPriceLkr?: number
  addedAt?: string
  version?: number
}

export type BranchRequest = {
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
    | 'On Hold'
    | 'Rejected'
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
  reason: string
  date: string
  reportedBy: string
  reportedByName?: string
  status: 'Pending Review' | 'Approved' | 'Recount Requested' | 'Rejected'
  createdAtUtc?: string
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
  productName?: string
  productSku?: string
  productQty?: number
  assignedAtUtc?: string
  expiryDate?: string
  unitPrice?: string
  supplier?: string
  barcode?: string
  recentEntries?: WarehouseStockEntryApi[]
}

export type WarehouseException = {
  id: string
  sku: string
  product: string
  zone: string
  type: 'Damaged in transit' | 'Expiry within 48h' | 'Temperature break' | 'Packaging tear' | 'Barcode unreadable' | 'Damaged' | 'Expired' | 'Near Expiry'
  severity: 'High' | 'Medium' | 'Low'
  qty: number
  reportedDate: string
  reportedBy: string
  status: 'Open' | 'Investigating' | 'Resolved' | 'Approved' | 'Rejected'
  notes: string
  actionRequired: string
  source?: string
  batch?: string
  supplier?: string
  expiryDate?: string
  createdAtUtc?: string
  reportedByName?: string
  unit?: string
  department?: string
  reason?: string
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
  role: 'Forklift Operator' | 'Inbound Receiver' | 'Inventory Auditor' | 'Dispatch Coordinator' | 'Quality Checker' | 'Warehouse Staff'
  zone: string
  shift: 'Day Shift' | 'Night Shift'
  status: 'On Duty' | 'Break' | 'Off Duty'
  phone: string
  email: string
  completedTasks: number
}

export type StaffLiveDutyItem = StaffLiveDutyItemApi
export type StaffDutySchedule = StaffDutyScheduleApi

export type WarehouseAuditLog = {
  createdAt?: string
  id: string
  eventCode?: string
  timestamp: string
  type: 'Receipt' | 'Dispatch' | 'Adjustment' | 'Relocation' | 'Exception' | 'Profile' | 'Task' | 'KPI' | 'SOP' | 'Request'
  reference: string
  detail: string
  actor: string
  actorName?: string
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
  city?: string
  province?: string
  age?: string
  joinedDate: string
  shiftHours: string
  photo: string
}

/* ========================================================
   INITIAL MOCK DATA (Matching Figma Central Warehouse)
   ======================================================== */

const initialProfile: WarehouseManagerProfile = {
  name: 'Sahiru Sheyan',
  displayName: 'Sahiru Sheyan',
  role: 'Warehouse Manager',
  employeeId: 'WHM-001',
  facility: 'Central Warehouse',
  facilityCode: 'WH_001',
  email: 'sahiru.sheyan@aurevix.com',
  phone: '011 555 0198',
  address: 'No78/2/B, Wellawaththa, Colombo',
  city: 'Colombo',
  province: 'Western Province',
  age: '29',
  joinedDate: '2021-08-15',
  shiftHours: '8:00 AM – 8:00 PM',
  photo: '',
}

const initialProducts: WarehouseProduct[] = [
  // Zone A · Fruits & Vegetables
  {
    sku: 'SKU-FV-001',
    name: 'Fresh Red Tomatoes (1kg Crate)',
    category: 'Fruits & Veg',
    zone: 'Zone A · Fruits & Veg',
    rack: 'Rack 01',
    bin: 'Bin A01',
    stock: 60,
    reorder: 25,
    batch: 'FV-101',
    expiry: '2026-11-24',
    unitPrice: 'LKR 420',
    status: 'In Stock',
  },
  {
    sku: 'SKU-APP',
    name: 'Crisp Royal Gala Apples (Box 5kg)',
    category: 'Fruits & Veg',
    zone: 'Zone A · Fruits & Veg',
    rack: 'Rack 02',
    bin: 'Bin A02',
    stock: 8,
    reorder: 25,
    batch: 'AP-102',
    expiry: '2026-11-26',
    unitPrice: 'LKR 3,200',
    status: 'Low Stock',
  },
  {
    sku: 'SKU-FV-002',
    name: 'Ambul Banana Bundles (2kg)',
    category: 'Fruits & Veg',
    zone: 'Zone A · Fruits & Veg',
    rack: 'Rack 03',
    bin: 'Bin A03',
    stock: 42,
    reorder: 20,
    batch: 'FV-108',
    expiry: '2026-11-23',
    unitPrice: 'LKR 380',
    status: 'In Stock',
  },
  // Zone B · Meat & Seafood
  {
    sku: 'SKU-CHK',
    name: 'Freezer Fresh Whole Chicken 1kg',
    category: 'Meat & Seafood',
    zone: 'Zone B · Meat & Seafood',
    rack: 'Rack 01',
    bin: 'Bin B01',
    stock: 65,
    reorder: 40,
    batch: 'CH-331',
    expiry: '2026-11-29',
    unitPrice: 'LKR 1,150',
    status: 'In Stock',
  },
  {
    sku: 'SKU-MS-002',
    name: 'Fresh Yellowfin Tuna Cuts 500g',
    category: 'Meat & Seafood',
    zone: 'Zone B · Meat & Seafood',
    rack: 'Rack 02',
    bin: 'Bin B02',
    stock: 30,
    reorder: 20,
    batch: 'MS-204',
    expiry: '2026-11-25',
    unitPrice: 'LKR 1,350',
    status: 'In Stock',
  },
  // Zone C · Grocery & Dry Products
  {
    sku: 'SKU-R25',
    name: 'Keeri Samba Rice 5kg',
    category: 'Grains & Staples',
    zone: 'Zone C · Grocery & Dry',
    rack: 'Rack 04',
    bin: 'Bin C02',
    stock: 280,
    reorder: 100,
    batch: 'R-2810',
    expiry: '2027-02-28',
    unitPrice: 'LKR 1,450',
    status: 'In Stock',
  },
  {
    sku: 'SKU-SUG',
    name: 'White Sugar 1kg Pack',
    category: 'Grains & Staples',
    zone: 'Zone C · Grocery & Dry',
    rack: 'Rack 01',
    bin: 'Bin C05',
    stock: 18,
    reorder: 50,
    batch: 'SU-119',
    expiry: '2027-08-15',
    unitPrice: 'LKR 280',
    status: 'Low Stock',
  },
  {
    sku: 'SKU-FLR',
    name: 'Prima Superior Wheat Flour 1kg',
    category: 'Baking & Flour',
    zone: 'Zone C · Grocery & Dry',
    rack: 'Rack 05',
    bin: 'Bin C08',
    stock: 12,
    reorder: 50,
    batch: 'FL-402',
    expiry: '2026-12-10',
    unitPrice: 'LKR 230',
    status: 'Low Stock',
  },
  {
    sku: 'SKU-OIL',
    name: 'Fortune Cooking Oil 1L Bottle',
    category: 'Pantry Oils',
    zone: 'Zone C · Grocery & Dry',
    rack: 'Rack 02',
    bin: 'Bin C03',
    stock: 145,
    reorder: 50,
    batch: 'OL-512',
    expiry: '2027-05-18',
    unitPrice: 'LKR 890',
    status: 'In Stock',
  },
  {
    sku: 'SKU-GR-005',
    name: 'Mysuru Red Lentils (Dhal) 1kg',
    category: 'Grains & Staples',
    zone: 'Zone C · Grocery & Dry',
    rack: 'Rack 06',
    bin: 'Bin C06',
    stock: 95,
    reorder: 40,
    batch: 'GR-615',
    expiry: '2027-06-20',
    unitPrice: 'LKR 340',
    status: 'In Stock',
  },
  {
    sku: 'SKU-BCT',
    name: 'Maliban Chocolate Cream Biscuit',
    category: 'Snacks & Biscuits',
    zone: 'Zone C · Grocery & Dry',
    rack: 'Rack 07',
    bin: 'Bin C11',
    stock: 0,
    reorder: 40,
    batch: 'MC-771',
    expiry: '2027-04-10',
    unitPrice: 'LKR 180',
    status: 'Out of Stock',
  },
  // Zone D · Dairy & Chilled Products
  {
    sku: 'SKU-M01',
    name: 'Rich Life Fresh Milk 1L',
    category: 'Dairy & Chilled',
    zone: 'Zone D · Dairy & Chilled',
    rack: 'Rack 02',
    bin: 'Bin D01',
    stock: 24,
    reorder: 60,
    batch: 'M-2710',
    expiry: '2026-11-28',
    unitPrice: 'LKR 390',
    status: 'Low Stock',
  },
  {
    sku: 'SKU-DC-002',
    name: 'Highland Salted Butter 200g',
    category: 'Dairy & Chilled',
    zone: 'Zone D · Dairy & Chilled',
    rack: 'Rack 01',
    bin: 'Bin D02',
    stock: 52,
    reorder: 25,
    batch: 'BT-409',
    expiry: '2027-01-20',
    unitPrice: 'LKR 980',
    status: 'In Stock',
  },
  {
    sku: 'SKU-DC-003',
    name: 'Kotmale Set Yoghurt 90g (6-Pack)',
    category: 'Dairy & Chilled',
    zone: 'Zone D · Dairy & Chilled',
    rack: 'Rack 03',
    bin: 'Bin D04',
    stock: 74,
    reorder: 30,
    batch: 'YG-221',
    expiry: '2026-12-04',
    unitPrice: 'LKR 540',
    status: 'In Stock',
  },
  {
    sku: 'SKU-EGG',
    name: 'Fresh Farm Brown Eggs (10-pack)',
    category: 'Dairy & Chilled',
    zone: 'Zone D · Dairy & Chilled',
    rack: 'Rack 04',
    bin: 'Bin D03',
    stock: 0,
    reorder: 30,
    batch: 'EG-081',
    expiry: '2026-11-25',
    unitPrice: 'LKR 480',
    status: 'Out of Stock',
  },
  // Zone E · Frozen Products
  {
    sku: 'SKU-FSH',
    name: 'Ocean Fresh Sailfish Slices 500g',
    category: 'Meat & Seafood',
    zone: 'Zone E · Frozen',
    rack: 'Rack 01',
    bin: 'Bin E02',
    stock: 35,
    reorder: 30,
    batch: 'SF-204',
    expiry: '2027-01-14',
    unitPrice: 'LKR 1,400',
    status: 'In Stock',
  },
  {
    sku: 'SKU-FZ-002',
    name: 'Elephant House Vanilla Ice Cream 1L',
    category: 'Frozen Desserts',
    zone: 'Zone E · Frozen',
    rack: 'Rack 02',
    bin: 'Bin E03',
    stock: 48,
    reorder: 20,
    batch: 'IC-512',
    expiry: '2027-05-10',
    unitPrice: 'LKR 850',
    status: 'In Stock',
  },
  // Zone F · Bakery & Prepared Food
  {
    sku: 'SKU-BK-001',
    name: 'Whole Wheat Sandwich Loaf 450g',
    category: 'Bakery & Prepared Food',
    zone: 'Zone F · Bakery & Prepared Food',
    rack: 'Rack 01',
    bin: 'Bin F01',
    stock: 28,
    reorder: 15,
    batch: 'BK-114',
    expiry: '2026-11-22',
    unitPrice: 'LKR 320',
    status: 'In Stock',
  },
  {
    sku: 'SKU-BK-002',
    name: 'Roast Chicken Kottu Meal Pack 400g',
    category: 'Bakery & Prepared Food',
    zone: 'Zone F · Bakery & Prepared Food',
    rack: 'Rack 02',
    bin: 'Bin F02',
    stock: 19,
    reorder: 15,
    batch: 'BK-119',
    expiry: '2026-11-21',
    unitPrice: 'LKR 790',
    status: 'In Stock',
  },
  // Zone G · Beverages
  {
    sku: 'SKU-TEA',
    name: 'Zesta Premium BOPF Tea 200g',
    category: 'Beverages',
    zone: 'Zone G · Beverages',
    rack: 'Rack 03',
    bin: 'Bin G01',
    stock: 94,
    reorder: 40,
    batch: 'T-992',
    expiry: '2027-10-12',
    unitPrice: 'LKR 460',
    status: 'In Stock',
  },
  {
    sku: 'SKU-BV-002',
    name: 'Milo Activ-Go UHT Pack 180ml (12s)',
    category: 'Beverages',
    zone: 'Zone G · Beverages',
    rack: 'Rack 01',
    bin: 'Bin G02',
    stock: 110,
    reorder: 40,
    batch: 'BV-309',
    expiry: '2027-07-18',
    unitPrice: 'LKR 1,320',
    status: 'In Stock',
  },
  // Zone H · Personal Care & Health
  {
    sku: 'SKU-MD-003',
    name: 'Panadol Paracetamol 500mg (Box)',
    category: 'Personal Care & Health',
    zone: 'Zone H · Personal Care & Health',
    rack: 'Rack 01',
    bin: 'Bin H04',
    stock: 120,
    reorder: 40,
    batch: 'MD-704',
    expiry: '2028-02-01',
    unitPrice: 'LKR 620',
    status: 'In Stock',
  },
  {
    sku: 'SKU-PC-002',
    name: 'Signal Herbal Toothpaste 160g',
    category: 'Personal Care & Health',
    zone: 'Zone H · Personal Care & Health',
    rack: 'Rack 02',
    bin: 'Bin H02',
    stock: 86,
    reorder: 35,
    batch: 'PC-418',
    expiry: '2028-04-15',
    unitPrice: 'LKR 340',
    status: 'In Stock',
  },
  // Zone I · Household Products
  {
    sku: 'SKU-DET',
    name: 'Sunlight Detergent Powder 1kg',
    category: 'Household',
    zone: 'Zone I · Household',
    rack: 'Rack 04',
    bin: 'Bin I02',
    stock: 210,
    reorder: 80,
    batch: 'DT-882',
    expiry: '2028-01-01',
    unitPrice: 'LKR 420',
    status: 'In Stock',
  },
  {
    sku: 'SKU-OG-008',
    name: 'Flora Quilted Paper Towels (2-Roll)',
    category: 'Household',
    zone: 'Zone I · Household',
    rack: 'Rack 02',
    bin: 'Bin I03',
    stock: 48,
    reorder: 30,
    batch: 'HH-212',
    expiry: '2028-06-30',
    unitPrice: 'LKR 590',
    status: 'In Stock',
  },
  // Zone J · Other Products
  {
    sku: 'SKU-OP-001',
    name: 'Heavy-Duty Storage Crates 40L',
    category: 'Other Products',
    zone: 'Zone J · Other Products',
    rack: 'Rack 01',
    bin: 'Bin J01',
    stock: 20,
    reorder: 10,
    batch: 'OP-105',
    expiry: '2029-12-31',
    unitPrice: 'LKR 1,850',
    status: 'In Stock',
  },
  {
    sku: 'SKU-OP-002',
    name: 'Energizer AA Alkaline Batteries (4-Pack)',
    category: 'Other Products',
    zone: 'Zone J · Other Products',
    rack: 'Rack 02',
    bin: 'Bin J02',
    stock: 64,
    reorder: 25,
    batch: 'OP-219',
    expiry: '2029-09-01',
    unitPrice: 'LKR 780',
    status: 'In Stock',
  },
]

const initialRequests: BranchRequest[] = [
  {
    id: 'BREQ-1048',
    branchName: 'Moratuwa Branch',
    branchCode: 'BR_001',
    requestedDate: 'Today · 09:15 AM',
    items: [
      { sku: 'SKU-R25', name: 'Keeri Samba Rice 5kg', qty: 40 },
      { sku: 'SKU-M01', name: 'Rich Life Fresh Milk 1L', qty: 30 },
      { sku: 'SKU-OIL', name: 'Fortune Cooking Oil 1L', qty: 25 },
    ],
    totalUnits: 95,
    priority: 'Urgent',
    status: 'Pending',
    destinationBay: 'Dispatch Bay 02',
    remarks: 'Weekend rush restock request.',
  },
  {
    id: 'BREQ-1047',
    branchName: 'Kandy City Branch',
    branchCode: 'BR_002',
    requestedDate: 'Today · 08:30 AM',
    items: [
      { sku: 'SKU-TEA', name: 'Zesta Premium Tea 200g', qty: 50 },
      { sku: 'SKU-SUG', name: 'White Sugar 1kg', qty: 35 },
    ],
    totalUnits: 85,
    priority: 'Standard',
    status: 'Pending',
    destinationBay: 'Dispatch Bay 04',
    remarks: 'Scheduled Tuesday delivery transfer.',
  },
  {
    id: 'BREQ-1050',
    branchName: 'Panadura Branch',
    branchCode: 'BR_007',
    requestedDate: 'Yesterday · 15:00 PM',
    items: [
      { sku: 'SKU-YGT', name: 'Kotmale Set Yoghurt 80ml (8-pack)', qty: 30 },
      { sku: 'SKU-EGG', name: 'Fresh Farm Brown Eggs (10-pack)', qty: 20 },
    ],
    totalUnits: 50,
    priority: 'Standard',
    status: 'Approved',
    destinationBay: 'Reefer Bay 02',
    remarks: 'Approved for afternoon cold-chain dispatch.',
  },
  {
    id: 'BREQ-1046',
    branchName: 'Galle Fort Branch',
    branchCode: 'BR_003',
    requestedDate: 'Yesterday · 16:20 PM',
    items: [
      { sku: 'SKU-CHK', name: 'Fresh Whole Chicken 1kg', qty: 30 },
      { sku: 'SKU-FSH', name: 'Sailfish Slices 500g', qty: 20 },
    ],
    totalUnits: 50,
    priority: 'Urgent',
    status: 'Approved',
    destinationBay: 'Reefer Bay 01',
    remarks: 'Chilled freight truck departing at 11:30 AM.',
  },
  {
    id: 'BREQ-1045',
    branchName: 'Kurunegala Branch',
    branchCode: 'BR_004',
    requestedDate: 'Yesterday · 14:10 PM',
    items: [
      { sku: 'SKU-FLR', name: 'Wheat Flour 1kg', qty: 45 },
      { sku: 'SKU-DET', name: 'Sunlight Detergent 1kg', qty: 60 },
    ],
    totalUnits: 105,
    priority: 'Standard',
    status: 'Dispatched',
    destinationBay: 'Dispatch Bay 01',
    remarks: 'Dispatched via Waybill WB-9921.',
  },
  {
    id: 'BREQ-1044',
    branchName: 'Negombo Coastal Branch',
    branchCode: 'BR_005',
    requestedDate: '20 Nov · 11:45 AM',
    items: [{ sku: 'SKU-APP', name: 'Royal Gala Apples (Box)', qty: 15 }],
    totalUnits: 15,
    priority: 'Low',
    status: 'Rejected',
    destinationBay: 'Dispatch Bay 03',
    remarks: 'Stock quantity insufficient in warehouse cooler.',
  },
]

const initialPickingTasks: PickingTask[] = [
  {
    id: 'PKL-1047-01',
    requestId: 'BREQ-1047',
    branchName: 'Kandy Central Branch',
    branchCode: 'BR_002',
    department: 'Zone B · Meat & Seafood',
    assignedStaff: 'Samantha Fernando',
    productName: 'Chicken Breast Fillet 1kg',
    sku: 'SKU-CHK',
    barcode: '890103022341',
    batchNumber: 'BATCH-2026-11-CH',
    expiryDate: '2026-12-05',
    storageLocation: 'Zone B · Chiller B1',
    rackShelf: 'Rack B01 · Shelf 2',
    approvedQty: 25,
    pickedQty: 25,
    remainingQty: 0,
    status: 'Ready for Dispatch',
    progress: 100,
    fefoCompliant: true,
    packingSlipId: 'PSL-1047-B',
  },
  {
    id: 'PKL-1047-02',
    requestId: 'BREQ-1047',
    branchName: 'Kandy Central Branch',
    branchCode: 'BR_002',
    department: 'Zone C · Grocery & Dry Products',
    assignedStaff: 'Roshan Silva',
    productName: 'Prima All-Purpose Flour 1kg',
    sku: 'SKU-F10',
    barcode: '890103066542',
    batchNumber: 'BATCH-2026-10-FL',
    expiryDate: '2027-04-10',
    storageLocation: 'Zone C · Rack 05',
    rackShelf: 'Rack C03 · Shelf 1',
    approvedQty: 45,
    pickedQty: 40,
    remainingQty: 5,
    status: 'In Progress',
    progress: 89,
    fefoCompliant: true,
  },
  {
    id: 'PKL-1045-01',
    requestId: 'BREQ-1045',
    branchName: 'Kurunegala Town Branch',
    branchCode: 'BR_004',
    department: 'Zone D · Dairy & Chilled Products',
    assignedStaff: 'Kapila Gamage',
    productName: 'Highland Salted Butter 200g',
    sku: 'SKU-BTR',
    barcode: '890103055412',
    batchNumber: 'BATCH-2026-11-BT',
    expiryDate: '2027-01-20',
    storageLocation: 'Zone D · Bin D04',
    rackShelf: 'Rack D03 · Shelf 2',
    approvedQty: 40,
    pickedQty: 40,
    remainingQty: 0,
    status: 'Packed',
    progress: 100,
    fefoCompliant: true,
    packingSlipId: 'PSL-1045-A',
  },
  {
    id: 'PKL-1045-02',
    requestId: 'BREQ-1045',
    branchName: 'Kurunegala Town Branch',
    branchCode: 'BR_004',
    department: 'Zone C · Grocery & Dry Products',
    assignedStaff: 'Dileep Madushan',
    productName: 'Keeri Samba Rice 5kg',
    sku: 'SKU-R25',
    barcode: '890103078914',
    batchNumber: 'BATCH-2026-11-RC',
    expiryDate: '2027-05-30',
    storageLocation: 'Zone C · Rack 05',
    rackShelf: 'Rack C01 · Shelf 2',
    approvedQty: 45,
    pickedQty: 0,
    remainingQty: 45,
    status: 'Pending',
    progress: 0,
    fefoCompliant: true,
  },
  {
    id: 'PKL-1050-01',
    requestId: 'BREQ-1050',
    branchName: 'Panadura Branch',
    branchCode: 'BR_007',
    department: 'Zone D · Dairy & Chilled Products',
    assignedStaff: 'Kapila Gamage',
    productName: 'Kotmale Set Yoghurt 80ml (8-pack)',
    sku: 'SKU-YGT',
    barcode: '890103088121',
    batchNumber: 'BATCH-2026-12-YG',
    expiryDate: '2027-01-15',
    storageLocation: 'Zone D · Dairy & Chilled Products',
    rackShelf: 'Rack D02 · Bin D03',
    approvedQty: 30,
    pickedQty: 30,
    remainingQty: 0,
    status: 'Ready for Dispatch',
    progress: 100,
    fefoCompliant: true,
    packingSlipId: 'PSL-1050-A',
  },
  {
    id: 'PKL-1046-02',
    requestId: 'BREQ-1046',
    branchName: 'Galle Fort Branch',
    branchCode: 'BR_003',
    department: 'Zone E · Frozen Products',
    assignedStaff: 'Sunil Fernando',
    productName: 'Ocean Fresh Sailfish Slices 500g',
    sku: 'SKU-FSH',
    barcode: '890103099450',
    batchNumber: 'BATCH-2026-11-FS',
    expiryDate: '2027-06-15',
    storageLocation: 'Zone E · Frozen Products',
    rackShelf: 'Rack E01 · Bin E02',
    approvedQty: 20,
    pickedQty: 20,
    remainingQty: 0,
    status: 'Completed',
    progress: 100,
    fefoCompliant: true,
    packingSlipId: 'PSL-1046-B',
  },
  {
    id: 'PKL-1046-01',
    requestId: 'BREQ-1046',
    branchName: 'Galle Fort Branch',
    branchCode: 'BR_003',
    department: 'Zone C · Grocery & Dry Products',
    assignedStaff: 'Roshan Silva',
    productName: 'Fortune Cooking Oil 1L',
    sku: 'SKU-OIL',
    barcode: '890103099120',
    batchNumber: 'BATCH-2026-10-OL',
    expiryDate: '2027-08-15',
    storageLocation: 'Zone C · Bin C03',
    rackShelf: 'Rack C04 · Shelf 1',
    approvedQty: 30,
    pickedQty: 30,
    remainingQty: 0,
    status: 'Completed',
    progress: 100,
    fefoCompliant: true,
    packingSlipId: 'PSL-1046-A',
  },
]

const initialAdjustments: StockAdjustment[] = [
  {
    id: 'ADJ-WH-081',
    sku: 'SKU-M01',
    product: 'Rich Life Fresh Milk 1L',
    location: 'Zone D · Bin D01',
    recordedQty: 28,
    countedQty: 24,
    variance: -4,
    reason: 'Damaged goods',
    date: 'Today · 09:40 AM',
    reportedBy: 'Kapila Gamage',
    status: 'Pending Review',
  },
  {
    id: 'ADJ-WH-080',
    sku: 'SKU-R25',
    product: 'Keeri Samba Rice 5kg',
    location: 'Zone C · Bin C02',
    recordedQty: 250,
    countedQty: 280,
    variance: +30,
    reason: 'Cycle count discrepancy',
    date: 'Today · 08:15 AM',
    reportedBy: 'Nimal Perera',
    status: 'Approved',
  },
  {
    id: 'ADJ-WH-079',
    sku: 'SKU-OIL',
    product: 'Fortune Cooking Oil 1L',
    location: 'Zone C · Bin C03',
    recordedQty: 147,
    countedQty: 145,
    variance: -2,
    reason: 'Spillage',
    date: 'Yesterday · 17:00 PM',
    reportedBy: 'Sunil Fernando',
    status: 'Approved',
  },
  {
    id: 'ADJ-WH-078',
    sku: 'SKU-FLR',
    product: 'Wheat Flour 1kg',
    location: 'Zone C · Bin C08',
    recordedQty: 18,
    countedQty: 12,
    variance: -6,
    reason: 'Packaging tear',
    date: 'Yesterday · 13:20 PM',
    reportedBy: 'Roshan Silva',
    status: 'Recount Requested',
  },
]

const initialZones: StorageZone[] = [
  {
    id: 'zone-a',
    name: 'Zone A · Fruits & Vegetables',
    code: 'ZONE-A',
    category: 'Fresh Produce',
    emoji: '🍎',
    totalCapacity: 50,
    occupiedPallets: 41,
    capacityPercent: 82,
    temperature: '10°C to 12°C',
    aisles: 'Aisles A01 – A06',
    assignedStaff: 'Kapila Gamage',
    status: 'Near Capacity',
    description: 'Chilled ventilation zone for fresh produce, fruits, leafy greens and root vegetables.',
  },
  {
    id: 'zone-b',
    name: 'Zone B · Meat & Seafood',
    code: 'ZONE-B',
    category: 'Cold Storage',
    emoji: '🥩',
    totalCapacity: 40,
    occupiedPallets: 28,
    capacityPercent: 70,
    temperature: '0°C to 4°C',
    aisles: 'Aisles B01 – B04',
    assignedStaff: 'Gayan Sooriyabandara',
    status: 'Normal',
    description: 'Strict segregation cold storage for fresh poultry, meat and seafood.',
  },
  {
    id: 'zone-c',
    name: 'Zone C · Grocery & Dry Products',
    code: 'ZONE-C',
    category: 'Dry Storage',
    emoji: '🌾',
    totalCapacity: 120,
    occupiedPallets: 104,
    capacityPercent: 86,
    temperature: 'Ambient 22°C',
    aisles: 'Aisles C01 – C12',
    assignedStaff: 'Kapila Gamage',
    status: 'Near Capacity',
    description: 'Heavy-duty high-bay pallet racking for rice, flours, pulses, spices, sugars and cooking oils.',
  },
  {
    id: 'zone-d',
    name: 'Zone D · Dairy & Chilled Products',
    code: 'ZONE-D',
    category: 'Chilled Storage',
    emoji: '🥛',
    totalCapacity: 45,
    occupiedPallets: 32,
    capacityPercent: 71,
    temperature: '2°C to 6°C',
    aisles: 'Aisles D01 – D04',
    assignedStaff: 'Gayan Sooriyabandara',
    status: 'Normal',
    description: 'Fresh milk, yogurts, cheeses and butter pallets with continuous digital data-logging.',
  },
  {
    id: 'zone-e',
    name: 'Zone E · Frozen Products',
    code: 'ZONE-E',
    category: 'Freezer',
    emoji: '🧊',
    totalCapacity: 35,
    occupiedPallets: 32,
    capacityPercent: 91,
    temperature: '-18°C',
    aisles: 'Aisles E01 – E03',
    assignedStaff: 'Kapila Gamage',
    status: 'Critical',
    description: 'Blast freezer and deep cold holding for frozen fish, poultry, vegetables and ice creams.',
  },
  {
    id: 'zone-f',
    name: 'Zone F · Bakery & Prepared Food',
    code: 'ZONE-F',
    category: 'Bakery Storage',
    emoji: '🥖',
    totalCapacity: 30,
    occupiedPallets: 19,
    capacityPercent: 63,
    temperature: 'Ambient 20°C',
    aisles: 'Aisles F01 – F03',
    assignedStaff: 'Gayan Sooriyabandara',
    status: 'Normal',
    description: 'Artisan breads, pastries, prepared food ingredients and bakery packaging materials.',
  },
  {
    id: 'zone-g',
    name: 'Zone G · Beverages',
    code: 'ZONE-G',
    category: 'Dry / Chilled',
    emoji: '🧃',
    totalCapacity: 60,
    occupiedPallets: 42,
    capacityPercent: 70,
    temperature: 'Ambient 24°C',
    aisles: 'Aisles G01 – G06',
    assignedStaff: 'Kapila Gamage',
    status: 'Normal',
    description: 'Reinforced pallet racking for soft drinks, teas, coffees, juices and mineral water.',
  },
  {
    id: 'zone-h',
    name: 'Zone H · Personal Care & Health',
    code: 'ZONE-H',
    category: 'General Storage',
    emoji: '🧴',
    totalCapacity: 40,
    occupiedPallets: 22,
    capacityPercent: 55,
    temperature: 'Ambient 22°C',
    aisles: 'Aisles H01 – H04',
    assignedStaff: 'Gayan Sooriyabandara',
    status: 'Normal',
    description: 'Secure storage bay for toiletries, skincare, cosmetics, hygiene and health care goods.',
  },
  {
    id: 'zone-i',
    name: 'Zone I · Household Products',
    code: 'ZONE-I',
    category: 'General Storage',
    emoji: '🧼',
    totalCapacity: 50,
    occupiedPallets: 38,
    capacityPercent: 76,
    temperature: 'Well-ventilated Ambient',
    aisles: 'Aisles I01 – I05',
    assignedStaff: 'Kapila Gamage',
    status: 'Normal',
    description: 'Isolated storage floor for cleaning supplies, detergents, disinfectants and paper products.',
  },
  {
    id: 'zone-j',
    name: 'Zone J · Other Products',
    code: 'ZONE-J',
    category: 'General Storage',
    emoji: '📦',
    totalCapacity: 60,
    occupiedPallets: 46,
    capacityPercent: 77,
    temperature: 'Ambient 24°C',
    aisles: 'Aisles J01 – J06',
    assignedStaff: 'Gayan Sooriyabandara',
    status: 'Normal',
    description: 'General merchandise, seasonal goods, utility crates and miscellaneous retail stock.',
  },
]

const initialExceptions: WarehouseException[] = [
  {
    id: 'EXC-0912',
    sku: 'SKU-M01',
    product: 'Rich Life Fresh Milk 1L',
    zone: 'Zone D · Shelf D01',
    type: 'Packaging tear',
    severity: 'Medium',
    qty: 4,
    reportedDate: 'Today · 09:30 AM',
    reportedBy: 'Kapila Gamage',
    status: 'Open',
    notes: 'Carton corner punctured during pallet offloading.',
    actionRequired: 'Isolate in return bay and create credit debit memo for supplier.',
    source: 'Stored stock',
  },
  {
    id: 'EXC-0911',
    sku: 'SKU-APP',
    product: 'Royal Gala Apples (Box 5kg)',
    zone: 'Zone A · Bin A01',
    type: 'Expiry within 48h',
    severity: 'High',
    qty: 2,
    reportedDate: 'Today · 08:15 AM',
    reportedBy: 'Nuwan Kumara',
    status: 'Investigating',
    notes: '2 boxes showing softness. Immediate clearance suggested.',
    actionRequired: 'Apply 20% discount transfer to Moratuwa branch or write off to compost.',
  },
  {
    id: 'EXC-0910',
    sku: 'SKU-CHK',
    product: 'Freezer Fresh Whole Chicken',
    zone: 'Zone B · Chiller B1',
    type: 'Temperature break',
    severity: 'High',
    qty: 12,
    reportedDate: 'Yesterday · 16:45 PM',
    reportedBy: 'Samantha Fernando',
    status: 'Open',
    notes: 'Door seal left slightly ajar. Chiller temp recorded at +7°C.',
    actionRequired: 'Core temperature inspection required before dispatch clearance.',
  },
  {
    id: 'EXC-0909',
    sku: 'SKU-FLR',
    product: 'Wheat Flour 1kg',
    zone: 'Zone C · Bin C08',
    type: 'Damaged in transit',
    source: 'Supplier arrival',
    severity: 'Low',
    qty: 6,
    reportedDate: 'Yesterday · 11:20 AM',
    reportedBy: 'Roshan Silva',
    status: 'Resolved',
    notes: 'Bags torn on delivery pallet. Claim logged with Lanka Haulage.',
    actionRequired: 'Resolved. Full claim reimbursement credited.',
  },
]

const initialSopScorecards: ManagerSopScorecard[] = [
  {
    department: 'Vegetable & Fresh Foods',
    symbol: '🍎',
    score: '19',
    maxScore: '25',
    status: 'Needs attention',
    deductions: 9,
    restored: 3,
    zones: 'Zone A · Fruits & Vegetables\nZone D · Dairy & Chilled Products',
    keyFocus: 'Bulk-bin cleanliness, freshness and expiry checks.',
  },
  {
    department: 'Dry department',
    symbol: '🌾',
    score: '22',
    maxScore: '25',
    status: 'Improving',
    deductions: 5,
    restored: 2,
    zones: 'Zone C · Grocery & Dry Products\nZone G · Beverages\nZone H · Personal Care & Health\nZone I · Household Products\nZone J · Other Products',
    keyFocus: 'Date labels, pest checks and food/non-food separation.',
  },
  {
    department: 'Meat & Seafood',
    symbol: '🥩',
    score: '18',
    maxScore: '25',
    status: 'Critical findings',
    deductions: 7,
    restored: 0,
    zones: 'Zone B · Meat & Seafood\nZone E · Frozen Products',
    keyFocus: 'Raw-product segregation, leakage and freezer records.',
  },
  {
    department: 'Hot Kitchen',
    symbol: '🥐',
    score: '21',
    maxScore: '25',
    status: 'Needs action',
    deductions: 4,
    restored: 0,
    zones: 'Zone F · Bakery & Prepared Food',
    keyFocus: 'Preparation-area hygiene and completed shift checks.',
  },
]

const initialSopDeductions: ManagerSopDeduction[] = [
  {
    id: 'SOP-F-01',
    criterion: 'Expired produce in bulk bin (SOP-02 · Expiry control)',
    department: 'Vegetable & Fresh Foods',
    zone: 'Zone A · Fruits & Vegetables',
    marksDeducted: -5,
    status: 'Pending Action',
    assignedStaff: 'Kapila Gamage',
  },
  {
    id: 'SOP-F-02',
    criterion: 'Raw seafood leakage risk (SOP-05 · Safe separation)',
    department: 'Meat & Seafood',
    zone: 'Zone B · Meat & Seafood',
    marksDeducted: -4,
    status: 'Pending Action',
    assignedStaff: 'Samantha Fernando',
  },
  {
    id: 'SOP-F-03',
    criterion: 'Freezer -18°C temperature log record (SOP-06 · Freezer records)',
    department: 'Meat & Seafood',
    zone: 'Zone E · Frozen Products',
    marksDeducted: -3,
    status: 'Restoration Requested',
    assignedStaff: 'Sunil Fernando',
    evidenceNote: 'Digital datalogger recalibrated and morning/evening records signed.',
  },
  {
    id: 'SOP-F-04',
    criterion: 'Handwashing check not recorded (SOP-07 · Prep-area hygiene)',
    department: 'Hot Kitchen',
    zone: 'Zone F · Bakery & Prepared Food',
    marksDeducted: -4,
    status: 'Warning',
    assignedStaff: 'Mahesh Bandara',
  },
  {
    id: 'SOP-F-05',
    criterion: 'Date labels missing on bulk rice cartons (SOP-03 · Date identification)',
    department: 'Dry department',
    zone: 'Zone C · Grocery & Dry Products',
    marksDeducted: -3,
    status: 'Restoration Requested',
    assignedStaff: 'Roshan Silva',
    evidenceNote: '40 bulk cartons retagged with thermal expiry labels.',
  },
  {
    id: 'SOP-F-06',
    criterion: 'Chiller seal replacement & bin cleaning (SOP-01 · Bulk cleanliness & seal)',
    department: 'Vegetable & Fresh Foods',
    zone: 'Zone D · Dairy & Chilled Products',
    marksDeducted: -4,
    status: 'Verified & Restored',
    assignedStaff: 'Nuwan Kumara',
    evidenceNote: '+3 pts restored after chiller seal replacement and bulk bin sanitization.',
  },
  {
    id: 'SOP-F-07',
    criterion: 'Pallet spacing & pest trap audit (SOP-04 · Pest & non-food separation)',
    department: 'Dry department',
    zone: 'Zone I · Household Products',
    marksDeducted: -2,
    status: 'Verified & Restored',
    assignedStaff: 'Dileep Madushan',
    evidenceNote: '+2 pts restored after pallet spacing and chemical isolation audit.',
  },
]

const initialStaff: WarehouseStaffMember[] = [
  {
    id: 'STF-01',
    name: 'Kapila Gamage',
    role: 'Inventory Auditor',
    zone: 'Zone A & Zone D',
    shift: 'Day Shift',
    status: 'On Duty',
    phone: '071 892 4567',
    email: 'kapila.gamage@aurevix.com',
    completedTasks: 18,
  },
  {
    id: 'STF-02',
    name: 'Nuwan Kumara',
    role: 'Quality Checker',
    zone: 'Zone A Produce',
    shift: 'Day Shift',
    status: 'On Duty',
    phone: '077 445 1192',
    email: 'nuwan.k@aurevix.com',
    completedTasks: 14,
  },
  {
    id: 'STF-03',
    name: 'Samantha Fernando',
    role: 'Forklift Operator',
    zone: 'Zone B Meat Coldroom',
    shift: 'Day Shift',
    status: 'On Duty',
    phone: '078 123 9988',
    email: 'samantha.f@aurevix.com',
    completedTasks: 22,
  },
  {
    id: 'STF-04',
    name: 'Roshan Silva',
    role: 'Inbound Receiver',
    zone: 'Zone C Dry High-Bay',
    shift: 'Day Shift',
    status: 'Break',
    phone: '076 990 4123',
    email: 'roshan.s@aurevix.com',
    completedTasks: 16,
  },
  {
    id: 'STF-05',
    name: 'Sunil Fernando',
    role: 'Inventory Auditor',
    zone: 'Zone E Deep Cold',
    shift: 'Night Shift',
    status: 'Off Duty',
    phone: '071 332 7711',
    email: 'sunil.f@aurevix.com',
    completedTasks: 19,
  },
  {
    id: 'STF-06',
    name: 'Chaminda Perera',
    role: 'Dispatch Coordinator',
    zone: 'Zone J · Other Products',
    shift: 'Day Shift',
    status: 'On Duty',
    phone: '072 884 1029',
    email: 'chaminda.p@aurevix.com',
    completedTasks: 27,
  },
]

const initialLogs: WarehouseAuditLog[] = [
  {
    id: 'LOG-8812',
    timestamp: 'Today · 09:42 AM',
    type: 'Receipt',
    reference: 'PO-2901 · Lanka Foods',
    detail: 'Received 80 cartons of Keeri Samba Rice (SKU-R25). Putaway completed in Bin C02.',
    actor: 'Kapila Gamage',
    location: 'Zone C · Bin C02',
  },
  {
    id: 'LOG-8811',
    timestamp: 'Today · 09:15 AM',
    type: 'Dispatch',
    reference: 'BREQ-1048 · Moratuwa Branch',
    detail: 'Branch replenishment request submitted for 95 units. Awaiting manager approval.',
    actor: 'Sandeepa Dilmina',
    location: 'Dispatch Bay 02',
  },
  {
    id: 'LOG-8810',
    timestamp: 'Today · 08:30 AM',
    type: 'Adjustment',
    reference: 'ADJ-WH-081 · Rich Life Milk',
    detail: 'Count adjustment entered: 4 damaged bottles removed from inventory.',
    actor: 'Kapila Gamage',
    location: 'Zone D · Bin D01',
  },
  {
    id: 'LOG-8809',
    timestamp: 'Today · 07:45 AM',
    type: 'Relocation',
    reference: 'REL-099 · Prima Flour',
    detail: 'Moved 20 cartons from Overflow Floor to Rack C08 to optimize aisle clearance.',
    actor: 'Roshan Silva',
    location: 'Zone C · Rack 05',
  },
  {
    id: 'LOG-8808',
    timestamp: 'Yesterday · 16:30 PM',
    type: 'Exception',
    reference: 'EXC-0910 · Fresh Chicken',
    detail: 'Chiller door seal breach flagged. Core temperature verification task created.',
    actor: 'Samantha Fernando',
    location: 'Zone B · Chiller B1',
  },
]

const initialNotifications: WarehouseNotification[] = [
  {
    id: 'wnot-01',
    title: 'Urgent Dispatch Required',
    detail: 'Moratuwa Branch requested 95 replenishment units before the 11:30 AM morning truck.',
    time: '15 min ago',
    tone: 'red',
    read: false,
    page: 'requests',
  },
  {
    id: 'wnot-02',
    title: 'Stock Discrepancy Flagged',
    detail: 'Kapila Gamage entered -4 units adjustment on Fresh Milk in Zone D (Bin D01).',
    time: '45 min ago',
    tone: 'amber',
    read: false,
    page: 'adjustments',
  },
  {
    id: 'wnot-03',
    title: 'Zone E Deep Cold Warning',
    detail: 'Zone E occupied capacity reached 91%. Relocate incoming frozen arrivals to Reefer Bay 2.',
    time: '2 hours ago',
    tone: 'blue',
    read: false,
    page: 'locations',
  },
  {
    id: 'wnot-04',
    title: 'Purchase Order Delivered',
    detail: 'Supplier DEL-202 from Lanka Dairy arrived at Receiving Bay J-01. 120 units verified.',
    time: '3 hours ago',
    tone: 'green',
    read: true,
    page: 'inventory',
  },
]

const initialConversations: WarehouseConversation[] = [
  {
    id: 'sandeepa',
    name: 'Sandeepa Dilmina',
    username: '@sandeepa.dilmina',
    role: 'Branch Manager · Moratuwa',
    initials: 'SD',
    snippet: 'Hi Sahiru, please approve BREQ-1048 for Moratuwa before 11:30.',
    online: true,
    messages: [
      {
        id: 1,
        from: 'them',
        text: 'Good morning Sahiru! We submitted an urgent replenishment request BREQ-1048.',
        time: '09:16 AM',
      },
      {
        id: 2,
        from: 'them',
        text: 'Our weekend rice and fresh milk reserves are running extremely low.',
        time: '09:17 AM',
      },
      {
        id: 3,
        from: 'me',
        text: 'Noted Sandeepa. Checking warehouse stock balance now.',
        time: '09:20 AM',
      },
      {
        id: 4,
        from: 'them',
        text: 'Thanks! The dispatch truck will reach your central bay by 11:00 AM.',
        time: '09:22 AM',
      },
    ],
  },
  {
    id: 'kapila',
    name: 'Kapila Gamage',
    username: '@kapila.gamage',
    role: 'Warehouse Staff · Shift Lead',
    initials: 'KG',
    snippet: 'Morning stock scans completed for Bay 2. 4 milk bottles isolated.',
    online: true,
    messages: [
      {
        id: 1,
        from: 'them',
        text: 'Boss, we completed the morning inbound scan for PO-2901.',
        time: '08:45 AM',
      },
      {
        id: 2,
        from: 'them',
        text: '4 bottles of Rich Life Fresh Milk had damaged packaging during offload. I submitted ADJ-WH-081.',
        time: '08:50 AM',
      },
      {
        id: 3,
        from: 'me',
        text: 'Good catch. Make sure they stay in the quarantine cage until credit memo is generated.',
        time: '09:02 AM',
      },
    ],
  },
  {
    id: 'nethmi',
    name: 'Nethmi Perera',
    username: '@nethmi.admin',
    role: 'Central Operations Admin',
    initials: 'NP',
    snippet: 'Central audit completed. SOP Score is 80/100.',
    online: false,
    messages: [
      {
        id: 1,
        from: 'them',
        text: 'Central warehouse audit scores for SOP-WH-019 are published.',
        time: 'Yesterday',
      },
      {
        id: 2,
        from: 'them',
        text: 'Review the 2 restored actions and approve staff containment evidence.',
        time: 'Yesterday',
      },
    ],
  },
]

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw !== null) {
      return JSON.parse(raw) as T
    }
  } catch {
    /* fallback */
  }
  return fallback
}

import { WarehouseContext } from './warehouseStore'

/* ========================================================
   STORE INTERFACE
   ======================================================== */

// Demo commands complete synchronously. Real commands return false on rejection
// so a dialog can retain its draft and suppress success feedback.
type CommandResult = void | Promise<boolean>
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
  locationStaff?: { username: string; displayName: string }[]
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
  regularPurchases?: RegularPurchaseScheduleApi[]
  expiryRules?: ProductExpiryRuleApi[]
  exceptionDispositions?: ExceptionDispositionApi[]
  adjustmentHistory?: StockAdjustmentHistoryApi[]
  exceptionDecisionHistory?: ExceptionDecisionHistoryApi[]
  approvedRequestHistory?: ApprovedRequestHistoryApi[]
  completedDispatchHistory?: CompletedDispatchHistoryApi[]
  homePriorities?: WarehouseHomePriorityApi[]
  homeSupportingMetrics?: WarehouseHomeSupportingMetricsApi
  homeKpiCards?: WarehouseHomeKpiCardApi[]
  inventoryOperations?: WarehouseInventoryOperationApi[]
  staffDutySchedules?: StaffDutyScheduleApi[]
  staffCounts?: StaffSummaryCountsApi | null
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
  createZoneWithLocations?: (input: CreateZoneWithLocationsInput) => Promise<void>
  updateShelfLocation: (id: string, input: { status: 'Occupied' | 'Available' | 'Unavailable / Maintenance'; assignedStaff: string; version: number }) => Promise<void>
  createStaffTask: (input: { title: string; detail: string; tone?: 'blue' | 'amber' | 'green' | 'red'; referenceCode?: string }) => Promise<void>
  createRelocationTask: (input: { sku: string; destLocationCode: string; qty: number; assignedStaff: string; title?: string; priorityTone?: 'blue' | 'amber' }) => Promise<void>
  createManagerInstruction: (input: { title: string; product: string; detail: string; tag?: string; actionLabel?: string; tone?: 'blue' | 'amber' | 'red'; note?: string }) => Promise<void>
  updateProfile: (draft: WarehouseManagerProfile) => Promise<void> | void
  updatePreferences: (prefs: { themePreference?: 'light' | 'dark'; notificationsEnabled?: boolean }) => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  approveBranchRequest: (requestId: string, assignedStaff?: string) => CommandResult
  rejectBranchRequest: (requestId: string, reason: string) => CommandResult
  adjustBranchRequestQuantity: (
    requestId: string,
    items: { sku: string; quantity: number }[],
    reason: string,
    note?: string
  ) => CommandResult
  createStockAdjustment: (adj: Omit<StockAdjustment, 'id' | 'date' | 'status'>) => CommandResult
  approveStockAdjustment: (adjId: string) => CommandResult
  rejectStockAdjustment: (adjId: string) => CommandResult
  resolveException: (excId: string, resolutionNotes: string) => CommandResult
  approveException?: (excId: string, note?: string) => CommandResult
  rejectException?: (excId: string, note?: string) => CommandResult
  writeOffExpiredException?: (payload: {
    sku: string
    qty: number
    expiryDate?: string
    reason?: string
    source?: string
    note?: string
    reject?: boolean
    deferRemovalToExceptionsRegister?: boolean
  }) => CommandResult
  addExceptionNote: (excId: string, note: string, status?: string, actionRequired?: string) => CommandResult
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
  holdDispatchTask?: (taskId: string, reason?: string) => CommandResult
  rejectDispatchTask?: (taskId: string, reason?: string) => CommandResult
  completeFulfillmentTask: (taskId: string) => CommandResult
  fetchReports: (params: { period?: string; reportType?: string; category?: string }) => Promise<WarehouseReportsApi | null>
  createReplenishmentRequest: (payload: { items: string; quantities: string; purchasingOfficer?: string; notes?: string }) => Promise<void>
  createRegularPurchase?: (payload: UpsertRegularPurchaseInput) => Promise<void>
  updateRegularPurchase?: (scheduleCode: string, payload: UpsertRegularPurchaseInput) => Promise<void>
  deleteRegularPurchase?: (scheduleCode: string) => Promise<void>
  receiveInboundGoods: (payload: { linkedReference: string; supplierName: string; notes?: string; lines: { sku: string; productName: string; orderedQty: number; receivedQty: number; batchNumber?: string }[] }) => Promise<void>
  createKpiRevisionRequest: (payload: { kpiCode: string; kpiName: string; currentTarget: number; requestedTarget: number; reason: string }) => Promise<void>
  createSupplyAdjustment: (payload: { product: string; currentQty?: string; requestedQty: string; deliveryFrequency?: string; effectiveDate?: string; reason: string }) => Promise<void>
  initializeSopAudit: () => Promise<void>
  requestSopFollowUp: () => Promise<void>
  saveProductExpiryRule?: (sku: string, thresholdDays: number) => Promise<void>
  createExceptionDisposition?: (input: CreateExceptionDispositionInput) => Promise<void>
  saveStaffDutySchedule?: (username: string, input: UpdateStaffDutyScheduleInput) => Promise<void>
  updateReorderLevel?: (sku: string, reorderLevel: number, version?: number) => Promise<void>
  fetchStockHistory?: (sku: string) => Promise<WarehouseStockEntryApi[]>
}


function nextDemoCode(
  prefix: string,
  existingCodes: (string | undefined)[],
  startNumber: number,
  padDigits: number
): string {
  const used = new Set<string>()
  let maxNum = startNumber - 1
  for (const raw of existingCodes) {
    if (!raw) continue
    const code = raw.trim()
    used.add(code.toUpperCase())
    if (!code.toUpperCase().startsWith(prefix.toUpperCase())) continue
    const suffix = code.slice(prefix.length)
    if (/^\d+$/.test(suffix)) {
      const parsed = Number(suffix)
      if (parsed > maxNum) maxNum = parsed
    }
  }
  let candidateNum = maxNum + 1
  let candidate: string
  do {
    candidate = `${prefix}${String(candidateNum).padStart(padDigits, '0')}`
    candidateNum++
  } while (used.has(candidate.toUpperCase()))
  return candidate
}

const STANDARD_DEMO_STAFF = ['Kapila Gamage', 'Gayan Sooriyabandara'] as const

const DEMO_ZONE_CONFIGS = [
  { code: 'ZONE-A', name: 'Zone A', category: 'Fruits & Vegetables', staff: STANDARD_DEMO_STAFF },
  { code: 'ZONE-B', name: 'Zone B', category: 'Meat & Seafood', staff: STANDARD_DEMO_STAFF },
  { code: 'ZONE-C', name: 'Zone C', category: 'Grocery & Dry Products', staff: STANDARD_DEMO_STAFF },
  { code: 'ZONE-D', name: 'Zone D', category: 'Dairy & Chilled Products', staff: STANDARD_DEMO_STAFF },
  { code: 'ZONE-E', name: 'Zone E', category: 'Frozen Products', staff: STANDARD_DEMO_STAFF },
  { code: 'ZONE-F', name: 'Zone F', category: 'Bakery & Prepared Food', staff: STANDARD_DEMO_STAFF },
  { code: 'ZONE-G', name: 'Zone G', category: 'Beverages', staff: STANDARD_DEMO_STAFF },
  { code: 'ZONE-H', name: 'Zone H', category: 'Personal Care & Health', staff: STANDARD_DEMO_STAFF },
  { code: 'ZONE-I', name: 'Zone I', category: 'Household Products', staff: STANDARD_DEMO_STAFF },
  { code: 'ZONE-J', name: 'Zone J', category: 'Other Products', staff: STANDARD_DEMO_STAFF },
] as const

const BASELINE_DEMO_SHELF_OVERRIDES: Record<string, Partial<WarehouseShelfRow>> = {
  'A-R01-S01': { product: 'Fresh Red Tomatoes (1kg Crate) · 60 units', productName: 'Fresh Red Tomatoes (1kg Crate)', productQty: 60, productSku: 'SKU-FV-001', sku: 'SKU-FV-001', status: 'Occupied', staff: 'Kapila Gamage' },
  'A-R02-S01': { product: 'Crisp Royal Gala Apples (Box 5kg) · 8 units', productName: 'Crisp Royal Gala Apples (Box 5kg)', productQty: 8, productSku: 'SKU-APP', sku: 'SKU-APP', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'A-R03-S01': { product: 'Ambul Banana Bundles (2kg) · 42 units', productName: 'Ambul Banana Bundles (2kg)', productQty: 42, productSku: 'SKU-FV-002', sku: 'SKU-FV-002', status: 'Occupied', staff: 'Kapila Gamage' },
  'B-R01-S02': { product: 'Freezer Fresh Whole Chicken 1kg · 65 units', productName: 'Freezer Fresh Whole Chicken 1kg', productQty: 65, productSku: 'SKU-CHK', sku: 'SKU-CHK', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'B-R02-S01': { product: 'Fresh Yellowfin Tuna Cuts 500g · 30 units', productName: 'Fresh Yellowfin Tuna Cuts 500g', productQty: 30, productSku: 'SKU-MS-002', sku: 'SKU-MS-002', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'C-R01-S02': { product: 'White Sugar 1kg Pack · 18 units', productName: 'White Sugar 1kg Pack', productQty: 18, productSku: 'SKU-SUG', sku: 'SKU-SUG', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'C-R02-S03': { product: 'Fortune Cooking Oil 1L Bottle · 145 units', productName: 'Fortune Cooking Oil 1L Bottle', productQty: 145, productSku: 'SKU-OIL', sku: 'SKU-OIL', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'C-R04-S02': { product: 'Keeri Samba Rice 5kg · 280 units', productName: 'Keeri Samba Rice 5kg', productQty: 280, productSku: 'SKU-R25', sku: 'SKU-R25', status: 'Occupied', staff: 'Kapila Gamage' },
  'C-R05-S01': { product: 'Prima Superior Wheat Flour 1kg · 12 units', productName: 'Prima Superior Wheat Flour 1kg', productQty: 12, productSku: 'SKU-FLR', sku: 'SKU-FLR', status: 'Occupied', staff: 'Kapila Gamage' },
  'C-R06-S01': { product: 'Mysuru Red Lentils (Dhal) 1kg · 95 units', productName: 'Mysuru Red Lentils (Dhal) 1kg', productQty: 95, productSku: 'SKU-GR-005', sku: 'SKU-GR-005', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'D-R01-S02': { product: 'Highland Salted Butter 200g · 52 units', productName: 'Highland Salted Butter 200g', productQty: 52, productSku: 'SKU-DC-002', sku: 'SKU-DC-002', status: 'Occupied', staff: 'Kapila Gamage' },
  'D-R02-S01': { product: 'Rich Life Fresh Milk 1L · 24 units', productName: 'Rich Life Fresh Milk 1L', productQty: 24, productSku: 'SKU-M01', sku: 'SKU-M01', status: 'Occupied', staff: 'Kapila Gamage' },
  'D-R03-S01': { product: 'Kotmale Set Yoghurt 90g (6-Pack) · 74 units', productName: 'Kotmale Set Yoghurt 90g (6-Pack)', productQty: 74, productSku: 'SKU-DC-003', sku: 'SKU-DC-003', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'E-R01-S02': { product: 'Ocean Fresh Sailfish Slices 500g · 35 units', productName: 'Ocean Fresh Sailfish Slices 500g', productQty: 35, productSku: 'SKU-FSH', sku: 'SKU-FSH', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'E-R02-S01': { product: 'Elephant House Vanilla Ice Cream 1L · 48 units', productName: 'Elephant House Vanilla Ice Cream 1L', productQty: 48, productSku: 'SKU-FZ-002', sku: 'SKU-FZ-002', status: 'Occupied', staff: 'Kapila Gamage' },
  'F-R01-S01': { product: 'Whole Wheat Sandwich Loaf 450g · 28 units', productName: 'Whole Wheat Sandwich Loaf 450g', productQty: 28, productSku: 'SKU-BK-001', sku: 'SKU-BK-001', status: 'Occupied', staff: 'Kapila Gamage' },
  'F-R02-S01': { product: 'Roast Chicken Kottu Meal Pack 400g · 19 units', productName: 'Roast Chicken Kottu Meal Pack 400g', productQty: 19, productSku: 'SKU-BK-002', sku: 'SKU-BK-002', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'G-R01-S02': { product: 'Milo Activ-Go UHT Pack 180ml (12s) · 110 units', productName: 'Milo Activ-Go UHT Pack 180ml (12s)', productQty: 110, productSku: 'SKU-BV-002', sku: 'SKU-BV-002', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'G-R03-S01': { product: 'Zesta Premium BOPF Tea 200g · 94 units', productName: 'Zesta Premium BOPF Tea 200g', productQty: 94, productSku: 'SKU-TEA', sku: 'SKU-TEA', status: 'Occupied', staff: 'Kapila Gamage' },
  'H-R01-S03': { product: 'Panadol Paracetamol 500mg (Box) · 120 units', productName: 'Panadol Paracetamol 500mg (Box)', productQty: 120, productSku: 'SKU-MD-003', sku: 'SKU-MD-003', status: 'Occupied', staff: 'Kapila Gamage' },
  'H-R02-S01': { product: 'Signal Herbal Toothpaste 160g · 86 units', productName: 'Signal Herbal Toothpaste 160g', productQty: 86, productSku: 'SKU-PC-002', sku: 'SKU-PC-002', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'I-R02-S03': { product: 'Flora Quilted Paper Towels (2-Roll) · 48 units', productName: 'Flora Quilted Paper Towels (2-Roll)', productQty: 48, productSku: 'SKU-OG-008', sku: 'SKU-OG-008', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
  'I-R04-S02': { product: 'Sunlight Detergent Powder 1kg · 210 units', productName: 'Sunlight Detergent Powder 1kg', productQty: 210, productSku: 'SKU-DET', sku: 'SKU-DET', status: 'Occupied', staff: 'Kapila Gamage' },
  'J-R01-S01': { product: 'Heavy-Duty Storage Crates 40L · 20 units', productName: 'Heavy-Duty Storage Crates 40L', productQty: 20, productSku: 'SKU-OP-001', sku: 'SKU-OP-001', status: 'Occupied', staff: 'Kapila Gamage' },
  'J-R02-S01': { product: 'Energizer AA Alkaline Batteries (4-Pack) · 64 units', productName: 'Energizer AA Alkaline Batteries (4-Pack)', productQty: 64, productSku: 'SKU-OP-002', sku: 'SKU-OP-002', status: 'Occupied', staff: 'Gayan Sooriyabandara' },
}

function buildStandardDemoShelfRows(): WarehouseShelfRow[] {
  const rows: WarehouseShelfRow[] = []
  for (const cfg of DEMO_ZONE_CONFIGS) {
    const letter = cfg.code.replace('ZONE-', '')
    for (let rackNum = 1; rackNum <= 7; rackNum++) {
      for (let shelfNum = 1; shelfNum <= 3; shelfNum++) {
        const slot = (rackNum - 1) * 3 + shelfNum
        const rack = String(rackNum).padStart(2, '0')
        const shelf = String(shelfNum).padStart(2, '0')
        const locationCode = `${letter}-R${rack}-S${shelf}`
        const bin = `Bin ${letter}${String(slot).padStart(2, '0')}`
        const override = BASELINE_DEMO_SHELF_OVERRIDES[locationCode]
        rows.push({
          id: locationCode,
          locationCode,
          zoneCode: cfg.code,
          zoneName: cfg.name,
          zoneCategory: cfg.category,
          rack,
          shelf,
          bin,
          product: override?.product ?? 'No stock assigned',
          sku: override?.sku ?? '0 stock · usable shelf',
          status: override?.status ?? 'Available',
          staff: override?.staff ?? cfg.staff[(slot - 1) % cfg.staff.length],
          productName: override?.productName,
          productSku: override?.productSku,
          productQty: override?.productQty ?? 0,
        })
      }
    }
  }
  return rows
}

function ensureDemoShelfGrid(stored: WarehouseShelfRow[]): WarehouseShelfRow[] {
  const baseline = buildStandardDemoShelfRows()
  const normalizeStaff = (staff: string, index: number) =>
    STANDARD_DEMO_STAFF.includes(staff as (typeof STANDARD_DEMO_STAFF)[number])
      ? staff
      : STANDARD_DEMO_STAFF[index % STANDARD_DEMO_STAFF.length]

  if (stored.length >= 210) {
    return stored.map((row, idx) => ({
      ...row,
      staff: normalizeStaff(row.staff, idx),
    }))
  }
  const byCode = new Map(stored.map((r) => [r.locationCode.toUpperCase(), r]))
  const merged = baseline.map((row, idx) => {
    const prev = byCode.get(row.locationCode.toUpperCase())
    return prev ? { ...row, ...prev, staff: normalizeStaff(prev.staff, idx) } : row
  })
  const baselineSet = new Set(baseline.map((b) => b.locationCode.toUpperCase()))
  for (const extra of stored) {
    if (!baselineSet.has(extra.locationCode.toUpperCase()) && !/-S(?:0[4-9]|1[0-9])$/.test(extra.locationCode)) {
      merged.push({ ...extra, staff: normalizeStaff(extra.staff, merged.length) })
    }
  }
  return merged
}

function syncDemoShelfRows(
  shelves: WarehouseShelfRow[],
  syncedRecords: DemoScannedProductSyncRecord[]
): WarehouseShelfRow[] {
  if (!syncedRecords.length) return shelves
  const next = shelves.map((s) => ({ ...s }))
  for (const rec of syncedRecords) {
    const targetIdx = next.findIndex(
      (s) =>
        (s.zoneCode === rec.zoneCode &&
          (s.locationCode.toLowerCase() === rec.bin.toLowerCase() ||
            (s.bin ?? '').toLowerCase() === rec.bin.toLowerCase())) ||
        s.productSku?.toUpperCase() === rec.sku.trim().toUpperCase() ||
        s.sku.toUpperCase() === rec.sku.trim().toUpperCase()
    )
    if (targetIdx >= 0) {
      const target = next[targetIdx]
      next[targetIdx] = {
        ...target,
        productName: rec.name,
        productSku: rec.sku.trim().toUpperCase(),
        productQty: rec.stockQty,
        product: `${rec.name} · ${rec.stockQty} units`,
        sku: rec.sku.trim().toUpperCase(),
        status: rec.stockQty > 0 ? 'Occupied' : 'Available',
        assignedAtUtc: rec.updatedAt,
        expiryDate: rec.expiryDate,
        unitPrice: `LKR ${rec.unitPriceLkr.toLocaleString()}`,
        supplier: rec.manufacturer,
        barcode: rec.barcode,
      }
    }
  }
  return next
}

const initialShelfRows: WarehouseShelfRow[] = buildStandardDemoShelfRows()

function mergeSyncedDemoProducts(
  baseList: WarehouseProduct[],
  syncedRecords: DemoScannedProductSyncRecord[]
): WarehouseProduct[] {
  if (!syncedRecords.length) return baseList
  const next = [...baseList]
  const ordered = [...syncedRecords].sort(
    (a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
  )
  for (const rec of ordered) {
    const skuUpper = rec.sku.trim().toUpperCase()
    const computedStatus: WarehouseProduct['status'] =
      rec.stockQty <= 0 ? 'Out of Stock' : rec.stockQty <= rec.reorderLevel ? 'Low Stock' : 'In Stock'
    const mapped: WarehouseProduct = {
      sku: skuUpper,
      name: rec.name,
      category: rec.category,
      zone: rec.zoneName,
      rack: rec.rack,
      bin: rec.bin,
      stock: rec.stockQty,
      reorder: rec.reorderLevel,
      batch: rec.batchNumber,
      expiry: rec.expiryDate,
      unitPrice: `LKR ${rec.unitPriceLkr.toLocaleString()}`,
      status: computedStatus,
      barcode: rec.barcode,
      brandName: rec.brandName,
      manufacturer: rec.manufacturer,
      netWeight: rec.netWeight,
      variant: rec.variant,
      countryOfRegistration: rec.countryOfRegistration,
      department: rec.department,
      unitPriceLkr: rec.unitPriceLkr,
      addedAt: rec.updatedAt,
    }
    const existingIdx = next.findIndex((p) => p.sku.toUpperCase() === skuUpper)
    if (existingIdx >= 0) {
      const merged = { ...next[existingIdx], ...mapped }
      next.splice(existingIdx, 1)
      next.unshift(merged)
    } else {
      next.unshift(mapped)
    }
  }
  return next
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
  const [profile, setProfile] = useState<WarehouseManagerProfile>(() => loadStorage(prefix + 'profile', initialProfile))
  const [products, setProducts] = useState<WarehouseProduct[]>(() =>
    mergeSyncedDemoProducts(loadStorage(prefix + 'products', initialProducts), loadDemoScannedInventorySync())
  )
  const [requests, setRequests] = useState<BranchRequest[]>(() =>
    loadStorage(prefix + 'requests', initialRequests)
  )
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>(() =>
    loadStorage(prefix + 'adjustments', initialAdjustments)
  )
  const [zones, setZones] = useState<StorageZone[]>(() => (initialZones))
  const [shelfLocations, setShelfLocations] = useState<WarehouseShelfRow[]>(() =>
    syncDemoShelfRows(ensureDemoShelfGrid(loadStorage(prefix + 'shelves', initialShelfRows)), loadDemoScannedInventorySync())
  )
  const [exceptions, setExceptions] = useState<WarehouseException[]>(() =>
    loadStorage(prefix + 'exceptions', initialExceptions)
  )
  const [sopScorecards] = useState<ManagerSopScorecard[]>(() => (initialSopScorecards))
  const [sopDeductions, setSopDeductions] = useState<ManagerSopDeduction[]>(() =>
    loadStorage(prefix + 'sop-deductions', initialSopDeductions)
  )
  const [staff] = useState<WarehouseStaffMember[]>(() => (initialStaff))
  const [staffDutySchedules, setStaffDutySchedules] = useState<StaffDutyScheduleApi[]>(() =>
    initialStaff.map((member) => ({
      staffId: member.id,
      username: (member.username || member.id).toLowerCase(),
      name: member.name,
      role: member.role,
      workingHours: member.shift === 'Night Shift' ? '08:00 PM - 05:00 AM' : '08:00 AM - 05:00 PM',
      workDaysPerWeek: 5,
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      assignedDuties: [
        `${member.zone} oversight`,
        `${member.role} operations`,
      ],
      liveDuties: [
        { sourcePage: 'Storage Locations', summary: `${member.zone} · Active`, status: member.status },
      ],
      updatedBy: 'System',
      updatedAtUtc: null,
      version: 1,
    }))
  )
  const [logs, setLogs] = useState<WarehouseAuditLog[]>(() =>
    loadStorage(prefix + 'logs', initialLogs)
  )
  const [notifications, setNotifications] = useState<WarehouseNotification[]>(() => {
    const loaded = loadStorage(prefix + 'notifications', initialNotifications)
    const unread = loaded.filter((n: WarehouseNotification) => !n.read).length
    if (unread < 3) {
      return initialNotifications.map((n, i) => (i < 3 ? { ...n, read: false } : n))
    }
    return loaded
  })
  const [conversations, setConversations] = useState<WarehouseConversation[]>(() =>
    loadStorage(prefix + 'conversations', initialConversations)
  )
  const [pickingTasks, setPickingTasks] = useState<PickingTask[]>(() =>
    loadStorage(prefix + 'picking-tasks', initialPickingTasks)
  )
  const [replenishments, setReplenishments] = useState<ReplenishmentRequestApi[]>([])
  const [goodsReceipts, setGoodsReceipts] = useState<GoodsReceiptApi[]>([])
  const [inboundPurchaseOrders] = useState<InboundPurchaseOrderApi[]>([])
  const [kpiRevisionRequests, setKpiRevisionRequests] = useState<KpiRevisionRequestApi[]>([])
  const [supplyAdjustments, setSupplyAdjustments] = useState<SupplyAdjustmentRequestApi[]>([])
  const [regularPurchases, setRegularPurchases] = useState<RegularPurchaseScheduleApi[]>([
    {
      id: 'REG-101',
      itemSku: 'SKU-YGT',
      itemName: 'Kotmale Set Yoghurt 80ml (8-pack)',
      quantity: 80,
      unit: 'packs',
      frequencyDays: 2,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-23',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Chilled dairy shelf replenishment every 2 days.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-102',
      itemSku: 'SKU-KLK',
      itemName: 'Highland Kalkiri Flavoured Milk 180ml',
      quantity: 120,
      unit: 'units',
      frequencyDays: 3,
      lastDeliveryStatus: 'Pending Delivery',
      lastDeliveryDate: '2026-12-22',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'In Progress',
      notes: 'High-demand kalkiri allocation for beverage and chilled bay.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-103',
      itemSku: 'SKU-WTL',
      itemName: 'Ceylon Classic Watalappan 500g',
      quantity: 45,
      unit: 'units',
      frequencyDays: 5,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-21',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Chilled Sri Lankan dessert tub schedule.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-104',
      itemSku: 'SKU-CAR',
      itemName: 'Fresh Organic Carrots 1kg',
      quantity: 90,
      unit: 'kg',
      frequencyDays: 2,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-23',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Upcountry fresh produce morning crate dispatch.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-105',
      itemSku: 'SKU-TOM',
      itemName: 'Upcountry Red Tomatoes 1kg',
      quantity: 85,
      unit: 'kg',
      frequencyDays: 2,
      lastDeliveryStatus: 'Pending Delivery',
      lastDeliveryDate: '2026-12-22',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'In Progress',
      notes: 'Frequent fresh vegetable intake for Zone A bins.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-106',
      itemSku: 'SKU-APP',
      itemName: 'Crisp Royal Gala Apples (Box 5kg)',
      quantity: 35,
      unit: 'boxes',
      frequencyDays: 4,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-21',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Cold-chain fresh fruit allocation for Zone A.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-107',
      itemSku: 'SKU-M01',
      itemName: 'Rich Life Fresh Milk 1L',
      quantity: 120,
      unit: 'L',
      frequencyDays: 3,
      lastDeliveryStatus: 'Pending Delivery',
      lastDeliveryDate: '2026-12-22',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'In Progress',
      notes: 'Chilled morning van delivery to Zone D.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-108',
      itemSku: 'SKU-BTR',
      itemName: 'Highland Salted Butter 200g',
      quantity: 60,
      unit: 'packs',
      frequencyDays: 7,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-19',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Weekly chilled butter stock cycle.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-109',
      itemSku: 'SKU-EGG',
      itemName: 'Fresh Farm Brown Eggs (10-pack)',
      quantity: 110,
      unit: 'packs',
      frequencyDays: 3,
      lastDeliveryStatus: 'Delayed',
      lastDeliveryDate: '2026-12-21',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Sent to Purchasing',
      notes: 'Supplier farm transport delayed — prioritize morning drop.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-110',
      itemSku: 'SKU-R25',
      itemName: 'Keeri Samba Rice 5kg',
      quantity: 150,
      unit: 'kg',
      frequencyDays: 7,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-18',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Weekly central grain allocation.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-111',
      itemSku: 'SKU-SUG',
      itemName: 'White Sugar 1kg Pack',
      quantity: 100,
      unit: 'kg',
      frequencyDays: 14,
      lastDeliveryStatus: 'Not Arrived',
      lastDeliveryDate: '2026-12-20',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Sent to Purchasing',
      notes: 'Previous batch missed scheduled slot — follow up with Purchasing.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-112',
      itemSku: 'SKU-FLR',
      itemName: 'Prima Superior Wheat Flour 1kg',
      quantity: 140,
      unit: 'kg',
      frequencyDays: 10,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-17',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Dry staple & bakery flour replenishment.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-113',
      itemSku: 'SKU-OIL',
      itemName: 'Fortune Cooking Oil 1L Bottle',
      quantity: 95,
      unit: 'bottles',
      frequencyDays: 14,
      lastDeliveryStatus: 'Scheduled',
      lastDeliveryDate: '',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Sent to Purchasing',
      notes: 'Bi-weekly edible oil pallet order.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-114',
      itemSku: 'SKU-DHL',
      itemName: 'Red Split Dhal (Mysore) 1kg',
      quantity: 125,
      unit: 'kg',
      frequencyDays: 10,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-18',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'High-turnover dry pulses replenishment.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-115',
      itemSku: 'SKU-CHK',
      itemName: 'Freezer Fresh Whole Chicken 1kg',
      quantity: 75,
      unit: 'kg',
      frequencyDays: 3,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-22',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Chilled poultry cold-truck intake for Zone B.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-116',
      itemSku: 'SKU-PRW',
      itemName: 'Fresh Jumbo Prawns 500g',
      quantity: 40,
      unit: 'packs',
      frequencyDays: 4,
      lastDeliveryStatus: 'Pending Delivery',
      lastDeliveryDate: '2026-12-21',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'In Progress',
      notes: 'Coastal seafood supplier lot for Zone B.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-117',
      itemSku: 'SKU-FSH',
      itemName: 'Ocean Fresh Sailfish Slices 500g',
      quantity: 55,
      unit: 'kg',
      frequencyDays: 5,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-20',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Blast-frozen fish fillet replenishment.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-118',
      itemSku: 'SKU-ICE',
      itemName: 'Elephant House Vanilla Ice Cream 1L',
      quantity: 50,
      unit: 'units',
      frequencyDays: 7,
      lastDeliveryStatus: 'Scheduled',
      lastDeliveryDate: '',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Sent to Purchasing',
      notes: 'Weekly frozen dessert freezer bay fill.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-119',
      itemSku: 'SKU-BRD',
      itemName: 'Whole Wheat Sandwich Bread 450g',
      quantity: 130,
      unit: 'units',
      frequencyDays: 2,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-23',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Every-2-day bakery loaf intake for Zone F.',
      updatedBy: 'Sahiru Sheyan',
    },
    {
      id: 'REG-120',
      itemSku: 'SKU-TEA',
      itemName: 'Zesta Premium BOPF Tea 200g',
      quantity: 70,
      unit: 'packs',
      frequencyDays: 14,
      lastDeliveryStatus: 'Arrived',
      lastDeliveryDate: '2026-12-16',
      purchasingOfficer: 'Sakith Wijesinghe',
      purchasingStatus: 'Approved',
      notes: 'Bi-weekly Ceylon tea beverage restock.',
      updatedBy: 'Sahiru Sheyan',
    },
  ])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const syncScanned = () => {
      const synced = loadDemoScannedInventorySync()
      if (synced.length > 0) {
        setProducts((prev) => mergeSyncedDemoProducts(prev, synced))
      }
    }
    window.addEventListener('focus', syncScanned)
    window.addEventListener('storage', syncScanned)
    let bc: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('olgax_warehouse_sync')
      bc.onmessage = syncScanned
    }
    return () => {
      window.removeEventListener('focus', syncScanned)
      window.removeEventListener('storage', syncScanned)
      bc?.close()
    }
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(prefix + 'profile', JSON.stringify(profile))
      window.localStorage.setItem(prefix + 'products', JSON.stringify(products))
      window.localStorage.setItem(prefix + 'requests', JSON.stringify(requests))
      window.localStorage.setItem(prefix + 'adjustments', JSON.stringify(adjustments))
      window.localStorage.setItem(prefix + 'shelves', JSON.stringify(shelfLocations))
      window.localStorage.setItem(prefix + 'exceptions', JSON.stringify(exceptions))
      window.localStorage.setItem(prefix + 'sop-deductions', JSON.stringify(sopDeductions))
      window.localStorage.setItem(prefix + 'logs', JSON.stringify(logs))
      window.localStorage.setItem(prefix + 'notifications', JSON.stringify(notifications))
      window.localStorage.setItem(prefix + 'conversations', JSON.stringify(conversations))
      window.localStorage.setItem(prefix + 'picking-tasks', JSON.stringify(pickingTasks))
    } catch {
      /* ignore */
    }
  }, [prefix, profile, products, requests, adjustments, shelfLocations, exceptions, sopDeductions, logs, notifications, conversations, pickingTasks])

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  )

  const computedZones = useMemo(
    () =>
      zones.map((zone) => {
        const zoneShelves = shelfLocations.filter(
          (s) => s.zoneCode === zone.code || s.zoneName === zone.name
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
    [zones, shelfLocations]
  )

  const value = useMemo<WarehouseStore>(
    () => ({
      profile,
      products,
      requests,
      adjustments,
      zones: computedZones,
      exceptions,
      sopScorecards,
      sopDeductions,
      staff,
      logs,
      notifications,
      conversations,
      unreadNotificationsCount,
      pickingTasks,
      replenishments,
      goodsReceipts,
      inboundPurchaseOrders,
      kpiRevisionRequests,
      supplyAdjustments,
      regularPurchases,
      homePriorities: undefined,
      homeSupportingMetrics: undefined,
      homeKpiCards: undefined,
      inventoryOperations: undefined,
      staffDutySchedules,
      staffCounts: {
        totalStaff: 1 + staff.length,
        warehouseManagers: 1,
        warehouseStaff: staff.length,
      },
      isRealMode: false,
      realSummary: null,
      shelfLocations,
      syncLoading: false,
      syncError: '',
      username,
      notificationsEnabled,
      approvedRequestHistory: requests
        .filter((r) => r.status === 'Approved' || r.status === 'Dispatched')
        .map((r) => ({
          id: r.id,
          requestCode: r.id,
          branchCode: r.branchCode,
          branchName: r.branchName,
          itemsSummary: r.items.map((i) => `${i.name} (${i.qty})`).join(', '),
          totalUnits: r.totalUnits,
          approvedBy: 'sahiru.sheyan',
          approvedByName: profile.displayName,
          approvedAtLabel: r.approvedAt || r.requestedDate,
          approvedAtUtc: r.approvedAtUtc || new Date().toISOString(),
        })),
      completedDispatchHistory: pickingTasks
        .filter((t) => t.status === 'Completed')
        .map((t) => ({
          id: t.id,
          taskCode: t.id,
          requestCode: t.requestId,
          packingSlipId: t.packingSlipId || t.id,
          branchCode: t.branchCode,
          branchName: t.branchName,
          sku: t.sku,
          productName: t.productName,
          units: t.approvedQty,
          staffMember: t.assignedStaff,
          staffMemberName: t.assignedStaff,
          approvedBy: 'sahiru.sheyan',
          approvedByName: profile.displayName,
          completedAtLabel: t.dispatchedAt || t.completedAt || 'Completed',
          completedAtUtc: t.dispatchedAtUtc || t.completedAtUtc || new Date().toISOString(),
        })),

      refreshWarehouse: async () => {
        const synced = loadDemoScannedInventorySync()
        if (synced.length > 0) {
          setProducts((prev) => mergeSyncedDemoProducts(prev, synced))
          setShelfLocations((prev) => syncDemoShelfRows(prev, synced))
        }
      },
      initializeZones: async () => {},
      initializeLocationCatalog: async () => {},

      async addShelfLocation(input) {
        const matchedZone = zones.find((z) => z.code === input.zoneCode || z.name.startsWith(input.zoneCode))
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

      async createZoneWithLocations(input) {
        const existingCodes = new Set(zones.map((z) => z.code.toUpperCase()))
        const letter = (input.zoneLetter || '').trim().toUpperCase() ||
          Array.from({ length: 16 }, (_, idx) => String.fromCharCode(75 + idx)).find((l) => !existingCodes.has(`ZONE-${l}`)) || 'K'
        const zoneCode = `ZONE-${letter}`
        const rawName = input.zoneName.trim()
        const prefix = `Zone ${letter} · `
        const category = (input.category?.trim() || (rawName.startsWith(prefix) ? rawName.slice(prefix.length).trim() : rawName)) || 'General Storage'
        const zoneName = rawName.toLowerCase().startsWith(`zone ${letter.toLowerCase()}`) ? rawName : `${prefix}${rawName}`
        const rackCount = Math.max(1, Math.min(20, input.totalRacks))
        const shelfCount = Math.max(1, Math.min(10, input.shelvesPerRack))
        const total = rackCount * shelfCount

        const newZone: StorageZone = {
          id: `zone-${letter.toLowerCase()}`,
          code: zoneCode,
          name: zoneName,
          category,
          emoji: '📦',
          totalCapacity: Math.max(20, total * 2),
          occupiedPallets: 0,
          capacityPercent: 0,
          temperature: input.temperature?.trim() || 'Ambient 22°C',
          aisles: `Aisles ${letter}01 – ${letter}${String(rackCount).padStart(2, '0')}`,
          assignedStaff: input.assignedStaff.trim(),
          status: 'Normal',
          description: `Custom storage bay for ${category.toLowerCase()} (${rackCount} racks × ${shelfCount} shelves).`,
        }
        const generatedShelves: WarehouseShelfRow[] = []
        for (let r = 1; r <= rackCount; r++) {
          for (let s = 1; s <= shelfCount; s++) {
            const slot = (r - 1) * shelfCount + s
            const rackStr = String(r).padStart(2, '0')
            const shelfStr = String(s).padStart(2, '0')
            const locationCode = `${letter}-R${rackStr}-S${shelfStr}`
            generatedShelves.push({
              id: locationCode,
              locationCode,
              zoneCode,
              zoneName: `Zone ${letter}`,
              zoneCategory: category,
              rack: rackStr,
              shelf: shelfStr,
              bin: `Bin ${letter}${String(slot).padStart(2, '0')}`,
              product: 'No stock assigned',
              sku: '0 stock · usable shelf',
              status: 'Available',
              staff: input.assignedStaff.trim(),
            })
          }
        }
        setZones((prev) => [...prev, newZone])
        setShelfLocations((prev) => [...prev, ...generatedShelves])
      },

      async updateShelfLocation(id, input) {
        setShelfLocations((prev) =>
          prev.map((row) =>
            row.id === id || row.apiId === id
              ? { ...row, status: input.status, staff: input.assignedStaff, version: (row.version ?? 1) + 1 }
              : row
          )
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

      approveBranchRequest(requestId, assignedStaff) {
        const approvedIso = new Date().toISOString()
        const approvedLabel = formatWarehouseLocalDateTime(approvedIso)
        setRequests((prev) =>
          prev.map((r) =>
            r.id === requestId
              ? { ...r, status: 'Approved', approvedAt: approvedLabel, approvedAtUtc: approvedIso }
              : r
          )
        )
        const target = requests.find((r) => r.id === requestId)
        if (target) {
          // deduct stock
          setProducts((prev) =>
            prev.map((p) => {
              const matchedItem = target.items.find((item) => item.sku === p.sku)
              if (matchedItem) {
                const nextStock = Math.max(0, p.stock - matchedItem.qty)
                return {
                  ...p,
                  stock: nextStock,
                  status: nextStock === 0 ? 'Out of Stock' : nextStock <= p.reorder ? 'Low Stock' : 'In Stock',
                }
              }
              return p
            })
          )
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

          // Auto-generate picking task if not present
          setPickingTasks((prev) => {
            const hasTasks = prev.some((t) => t.requestId === requestId)
            if (hasTasks) return prev
            const newTasks: PickingTask[] = target.items.map((item, idx) => {
              const matchedProd = products.find((p) => p.sku === item.sku)
              const department = matchedProd ? matchedProd.zone.split('·')[0].trim() : 'Zone C · Grocery & Dry Products'
              const assignedStaffName =
                assignedStaff === '@pool'
                  ? '@pool'
                  : assignedStaff ||
                    staff.find((s) => s.zone.toLowerCase().includes(department.toLowerCase().slice(0, 6)))?.name ||
                    '@pool'
              return {
                id: `PKL-${target.id.replace('BREQ-', '')}-${String(idx + 1).padStart(2, '0')}`,
                requestId: target.id,
                branchName: target.branchName,
                branchCode: target.branchCode,
                department: matchedProd ? matchedProd.zone : 'Zone C · Grocery & Dry Products',
                assignedStaff: assignedStaffName,
                productName: item.name,
                sku: item.sku,
                barcode: `8901030${Math.floor(100000 + Math.random() * 900000)}`,
                batchNumber: matchedProd?.batch || `BATCH-2026-11-${idx + 1}`,
                expiryDate: matchedProd?.expiry || '2027-04-15',
                storageLocation: matchedProd ? matchedProd.zone : 'Zone C · Rack 05',
                rackShelf: matchedProd ? `${matchedProd.rack} · ${matchedProd.bin}` : 'Rack C01 · Shelf 1',
                approvedQty: item.qty,
                pickedQty: 0,
                remainingQty: item.qty,
                status: 'Pending',
                progress: 0,
                fefoCompliant: true,
              }
            })
            return [...newTasks, ...prev]
          })
        }
      },

      createPickingList(requestId, assignedStaffName) {
        const targetReq = requests.find((r) => r.id === requestId)
        if (!targetReq) return
        setPickingTasks((prev) => {
          const exists = prev.some((t) => t.requestId === requestId)
          if (exists) return prev
          const newTasks: PickingTask[] = targetReq.items.map((item, idx) => {
            const matchedProd = products.find((p) => p.sku === item.sku)
            return {
              id: `PKL-${targetReq.id.replace('BREQ-', '')}-${String(idx + 1).padStart(2, '0')}`,
              requestId: targetReq.id,
              branchName: targetReq.branchName,
              branchCode: targetReq.branchCode,
              department: matchedProd ? matchedProd.zone : 'Zone C · Grocery & Dry Products',
              assignedStaff: assignedStaffName || staff[idx % staff.length]?.name || 'Roshan Silva',
              productName: item.name,
              sku: item.sku,
              barcode: `8901030${Math.floor(100000 + Math.random() * 900000)}`,
              batchNumber: matchedProd?.batch || `BATCH-2026-11-${idx + 1}`,
              expiryDate: matchedProd?.expiry || '2027-04-15',
              storageLocation: matchedProd ? matchedProd.zone : 'Zone C · Rack 05',
              rackShelf: matchedProd ? `${matchedProd.rack} · ${matchedProd.bin}` : 'Rack C01 · Shelf 1',
              approvedQty: item.qty,
              pickedQty: 0,
              remainingQty: item.qty,
              status: 'Pending',
              progress: 0,
              fefoCompliant: true,
            }
          })
          return [...newTasks, ...prev]
        })
      },

      assignPickingStaff(taskId, staffName) {
        setPickingTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, assignedStaff: staffName } : t))
        )
      },

      startPickingTask(taskId) {
        const startedIso = new Date().toISOString()
        const startedLabel = formatWarehouseLocalDateTime(startedIso)
        setPickingTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? { ...t, status: 'In Progress', startedAt: t.startedAt || startedLabel, startedAtUtc: t.startedAtUtc || startedIso }
              : t
          )
        )
      },

      confirmPickedQty(taskId, qty) {
        setPickingTasks((prev) =>
          prev.map((t) => {
            if (t.id !== taskId) return t
            const nextPicked = Math.min(t.approvedQty, qty)
            const nextRemaining = Math.max(0, t.approvedQty - nextPicked)
            const nextProgress = Math.round((nextPicked / t.approvedQty) * 100)
            const nextStatus: PickingTask['status'] = nextRemaining === 0 ? 'Picked' : 'In Progress'
            return {
              ...t,
              pickedQty: nextPicked,
              remainingQty: nextRemaining,
              progress: nextProgress,
              status: nextStatus,
            }
          })
        )
      },

      reportPickingDiscrepancy(taskId, note) {
        setPickingTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status: 'Discrepancy', discrepancyNote: note } : t
          )
        )
      },

      verifyPickingTask(taskId) {
        setPickingTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: 'Picked' } : t))
        )
      },

      startPackingTask(taskId) {
        setPickingTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: 'Packing' } : t))
        )
      },

      completePackingTask(taskId) {
        const slipId = nextDemoCode('PSL-', pickingTasks.map((t) => t.packingSlipId), 1001, 4)
        const completedIso = new Date().toISOString()
        const completedLabel = formatWarehouseLocalDateTime(completedIso)
        setPickingTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? { ...t, status: 'Packed', packingSlipId: t.packingSlipId || slipId, completedAt: completedLabel, completedAtUtc: completedIso }
              : t
          )
        )
      },

      markReadyForDispatch(taskId) {
        const completedIso = new Date().toISOString()
        const completedLabel = formatWarehouseLocalDateTime(completedIso)
        setPickingTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: 'Ready for Dispatch',
                  discrepancyNote: undefined,
                  completedAt: t.completedAt || completedLabel,
                  completedAtUtc: t.completedAtUtc || completedIso,
                }
              : t
          )
        )
      },

      holdDispatchTask(taskId, reason) {
        setPickingTasks((prev) =>
          prev.map((t) => {
            if (t.id !== taskId) return t
            if (t.status === 'On Hold') {
              return { ...t, status: 'Ready for Dispatch', discrepancyNote: undefined }
            }
            return {
              ...t,
              status: 'On Hold',
              discrepancyNote: reason?.trim() || 'Placed on hold by Warehouse Manager.',
            }
          })
        )
      },

      rejectDispatchTask(taskId, reason) {
        const cleanReason = reason?.trim() || 'Dispatch rejected by Warehouse Manager.'
        const target = pickingTasks.find((t) => t.id === taskId)
        setPickingTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status: 'Rejected', discrepancyNote: cleanReason } : t
          )
        )
        if (target) {
          setRequests((prev) =>
            prev.map((r) => (r.id === target.requestId ? { ...r, status: 'Rejected', remarks: cleanReason } : r))
          )
        }
      },

      completeFulfillmentTask(taskId) {
        const dispatchedIso = new Date().toISOString()
        const dispatchedLabel = formatWarehouseLocalDateTime(dispatchedIso)
        const completedTask = pickingTasks.find((t) => t.id === taskId)
        const nextTasks = pickingTasks.map((t) =>
          t.id === taskId
            ? { ...t, status: 'Completed' as const, dispatchedAt: dispatchedLabel, dispatchedAtUtc: dispatchedIso }
            : t
        )
        setPickingTasks(nextTasks)
        if (completedTask) {
          const allReqCompleted = nextTasks
            .filter((t) => t.requestId === completedTask.requestId)
            .every((t) => t.status === 'Completed')
          if (allReqCompleted) {
            setRequests((prev) =>
              prev.map((r) => (r.id === completedTask.requestId ? { ...r, status: 'Dispatched' } : r))
            )
          }
        }
      },

      rejectBranchRequest(requestId, reason) {
        setRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, status: 'Rejected', remarks: reason } : r))
        )
      },

      adjustBranchRequestQuantity(requestId, items, reason, note) {
        const qtyMap = new Map(items.map((item) => [item.sku.toLowerCase(), Math.max(1, Math.round(item.quantity))]))
        const reasonSummary = note?.trim() ? `${reason.trim()} — ${note.trim()}` : reason.trim()
        const target = requests.find((r) => r.id === requestId)
        if (!target) return
        const nextItems = target.items.map((item) => ({
          ...item,
          qty: qtyMap.get(item.sku.toLowerCase()) ?? item.qty,
        }))
        const nextTotal = nextItems.reduce((sum, item) => sum + item.qty, 0)
        const changes = target.items
          .filter((item) => qtyMap.has(item.sku.toLowerCase()) && qtyMap.get(item.sku.toLowerCase()) !== item.qty)
          .map((item) => `${item.name}: ${item.qty} -> ${qtyMap.get(item.sku.toLowerCase())}`)
        const remarkText = `Qty adjusted (${changes.length > 0 ? changes.join(', ') : `${nextTotal} units confirmed`}). Reason: ${reasonSummary}`

        setRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, items: nextItems, totalUnits: nextTotal, remarks: remarkText } : r))
        )
        setLogs((prev) => [
          {
            id: `LOG-${Date.now()}`,
            timestamp: 'Just now',
            type: 'Request',
            reference: target.id,
            detail: `Adjusted supply quantity for ${target.id} to ${nextTotal} units (${reasonSummary}).`,
            actor: 'Sahiru Sheyan',
            location: target.destinationBay,
          },
          ...prev,
        ])
      },

      createStockAdjustment(adj) {
        const id = nextDemoCode('ADJ-WH-', adjustments.map((a) => a.id), 82, 3)
        const date = 'Today · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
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
        setAdjustments((prev) =>
          prev.map((a) => (a.id === adjId ? { ...a, status: 'Approved' } : a))
        )
        const target = adjustments.find((a) => a.id === adjId)
        if (target) {
          const matchedProduct = products.find((p) => p.sku === target.sku)
          if (matchedProduct) {
            const deltaQty = target.countedQty - matchedProduct.stock
            const unitPrice = parseUnitPriceNumber(matchedProduct.unitPrice)
            pushDemoProductHistoryEntry({
              sku: matchedProduct.sku,
              barcode: matchedProduct.barcode || matchedProduct.sku,
              productName: matchedProduct.name,
              entryType: deltaQty >= 0 ? 'Stock Correction (+)' : 'Stock Correction (-)',
              addedQty: deltaQty,
              stockBefore: matchedProduct.stock,
              stockAfter: target.countedQty,
              unitPriceLkr: unitPrice,
              totalPriceLkr: Math.abs(deltaQty) * unitPrice,
              expiryDate: matchedProduct.expiry || 'N/A',
              zoneCode: matchedProduct.zone.split('·')[0].trim(),
              locationSummary: `${matchedProduct.zone.split('·')[0].trim()} · ${matchedProduct.bin}`,
              actor: `Checked by ${target.reportedByName || target.reportedBy} · Approved by ${profile.name}`,
              notes: `${target.id}: ${target.reason}`,
              recordedAtUtc: new Date().toISOString(),
            })
          }
          setProducts((prev) =>
            prev.map((p) => {
              if (p.sku === target.sku) {
                const nextStock = target.countedQty
                return {
                  ...p,
                  stock: nextStock,
                  status: nextStock === 0 ? 'Out of Stock' : nextStock <= p.reorder ? 'Low Stock' : 'In Stock',
                }
              }
              return p
            })
          )
        }
      },

      rejectStockAdjustment(adjId) {
        setAdjustments((prev) =>
          prev.map((a) => (a.id === adjId ? { ...a, status: 'Rejected' } : a))
        )
      },

      resolveException(excId, resolutionNotes) {
        setExceptions((prev) =>
          prev.map((e) =>
            e.id === excId
              ? { ...e, status: 'Resolved', notes: e.notes + ' · Resolved: ' + resolutionNotes }
              : e
          )
        )
      },

      approveException(excId, note) {
        const target = exceptions.find((e) => e.id === excId)
        setExceptions((prev) =>
          prev.map((e) =>
            e.id === excId
              ? { ...e, status: 'Approved', actionRequired: note ? `Approved: ${note}` : `Approved by ${profile.name}.` }
              : e
          )
        )
        if (target && /within the warehouse|stored stock/i.test(target.source || '')) {
          const matchedProduct = products.find((p) => p.sku === target.sku)
          if (matchedProduct) {
            const deducted = Math.min(matchedProduct.stock, Math.max(0, target.qty))
            const nextStock = Math.max(0, matchedProduct.stock - deducted)
            const unitPrice = parseUnitPriceNumber(matchedProduct.unitPrice)
            pushDemoProductHistoryEntry({
              sku: matchedProduct.sku,
              barcode: matchedProduct.barcode || matchedProduct.sku,
              productName: matchedProduct.name,
              entryType: /expir/i.test(target.type) ? 'Expired Write-off (-)' : 'Damaged Write-off (-)',
              addedQty: -deducted,
              stockBefore: matchedProduct.stock,
              stockAfter: nextStock,
              unitPriceLkr: unitPrice,
              totalPriceLkr: deducted * unitPrice,
              expiryDate: matchedProduct.expiry || 'N/A',
              zoneCode: matchedProduct.zone.split('·')[0].trim(),
              locationSummary: `${matchedProduct.zone.split('·')[0].trim()} · ${matchedProduct.bin}`,
              actor: `Checked by ${target.reportedByName || target.reportedBy} · Approved by ${profile.name}`,
              notes: `${target.id}: ${target.type} (${target.source})`,
              recordedAtUtc: new Date().toISOString(),
            })
            setProducts((prev) =>
              prev.map((p) =>
                p.sku === target.sku
                  ? {
                      ...p,
                      stock: nextStock,
                      status: nextStock === 0 ? 'Out of Stock' : nextStock <= p.reorder ? 'Low Stock' : 'In Stock',
                    }
                  : p
              )
            )
          }
        }
      },

      rejectException(excId, note) {
        setExceptions((prev) =>
          prev.map((e) =>
            e.id === excId
              ? { ...e, status: 'Rejected', actionRequired: note ? `Rejected: ${note}` : `Rejected by ${profile.name}.` }
              : e
          )
        )
      },

      writeOffExpiredException(payload) {
        const matchedProduct = products.find((p) => p.sku.toUpperCase() === payload.sku.toUpperCase())
        if (!matchedProduct) return
        const code = nextDemoCode('EXC-', exceptions.map((e) => e.id), 913, 4)
        const nowIso = new Date().toISOString()
        const deducted = payload.reject || payload.deferRemovalToExceptionsRegister ? 0 : Math.min(matchedProduct.stock, Math.max(0, payload.qty))
        const nextStock = Math.max(0, matchedProduct.stock - deducted)
        const newExc: WarehouseException = {
          id: code,
          sku: matchedProduct.sku,
          product: matchedProduct.name,
          zone: `${matchedProduct.zone} · ${matchedProduct.bin}`,
          type: 'Expired',
          severity: 'High',
          qty: payload.reject || payload.deferRemovalToExceptionsRegister ? payload.qty : deducted || payload.qty,
          unit: 'units',
          source: payload.source || 'Within the Warehouse',
          supplier: matchedProduct.manufacturer || 'Central Warehouse Stock',
          expiryDate: payload.expiryDate || matchedProduct.expiry || 'N/A',
          reportedDate: nowIso,
          createdAtUtc: nowIso,
          reportedBy: username,
          reportedByName: profile.name,
          status: payload.reject ? 'Rejected' : 'Approved',
          notes: payload.note || `[Reason: Expired Stock | Scale: units] ${payload.reject ? 'Rejected' : payload.deferRemovalToExceptionsRegister ? 'Approved in Stock Adjustments for Exception Register handling' : `Removed ${deducted} expired units`} by ${profile.name}.`,
          actionRequired: payload.reject
            ? `Rejected by ${profile.name}.`
            : payload.deferRemovalToExceptionsRegister
            ? `Approved for Exception Register handling by ${profile.name}.`
            : `Approved by ${profile.name}.`,
        }
        setExceptions((prev) => [newExc, ...prev])
        if (!payload.reject && deducted > 0) {
          const unitPrice = parseUnitPriceNumber(matchedProduct.unitPrice)
          pushDemoProductHistoryEntry({
            sku: matchedProduct.sku,
            barcode: matchedProduct.barcode || matchedProduct.sku,
            productName: matchedProduct.name,
            entryType: 'Expired Write-off (-)',
            addedQty: -deducted,
            stockBefore: matchedProduct.stock,
            stockAfter: nextStock,
            unitPriceLkr: unitPrice,
            totalPriceLkr: deducted * unitPrice,
            expiryDate: payload.expiryDate || matchedProduct.expiry || 'N/A',
            zoneCode: matchedProduct.zone.split('·')[0].trim(),
            locationSummary: `${matchedProduct.zone.split('·')[0].trim()} · ${matchedProduct.bin}`,
            actor: `Flagged by Expiry Monitor · Approved by ${profile.name}`,
            notes: `${code}: Removed ${deducted} units due to Expired Stock — Approved by ${profile.name}.`,
            recordedAtUtc: nowIso,
          })
          setProducts((prev) =>
            prev.map((p) =>
              p.sku === matchedProduct.sku
                ? {
                    ...p,
                    stock: nextStock,
                    status: nextStock === 0 ? 'Out of Stock' : nextStock <= p.reorder ? 'Low Stock' : 'In Stock',
                  }
                : p
            )
          )
        }
      },

      addExceptionNote(excId, note, status, actionRequired) {
        setExceptions((prev) =>
          prev.map((e) =>
            e.id === excId
              ? {
                  ...e,
                  notes: e.notes + ' | ' + note,
                  ...(status === 'Open' || status === 'Investigating' ? { status } : {}),
                  ...(actionRequired ? { actionRequired } : {}),
                }
              : e
          )
        )
      },

      submitSopRestorationSignoff(deductionId) {
        setSopDeductions((prev) =>
          prev.map((d) => (d.id === deductionId ? { ...d, status: 'Verified & Restored' } : d))
        )
      },

      sendChatMessage(conversationId, text) {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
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
          })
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
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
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

      async fetchReports() { return null },

      async createReplenishmentRequest(payload) {
        setReplenishments((prev) => [
          {
            id: nextDemoCode('RPL-', prev.map((r) => r.id), 2043, 4),
            items: payload.items,
            qty: payload.quantities,
            date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
            to: payload.purchasingOfficer || 'Sakith Wijesinghe',
            status: 'Pending',
            notes: payload.notes || '',
          },
          ...prev,
        ])
      },

      async createRegularPurchase(payload) {
        const nextCode = nextDemoCode('REG-', regularPurchases.map((r) => r.id), 101, 3)
        setRegularPurchases((prev) => [
          {
            id: nextCode,
            itemSku: payload.itemSku,
            itemName: payload.itemName,
            quantity: payload.quantity,
            unit: payload.unit,
            frequencyDays: payload.frequencyDays,
            lastDeliveryStatus: payload.lastDeliveryStatus || 'New Product',
            lastDeliveryDate: payload.lastDeliveryDate || '',
            purchasingOfficer: 'Sakith Wijesinghe',
            purchasingStatus: 'Sent to Purchasing',
            notes: payload.notes || '',
            updatedBy: profile.displayName,
          },
          ...prev,
        ])
      },

      async updateRegularPurchase(scheduleCode, payload) {
        setRegularPurchases((prev) =>
          prev.map((item) =>
            item.id === scheduleCode
              ? {
                  ...item,
                  itemSku: payload.itemSku,
                  itemName: payload.itemName,
                  quantity: payload.quantity,
                  unit: payload.unit,
                  frequencyDays: payload.frequencyDays,
                  lastDeliveryStatus: payload.lastDeliveryStatus,
                  lastDeliveryDate: payload.lastDeliveryDate || '',
                  notes: payload.notes || '',
                  updatedBy: profile.displayName,
                }
              : item
          )
        )
      },

      async deleteRegularPurchase(scheduleCode) {
        setRegularPurchases((prev) => prev.filter((item) => item.id !== scheduleCode))
      },

      async receiveInboundGoods(payload) {
        const total = payload.lines.reduce((s, l) => s + l.receivedQty, 0)
        setGoodsReceipts((prev) => [
          {
            ref: nextDemoCode('RCV-', prev.map((r) => r.ref), 2043, 4),
            linked: payload.linkedReference,
            supplier: payload.supplierName,
            items: payload.lines.map((l) => l.productName).join(', '),
            qty: `${total} units`,
            date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
            receivedBy: profile.displayName,
            status: payload.lines.some((l) => l.orderedQty > 0 && l.receivedQty < l.orderedQty) ? 'Partially Received' : 'Received',
          },
          ...prev,
        ])
      },

      async saveStaffDutySchedule(targetUsername, input) {
        setStaffDutySchedules((prev) =>
          prev.map((row) =>
            row.username.toLowerCase() === targetUsername.toLowerCase() || row.staffId.toLowerCase() === targetUsername.toLowerCase()
              ? {
                  ...row,
                  workingHours: input.workingHours,
                  workDaysPerWeek: input.workingDays.length,
                  workingDays: input.workingDays,
                  assignedDuties: input.assignedDuties,
                  updatedBy: profile.displayName,
                  updatedAtUtc: new Date().toISOString(),
                  version: row.version + 1,
                }
              : row
          )
        )
      },

      async createKpiRevisionRequest(payload) {
        setKpiRevisionRequests((prev) => [
          {
            id: nextDemoCode('KREV-', prev.map((k) => k.id), 101, 3),
            kpiCode: payload.kpiCode,
            kpiName: payload.kpiName,
            currentTarget: payload.currentTarget,
            requestedTarget: payload.requestedTarget,
            reason: payload.reason,
            requestedBy: profile.displayName,
            status: 'Pending Audit',
            createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
          ...prev,
        ])
      },

      async createSupplyAdjustment(payload) {
        setSupplyAdjustments((prev) => [
          {
            id: nextDemoCode('SUP-', prev.map((s) => s.id), 101, 3),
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
      async updateReorderLevel(sku, reorderLevel) {
        setProducts((prev) =>
          prev.map((p) => {
            if (p.sku !== sku) return p
            const nextStatus: WarehouseProduct['status'] =
              p.stock <= 0 ? 'Out of Stock' : p.stock <= reorderLevel ? 'Low Stock' : 'In Stock'
            return { ...p, reorder: reorderLevel, status: nextStatus }
          })
        )
      },
      async fetchStockHistory(sku) {
        const target = products.find((p) => p.sku === sku)
        return loadDemoProductHistoryEntries(
          sku,
          target
            ? {
                barcode: target.barcode,
                name: target.name,
                stock: target.stock,
                unitPriceLkr: target.unitPriceLkr ?? parseUnitPriceNumber(target.unitPrice),
                expiry: target.expiry,
                zone: target.zone,
                bin: target.bin,
                addedAt: target.addedAt,
              }
            : undefined
        )
      },
    }),
    [profile, products, requests, adjustments, zones, computedZones, shelfLocations, exceptions, sopScorecards, sopDeductions, staff, staffDutySchedules, logs, notifications, conversations, pickingTasks, replenishments, goodsReceipts, inboundPurchaseOrders, kpiRevisionRequests, supplyAdjustments, regularPurchases, unreadNotificationsCount, username, notificationsEnabled]
  )

  return <WarehouseContext.Provider value={value}>{children}</WarehouseContext.Provider>
}

