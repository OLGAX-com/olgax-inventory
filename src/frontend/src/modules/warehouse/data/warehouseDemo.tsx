import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  warehouseService,
  type CreateShelfLocationInput,
  type GoodsReceiptApi,
  type InboundPurchaseOrderApi,
  type KpiRevisionRequestApi,
  type ReplenishmentRequestApi,
  type SupplyAdjustmentRequestApi,
  type WarehouseFullWorkspaceApi,
  type WarehouseOverviewApi,
  type WarehouseReportsApi,
  type WarehouseSummaryApi,
} from '../../../services/api/warehouseService'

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
    | 'Completed'
  progress: number
  fefoCompliant: boolean
  packingSlipId?: string
  discrepancyNote?: string
}

export type StockAdjustment = {
  id: string
  sku: string
  product: string
  location: string
  recordedQty: number
  countedQty: number
  variance: number
  reason: 'Cycle count discrepancy' | 'Damaged goods' | 'Packaging tear' | 'Spillage' | 'Missing items'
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
  type: 'Damaged in transit' | 'Expiry within 48h' | 'Temperature break' | 'Packaging tear' | 'Barcode unreadable'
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
  status: 'Needs attention' | 'Improving' | 'Critical findings' | 'Compliant'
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
  id: string
  name: string
  role: 'Forklift Operator' | 'Inbound Receiver' | 'Inventory Auditor' | 'Dispatch Coordinator' | 'Quality Checker'
  zone: string
  shift: 'Day Shift' | 'Night Shift'
  status: 'On Duty' | 'Break' | 'Off Duty'
  phone: string
  email: string
  completedTasks: number
}

export type WarehouseAuditLog = {
  id: string
  timestamp: string
  type: 'Receipt' | 'Dispatch' | 'Adjustment' | 'Relocation' | 'Exception'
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
   INITIAL MOCK DATA (Matching Figma Central Warehouse)
   ======================================================== */

const initialProfile: WarehouseManagerProfile = {
  name: 'Sahiru Sheyan',
  displayName: 'Sahiru Sheyan',
  role: 'Warehouse Manager',
  employeeId: 'EMP-WHM-002',
  facility: 'Central Warehouse',
  facilityCode: 'WH_001',
  email: 'sahiru.sheyan@aurevix.com',
  phone: '011 555 0198',
  address: 'No78/2/B, Wellawaththa, Colombo',
  joinedDate: '15 August 2021',
  shiftHours: '8:00 AM – 8:00 PM',
  photo: '',
}

const initialProducts: WarehouseProduct[] = [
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
    sku: 'SKU-CHK',
    name: 'Freezer Fresh Whole Chicken 1kg',
    category: 'Meat & Seafood',
    zone: 'Zone B · Meat & Seafood',
    rack: 'Chiller B1',
    bin: 'Bin B04',
    stock: 65,
    reorder: 40,
    batch: 'CH-331',
    expiry: '2026-11-29',
    unitPrice: 'LKR 1,150',
    status: 'In Stock',
  },
  {
    sku: 'SKU-APP',
    name: 'Crisp Royal Gala Apples (Box 5kg)',
    category: 'Fruits & Veg',
    zone: 'Zone A · Fruits & Veg',
    rack: 'Cooler A2',
    bin: 'Bin A01',
    stock: 8,
    reorder: 25,
    batch: 'AP-102',
    expiry: '2026-11-26',
    unitPrice: 'LKR 3,200',
    status: 'Low Stock',
  },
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
    sku: 'SKU-FSH',
    name: 'Ocean Fresh Sailfish Slices 500g',
    category: 'Meat & Seafood',
    zone: 'Zone E · Frozen',
    rack: 'Freezer E1',
    bin: 'Bin E02',
    stock: 35,
    reorder: 30,
    batch: 'SF-204',
    expiry: '2027-01-14',
    unitPrice: 'LKR 1,400',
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
    department: 'Zone B · Meat & Poultry',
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
    department: 'Zone C · Grocery & Dry Foods',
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
    department: 'Zone D · Dairy & Chilled',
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
    department: 'Zone C · Grocery & Dry Foods',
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
    id: 'PKL-1046-01',
    requestId: 'BREQ-1046',
    branchName: 'Galle Fort Branch',
    branchCode: 'BR_003',
    department: 'Zone C · Grocery & Dry Foods',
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
    totalCapacity: 50,
    occupiedPallets: 41,
    capacityPercent: 82,
    temperature: '10°C to 12°C',
    aisles: 'Aisles A01 – A06',
    assignedStaff: 'Kapila G., Nuwan K.',
    status: 'Near Capacity',
    description: 'Chilled ventilation zone for bulk crate produce, root vegetables and fresh fruit.',
  },
  {
    id: 'zone-b',
    name: 'Zone B · Meat & Poultry',
    code: 'ZONE-B',
    category: 'Fresh Protein',
    totalCapacity: 40,
    occupiedPallets: 28,
    capacityPercent: 70,
    temperature: '0°C to 4°C',
    aisles: 'Aisles B01 – B04',
    assignedStaff: 'Nimal P., Samantha F.',
    status: 'Normal',
    description: 'Strict segregation meat coolers equipped with drainage trays and sanitising stations.',
  },
  {
    id: 'zone-c',
    name: 'Zone C · Grocery & Dry Foods',
    code: 'ZONE-C',
    category: 'Dry Ambient',
    totalCapacity: 120,
    occupiedPallets: 104,
    capacityPercent: 86,
    temperature: 'Ambient 22°C',
    aisles: 'Aisles C01 – C12',
    assignedStaff: 'Roshan S., Dileep M.',
    status: 'Near Capacity',
    description: 'Heavy duty high-bay pallet racking for rice, flours, sugars and bulk dry groceries.',
  },
  {
    id: 'zone-d',
    name: 'Zone D · Dairy & Chilled',
    code: 'ZONE-D',
    category: 'Chilled Dairy',
    totalCapacity: 45,
    occupiedPallets: 32,
    capacityPercent: 71,
    temperature: '2°C to 6°C',
    aisles: 'Aisles D01 – D04',
    assignedStaff: 'Kapila G.',
    status: 'Normal',
    description: 'Fresh milk, yogurts, cheeses and butter pallets with continuous digital data-logging.',
  },
  {
    id: 'zone-e',
    name: 'Zone E · Frozen Products',
    code: 'ZONE-E',
    category: 'Deep Freeze',
    totalCapacity: 35,
    occupiedPallets: 32,
    capacityPercent: 91,
    temperature: '-18°C',
    aisles: 'Aisles E01 – E03',
    assignedStaff: 'Sunil F.',
    status: 'Critical',
    description: 'Blast freezer and deep cold holding for frozen fish, poultry and ice creams.',
  },
  {
    id: 'zone-f',
    name: 'Zone F · Bakery & Kitchen',
    code: 'ZONE-F',
    category: 'Bakery Ingredients',
    totalCapacity: 30,
    occupiedPallets: 19,
    capacityPercent: 63,
    temperature: 'Ambient 20°C',
    aisles: 'Aisles F01 – F03',
    assignedStaff: 'Mahesh B.',
    status: 'Normal',
    description: 'Yeast, essences, chocolate compounds and packaging materials for branch bakeries.',
  },
  {
    id: 'zone-g',
    name: 'Zone G · Beverages & Juices',
    code: 'ZONE-G',
    category: 'Liquid Cans & Bottles',
    totalCapacity: 60,
    occupiedPallets: 42,
    capacityPercent: 70,
    temperature: 'Ambient 24°C',
    aisles: 'Aisles G01 – G06',
    assignedStaff: 'Pradeep R.',
    status: 'Normal',
    description: 'Reinforced pallet racking for heavy soft drink cartons, mineral water and juices.',
  },
  {
    id: 'zone-h',
    name: 'Zone H · Personal Care',
    code: 'ZONE-H',
    category: 'Cosmetics & Health',
    totalCapacity: 40,
    occupiedPallets: 22,
    capacityPercent: 55,
    temperature: 'Ambient 22°C',
    aisles: 'Aisles H01 – H04',
    assignedStaff: 'Anura K.',
    status: 'Normal',
    description: 'Secure lockable bay for high-value shampoos, skincare and personal hygiene goods.',
  },
  {
    id: 'zone-i',
    name: 'Zone I · Household Chemicals',
    code: 'ZONE-I',
    category: 'Cleaning Chemicals',
    totalCapacity: 50,
    occupiedPallets: 38,
    capacityPercent: 76,
    temperature: 'Well-ventilated Ambient',
    aisles: 'Aisles I01 – I05',
    assignedStaff: 'Kasun T.',
    status: 'Normal',
    description: 'Chemically isolated bunded storage floor with spill-kit response equipment.',
  },
  {
    id: 'zone-j',
    name: 'Zone J · Staging & Receiving',
    code: 'ZONE-J',
    category: 'Inbound / Outbound',
    totalCapacity: 60,
    occupiedPallets: 46,
    capacityPercent: 77,
    temperature: 'Loading Dock',
    aisles: 'Bays 01 – 06',
    assignedStaff: 'Nalin D., Chaminda P.',
    status: 'Normal',
    description: 'Rapid cross-docking and quarantine inspection bays for arriving supplier trailers.',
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
    zones: 'Zone A · Fruits & Vegetables / Zone D · Dairy',
    keyFocus: 'Bulk-bin cleanliness, freshness rotation, and chiller condensation checks.',
  },
  {
    department: 'Dry department',
    symbol: '🌾',
    score: '22',
    maxScore: '25',
    status: 'Improving',
    deductions: 5,
    restored: 2,
    zones: 'Zone C, G, H, I, J',
    keyFocus: 'Thermal date tagging, pest inspection logs, and non-food chemical isolation.',
  },
  {
    department: 'Meat & Seafood',
    symbol: '🥩',
    score: '18',
    maxScore: '25',
    status: 'Critical findings',
    deductions: 7,
    restored: 0,
    zones: 'Zone B · Meat & Poultry / Zone E · Deep Cold',
    keyFocus: 'Drip tray overflow traps, temperature logbooks, and poultry segregation.',
  },
  {
    department: 'Hot Kitchen & Bakery',
    symbol: '🥐',
    score: '21',
    maxScore: '25',
    status: 'Compliant',
    deductions: 4,
    restored: 0,
    zones: 'Zone F · Bakery Ingredients',
    keyFocus: 'Staff entrance sanitising registries, allergen bins, and batch seals.',
  },
]

const initialSopDeductions: ManagerSopDeduction[] = [
  {
    id: 'SOP-DED-01',
    criterion: 'SOP-02 · Expiry monitoring in bulk bins',
    department: 'Vegetable & Fresh Foods',
    zone: 'Zone A · Bin A04',
    marksDeducted: -5,
    status: 'Warning',
    assignedStaff: 'Kapila Gamage',
    evidenceNote: 'Quarantine bin transfer carried out. Awaiting manager review.',
  },
  {
    id: 'SOP-DED-02',
    criterion: 'SOP-05 · Raw protein drip-tray containment',
    department: 'Meat & Seafood',
    zone: 'Zone B · Meat Chiller',
    marksDeducted: -4,
    status: 'Pending Action',
    assignedStaff: 'Samantha Fernando',
  },
  {
    id: 'SOP-DED-03',
    criterion: 'SOP-06 · Freezer -18°C temperature log record',
    department: 'Meat & Seafood',
    zone: 'Zone E · Frozen',
    marksDeducted: -3,
    status: 'Restoration Requested',
    assignedStaff: 'Sunil Fernando',
    evidenceNote: 'Digital datalogger recalibrated and morning/evening records signed.',
  },
  {
    id: 'SOP-DED-04',
    criterion: 'SOP-01 · Bulk produce crates pressure wash',
    department: 'Vegetable & Fresh Foods',
    zone: 'Zone A · Produce Bay',
    marksDeducted: -4,
    status: 'Verified & Restored',
    assignedStaff: 'Nuwan Kumara',
    evidenceNote: 'All 60 crates sanitised with food-grade spray and re-lined.',
  },
  {
    id: 'SOP-DED-05',
    criterion: 'SOP-03 · Date thermal tags affixed to carton faces',
    department: 'Dry department',
    zone: 'Zone C · Dry Grocery',
    marksDeducted: -2,
    status: 'Verified & Restored',
    assignedStaff: 'Roshan Silva',
    evidenceNote: '40 cartons retagged with high-contrast expiry labels.',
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
    zone: 'Zone J Staging Bay',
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

export type WarehouseStore = {
  profile: WarehouseManagerProfile
  products: WarehouseProduct[]
  requests: BranchRequest[]
  adjustments: StockAdjustment[]
  zones: StorageZone[]
  exceptions: WarehouseException[]
  sopScorecards: ManagerSopScorecard[]
  sopDeductions: ManagerSopDeduction[]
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
  addShelfLocation: (input: CreateShelfLocationInput) => Promise<void>
  updateProfile: (draft: WarehouseManagerProfile) => Promise<void> | void
  updatePreferences: (prefs: { themePreference?: 'light' | 'dark'; notificationsEnabled?: boolean }) => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  approveBranchRequest: (requestId: string) => void
  rejectBranchRequest: (requestId: string, reason: string) => void
  createStockAdjustment: (adj: Omit<StockAdjustment, 'id' | 'date' | 'status'>) => void
  approveStockAdjustment: (adjId: string) => void
  rejectStockAdjustment: (adjId: string) => void
  resolveException: (excId: string, resolutionNotes: string) => void
  addExceptionNote: (excId: string, note: string) => void
  submitSopRestorationSignoff: (deductionId: string) => void
  sendChatMessage: (conversationId: string, text: string) => void
  startNewChat: (name: string, username: string, role: string) => string
  markAllNotificationsRead: () => void
  dismissNotification: (id: string) => void
  createPickingList: (requestId: string, assignedStaff?: string) => void
  assignPickingStaff: (taskId: string, staffName: string) => void
  startPickingTask: (taskId: string) => void
  confirmPickedQty: (taskId: string, qty: number) => void
  reportPickingDiscrepancy: (taskId: string, note: string) => void
  verifyPickingTask: (taskId: string) => void
  startPackingTask: (taskId: string) => void
  completePackingTask: (taskId: string) => void
  markReadyForDispatch: (taskId: string) => void
  completeFulfillmentTask: (taskId: string) => void
  fetchReports: (params: { period?: string; reportType?: string; category?: string }) => Promise<WarehouseReportsApi | null>
  createReplenishmentRequest: (payload: { items: string; quantities: string; purchasingOfficer?: string; notes?: string }) => Promise<void>
  receiveInboundGoods: (payload: { linkedReference: string; supplierName: string; notes?: string; lines: { sku: string; productName: string; orderedQty: number; receivedQty: number; batchNumber?: string }[] }) => Promise<void>
  createKpiRevisionRequest: (payload: { kpiCode: string; kpiName: string; currentTarget: number; requestedTarget: number; reason: string }) => Promise<void>
  createSupplyAdjustment: (payload: { product: string; currentQty?: string; requestedQty: string; deliveryFrequency?: string; effectiveDate?: string; reason: string }) => Promise<void>
  requestSopFollowUp: () => Promise<void>
}


const initialShelfRows: WarehouseShelfRow[] = [
  { id: 'A-R01-S03', locationCode: 'A-R01-S03', zoneCode: 'Zone A', zoneName: 'Zone A', zoneCategory: 'Fruits & Vegetables', rack: '01', shelf: '03', bin: 'Bin A01', product: 'Fresh Tomatoes · 60 kg', sku: 'SKU-FV-001', status: 'Occupied', staff: 'Nimal Perera' },
  { id: 'A-R02-S01', locationCode: 'A-R02-S01', zoneCode: 'Zone A', zoneName: 'Zone A', zoneCategory: 'Fruits & Vegetables', rack: '02', shelf: '01', bin: 'Bin A02', product: 'Fresh Tomatoes · 60 kg', sku: 'SKU-FV-001', status: 'Occupied', staff: 'Nimal Perera' },
  { id: 'A-R03-S02', locationCode: 'A-R03-S02', zoneCode: 'Zone A', zoneName: 'Zone A', zoneCategory: 'Fruits & Vegetables', rack: '03', shelf: '02', bin: 'Bin A03', product: 'No stock assigned', sku: '0 stock · usable shelf', status: 'Available', staff: 'Nimal Perera' },
  { id: 'B-R01-S02', locationCode: 'B-R01-S02', zoneCode: 'Zone B', zoneName: 'Zone B', zoneCategory: 'Meat & Seafood', rack: '01', shelf: '02', bin: 'Bin B04', product: 'Chicken Breast · 40 kg', sku: 'SKU-MF-004', status: 'Occupied', staff: 'Kasun Silva' },
  { id: 'B-R02-S04', locationCode: 'B-R02-S04', zoneCode: 'Zone B', zoneName: 'Zone B', zoneCategory: 'Meat & Seafood', rack: '02', shelf: '04', bin: 'Bin B05', product: 'No stock assigned', sku: '0 stock · usable shelf', status: 'Available', staff: 'Kasun Silva' },
  { id: 'C-R04-S05', locationCode: 'C-R04-S05', zoneCode: 'Zone C', zoneName: 'Zone C', zoneCategory: 'Grocery & Dry Products', rack: '04', shelf: '05', bin: 'Bin C05', product: 'Rice 5kg · 90 bags', sku: 'SKU-GR-012', status: 'Occupied', staff: 'Amali Fernando' },
  { id: 'H-R01-S04', locationCode: 'H-R01-S04', zoneCode: 'Zone H', zoneName: 'Zone H', zoneCategory: 'Personal Care & Health', rack: '01', shelf: '04', bin: 'Bin H04', product: 'Paracetamol · 120 packs', sku: 'SKU-MD-003', status: 'Occupied', staff: 'Dilini Jayasuriya' },
  { id: 'I-R02-S03', locationCode: 'I-R02-S03', zoneCode: 'Zone I', zoneName: 'Zone I', zoneCategory: 'Household Products', rack: '02', shelf: '03', bin: 'Bin I02', product: 'Paper Towels · 48 packs', sku: 'SKU-OG-008', status: 'Occupied', staff: 'Ruwan de Silva' },
]

function mapOverviewToZones(overview: WarehouseOverviewApi): StorageZone[] {
  return overview.zones.map((z) => ({
    id: z.id,
    name: z.name,
    code: z.code,
    category: z.category,
    totalCapacity: z.totalCapacity,
    occupiedPallets: z.occupiedPallets,
    capacityPercent: z.capacityPercent,
    temperature: z.temperature,
    aisles: z.aisles,
    assignedStaff: z.assignedStaff,
    status: z.status,
    description: z.description,
    emoji: z.emoji,
    totalShelves: z.totalShelves,
    occupiedShelves: z.occupiedShelves,
    availableShelves: z.availableShelves,
  }))
}

function mapOverviewToProducts(overview: WarehouseOverviewApi): WarehouseProduct[] {
  return overview.inventory.map((i) => ({
    sku: i.sku,
    name: i.name,
    category: i.category,
    zone: i.zoneName,
    rack: i.rack,
    bin: i.bin,
    stock: i.stockQty,
    reorder: i.reorderLevel,
    batch: i.batchNumber,
    expiry: i.expiryDate,
    unitPrice: i.unitPriceFormatted,
    status: i.managerStatus,
  }))
}

function mapOverviewToShelves(overview: WarehouseOverviewApi): WarehouseShelfRow[] {
  return overview.shelfLocations.map((s) => ({
    id: s.locationCode,
    locationCode: s.locationCode,
    zoneId: s.zoneId,
    zoneCode: s.zoneCode,
    zoneName: s.zoneName,
    zoneCategory: s.zoneCategory,
    rack: s.rack,
    shelf: s.shelf,
    bin: s.bin,
    product: s.assignedProductSummary,
    sku: s.assignedSkuSummary,
    status: s.status,
    staff: s.assignedStaff,
    version: s.version,
  }))
}

function mapOverviewToLogs(overview: WarehouseOverviewApi): WarehouseAuditLog[] {
  return overview.recentLogs.map((l) => {
    const validType: WarehouseAuditLog['type'] =
      l.type === 'Receipt' ||
      l.type === 'Dispatch' ||
      l.type === 'Adjustment' ||
      l.type === 'Relocation' ||
      l.type === 'Exception'
        ? l.type
        : 'Relocation'
    return {
      id: l.id,
      timestamp: new Date(l.createdAtUtc).toLocaleString(),
      type: validType,
      reference: l.reference,
      detail: l.detail,
      actor: l.actor,
      location: l.location,
    }
  })
}

export function WarehouseProvider({
  username = 'demo.pasindu',
  authToken,
  onThemeSync,
  onPasswordChanged,
  onExpired,
  children,
}: {
  username?: string
  authToken?: string
  onThemeSync?: (theme: 'light' | 'dark') => void
  onPasswordChanged?: () => void
  onExpired?: () => void
  children: ReactNode
}) {
  const isRealMode = Boolean(authToken)
  const prefix = `aurevix-wm-v2-${username}-`

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true)
  const [profile, setProfile] = useState<WarehouseManagerProfile>(() =>
    isRealMode
      ? {
          ...initialProfile,
          name: username,
          displayName: username,
          email: `${username}@aurevix.com`,
        }
      : loadStorage(prefix + 'profile', initialProfile)
  )
  const [products, setProducts] = useState<WarehouseProduct[]>(() =>
    isRealMode ? [] : loadStorage(prefix + 'products', initialProducts)
  )
  const [requests, setRequests] = useState<BranchRequest[]>(() =>
    isRealMode ? [] : loadStorage(prefix + 'requests', initialRequests)
  )
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>(() =>
    isRealMode ? [] : loadStorage(prefix + 'adjustments', initialAdjustments)
  )
  const [zones, setZones] = useState<StorageZone[]>(() => (isRealMode ? [] : initialZones))
  const [shelfLocations, setShelfLocations] = useState<WarehouseShelfRow[]>(() =>
    isRealMode ? [] : loadStorage(prefix + 'shelves', initialShelfRows)
  )
  const [realSummary, setRealSummary] = useState<WarehouseSummaryApi | null>(null)
  const [syncLoading, setSyncLoading] = useState<boolean>(isRealMode)
  const [syncError, setSyncError] = useState<string>('')
  const [exceptions, setExceptions] = useState<WarehouseException[]>(() =>
    isRealMode ? [] : loadStorage(prefix + 'exceptions', initialExceptions)
  )
  const [sopScorecards, setSopScorecards] = useState<ManagerSopScorecard[]>(() => (isRealMode ? [] : initialSopScorecards))
  const [sopDeductions, setSopDeductions] = useState<ManagerSopDeduction[]>(() =>
    isRealMode ? [] : loadStorage(prefix + 'sop-deductions', initialSopDeductions)
  )
  const [staff, setStaff] = useState<WarehouseStaffMember[]>(() => (isRealMode ? [] : initialStaff))
  const [logs, setLogs] = useState<WarehouseAuditLog[]>(() =>
    isRealMode ? [] : loadStorage(prefix + 'logs', initialLogs)
  )
  const [notifications, setNotifications] = useState<WarehouseNotification[]>(() => {
    if (isRealMode) return []
    const loaded = loadStorage(prefix + 'notifications', initialNotifications)
    const unread = loaded.filter((n: WarehouseNotification) => !n.read).length
    if (unread < 3) {
      return initialNotifications.map((n, i) => (i < 3 ? { ...n, read: false } : n))
    }
    return loaded
  })
  const [conversations, setConversations] = useState<WarehouseConversation[]>(() =>
    isRealMode ? [] : loadStorage(prefix + 'conversations', initialConversations)
  )
  const [pickingTasks, setPickingTasks] = useState<PickingTask[]>(() =>
    isRealMode ? [] : loadStorage(prefix + 'picking-tasks', initialPickingTasks)
  )
  const [replenishments, setReplenishments] = useState<ReplenishmentRequestApi[]>([])
  const [goodsReceipts, setGoodsReceipts] = useState<GoodsReceiptApi[]>([])
  const [inboundPurchaseOrders, setInboundPurchaseOrders] = useState<InboundPurchaseOrderApi[]>([])
  const [kpiRevisionRequests, setKpiRevisionRequests] = useState<KpiRevisionRequestApi[]>([])
  const [supplyAdjustments, setSupplyAdjustments] = useState<SupplyAdjustmentRequestApi[]>([])

  const applyOverview = useCallback((overview: WarehouseOverviewApi) => {
    setRealSummary(overview.summary)
    setZones(mapOverviewToZones(overview))
    setProducts(mapOverviewToProducts(overview))
    setShelfLocations(mapOverviewToShelves(overview))
    setLogs(mapOverviewToLogs(overview))
  }, [])

  const applyFullWorkspace = useCallback((ws: WarehouseFullWorkspaceApi) => {
    applyOverview(ws.overview)
    setRequests(ws.requests)
    setPickingTasks(ws.pickingTasks)
    setReplenishments(ws.replenishments ?? [])
    setGoodsReceipts(ws.goodsReceipts ?? [])
    setInboundPurchaseOrders(ws.inboundPurchaseOrders ?? [])
    setKpiRevisionRequests(ws.kpiRevisionRequests ?? [])
    setSupplyAdjustments(ws.supplyAdjustments ?? [])
    setAdjustments(ws.adjustments)
    setExceptions(
      ws.exceptions.map((e) => ({
        id: e.id,
        sku: e.sku,
        product: e.product,
        zone: e.zone,
        type: (e.type as WarehouseException['type']) || 'Damaged in transit',
        severity: e.severity,
        qty: e.qty,
        reportedDate: e.reportedDate,
        reportedBy: e.reportedBy,
        status: e.managerStatus,
        notes: e.notes,
        actionRequired: e.actionRequired,
      }))
    )
    setSopScorecards(
      ws.sopScorecards.map((s) => ({
        department: s.department,
        symbol: s.symbol,
        score: s.score,
        maxScore: s.maxScore,
        status: s.status,
        deductions: s.deductions,
        restored: s.restored,
        zones: s.zones,
        keyFocus: s.keyFocus,
      }))
    )
    setSopDeductions(
      ws.sopFindings.map((f) => ({
        id: f.id,
        criterion: f.criterion,
        department: f.department,
        zone: f.zone,
        marksDeducted: f.points,
        status: f.managerStatus,
        assignedStaff: f.assignedStaff,
        evidenceNote: f.evidenceNote,
      }))
    )
    setStaff(
      ws.staff.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        zone: m.zone,
        shift: m.shift,
        status: m.status,
        phone: m.phone,
        email: m.email,
        completedTasks: m.completedTasks,
      }))
    )
    setNotifications(
      ws.notifications.map((n) => ({
        id: n.id,
        title: n.title,
        detail: n.detail,
        time: n.time,
        tone: n.tone,
        read: n.read,
        page: n.page as WarehousePage | undefined,
      }))
    )
    setConversations(
      ws.conversations.map((c) => ({
        id: c.id,
        name: c.name,
        username: c.username,
        role: c.role,
        initials: c.initials,
        snippet: c.snippet,
        online: c.online,
        messages: c.messages.map((m) => ({
          id: m.id,
          from: m.from === 'me' ? 'me' : 'them',
          text: m.body,
          time: m.time,
        })),
      }))
    )
    setProfile({
      name: ws.profile.displayName || username,
      displayName: ws.profile.displayName || username,
      role: 'Warehouse Manager',
      employeeId: ws.profile.employeeId,
      facility: ws.profile.facility,
      facilityCode: ws.profile.facilityCode,
      email: ws.profile.email,
      phone: ws.profile.phone,
      address: ws.profile.address,
      joinedDate: ws.profile.joinedDate,
      shiftHours: ws.profile.shiftHours,
      photo: ws.profile.photo,
    })
    setNotificationsEnabled(ws.profile.notificationsEnabled ?? true)
    if (onThemeSync && (ws.profile.themePreference === 'light' || ws.profile.themePreference === 'dark')) {
      onThemeSync(ws.profile.themePreference)
    }
  }, [applyOverview, onThemeSync, username])

  const refreshWarehouse = useCallback(async () => {
    if (!authToken) return
    setSyncLoading(true)
    setSyncError('')
    try {
      const ws = await warehouseService.getFullWorkspace(authToken)
      applyFullWorkspace(ws)
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to load warehouse data.')
    } finally {
      setSyncLoading(false)
    }
  }, [authToken, applyFullWorkspace])

  useEffect(() => {
    if (!authToken) return
    let cancelled = false
    warehouseService
      .getFullWorkspace(authToken)
      .then((ws) => {
        if (!cancelled) {
          applyFullWorkspace(ws)
          setSyncError('')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSyncError(err instanceof Error ? err.message : 'Unable to load warehouse data.')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSyncLoading(false)
        }
      })
    const intervalId = window.setInterval(() => {
      if (cancelled || document.visibilityState !== 'visible') return
      void warehouseService
        .getFullWorkspace(authToken)
        .then((ws) => {
          if (!cancelled) applyFullWorkspace(ws)
        })
        .catch(() => { /* Silent background sync retry on next tick */ })
    }, 15000)
    return () => {
      cancelled = true
      window.clearInterval(intervalId)
    }
  }, [authToken, applyFullWorkspace])

  useEffect(() => {
    if (isRealMode) return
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
  }, [isRealMode, prefix, profile, products, requests, adjustments, shelfLocations, exceptions, sopDeductions, logs, notifications, conversations, pickingTasks])

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  )

  const value = useMemo<WarehouseStore>(
    () => ({
      profile,
      products,
      requests,
      adjustments,
      zones,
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
      isRealMode,
      realSummary,
      shelfLocations,
      syncLoading,
      syncError,
      username,
      notificationsEnabled,

      refreshWarehouse,

      async addShelfLocation(input) {
        if (authToken) {
          await warehouseService.createShelfLocation(authToken, input)
          await refreshWarehouse()
          return
        }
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

      async updateProfile(draft) {
        if (authToken) {
          const parts = (draft.displayName || draft.name || username).trim().split(/\s+/)
          await warehouseService.updateProfile(authToken, {
            firstName: parts[0] || username,
            middleName: '',
            lastName: parts.slice(1).join(' '),
            displayName: draft.displayName || draft.name || username,
            email: draft.email,
            phone: draft.phone,
            address: draft.address,
            city: 'Colombo',
            province: 'Western province',
            birth: '',
            nic: '',
            gender: '',
            homeTown: '',
            age: '',
            photo: draft.photo,
          })
          setProfile(draft)
          await refreshWarehouse()
          return
        }
        setProfile(draft)
      },

      async updatePreferences(prefs) {
        if (typeof prefs.notificationsEnabled === 'boolean') {
          setNotificationsEnabled(prefs.notificationsEnabled)
        }
        if (authToken) {
          const updated = await warehouseService.updatePreferences(authToken, prefs)
          setNotificationsEnabled(updated.notificationsEnabled ?? true)
        }
      },

      async changePassword(currentPassword, newPassword) {
        if (!authToken) {
          throw new Error('This Demo portal has no authenticated password service. No password was changed.')
        }
        const status = await warehouseService.changePassword(authToken, currentPassword, newPassword)
        if (status === 'unauthorized') {
          onExpired?.()
          throw new Error('Your session expired. Sign in again.')
        }
        if (onPasswordChanged) onPasswordChanged()
        else onExpired?.()
      },

      approveBranchRequest(requestId) {
        if (authToken) {
          void warehouseService.approveBranchRequest(authToken, requestId).then(() => refreshWarehouse())
          return
        }
        setRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, status: 'Approved' } : r))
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
              const department = matchedProd ? matchedProd.zone.split('·')[0].trim() : 'Zone C · Grocery & Dry Foods'
              const assignedStaffName = staff.find((s) => s.zone.toLowerCase().includes(department.toLowerCase().slice(0, 6)))?.name || 'Roshan Silva'
              return {
                id: `PKL-${target.id.replace('BREQ-', '')}-${String(idx + 1).padStart(2, '0')}`,
                requestId: target.id,
                branchName: target.branchName,
                branchCode: target.branchCode,
                department: matchedProd ? matchedProd.zone : 'Zone C · Grocery & Dry Foods',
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
        if (authToken) {
          void warehouseService.createPickingList(authToken, requestId, assignedStaffName).then(() => refreshWarehouse())
          return
        }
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
              department: matchedProd ? matchedProd.zone : 'Zone C · Grocery & Dry Foods',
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
        if (authToken) {
          void warehouseService.assignPickingStaff(authToken, taskId, staffName).then(() => refreshWarehouse())
          return
        }
        setPickingTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, assignedStaff: staffName } : t))
        )
      },

      startPickingTask(taskId) {
        if (authToken) {
          void warehouseService.startPickingTask(authToken, taskId).then(() => refreshWarehouse())
          return
        }
        setPickingTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: 'In Progress' } : t))
        )
      },

      confirmPickedQty(taskId, qty) {
        if (authToken) {
          void warehouseService.confirmPickedQty(authToken, taskId, qty).then(() => refreshWarehouse())
          return
        }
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
        if (authToken) {
          void warehouseService.reportPickingDiscrepancy(authToken, taskId, note).then(() => refreshWarehouse())
          return
        }
        setPickingTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status: 'Discrepancy', discrepancyNote: note } : t
          )
        )
      },

      verifyPickingTask(taskId) {
        if (authToken) {
          void warehouseService.verifyPickingTask(authToken, taskId).then(() => refreshWarehouse())
          return
        }
        setPickingTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: 'Picked' } : t))
        )
      },

      startPackingTask(taskId) {
        if (authToken) {
          void warehouseService.startPackingTask(authToken, taskId).then(() => refreshWarehouse())
          return
        }
        setPickingTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: 'Packing' } : t))
        )
      },

      completePackingTask(taskId) {
        if (authToken) {
          void warehouseService.completePackingTask(authToken, taskId).then(() => refreshWarehouse())
          return
        }
        const slipId = `PSL-${Date.now().toString().slice(-4)}`
        setPickingTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? { ...t, status: 'Packed', packingSlipId: t.packingSlipId || slipId }
              : t
          )
        )
      },

      markReadyForDispatch(taskId) {
        if (authToken) {
          void warehouseService.markReadyForDispatch(authToken, taskId).then(() => refreshWarehouse())
          return
        }
        setPickingTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status: 'Ready for Dispatch' } : t
          )
        )
      },

      completeFulfillmentTask(taskId) {
        if (authToken) {
          void warehouseService.completeFulfillmentTask(authToken, taskId).then(() => refreshWarehouse())
          return
        }
        setPickingTasks((prev) =>
          prev.map((t) => {
            if (t.id !== taskId) return t
            return { ...t, status: 'Completed' }
          })
        )
      },

      rejectBranchRequest(requestId, reason) {
        if (authToken) {
          void warehouseService.rejectBranchRequest(authToken, requestId, reason).then(() => refreshWarehouse())
          return
        }
        setRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, status: 'Rejected', remarks: reason } : r))
        )
      },

      createStockAdjustment(adj) {
        if (authToken) {
          void warehouseService
            .createAdjustment(authToken, {
              sku: adj.sku,
              product: adj.product,
              location: adj.location,
              recordedQty: adj.recordedQty,
              countedQty: adj.countedQty,
              reason: adj.reason,
              reportedBy: adj.reportedBy,
            })
            .then(() => refreshWarehouse())
          return
        }
        const id = `ADJ-WH-${Date.now().toString().slice(-3)}`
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
        if (authToken) {
          void warehouseService.approveAdjustment(authToken, adjId).then(() => refreshWarehouse())
          return
        }
        setAdjustments((prev) =>
          prev.map((a) => (a.id === adjId ? { ...a, status: 'Approved' } : a))
        )
        const target = adjustments.find((a) => a.id === adjId)
        if (target) {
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
        if (authToken) {
          void warehouseService.rejectAdjustment(authToken, adjId).then(() => refreshWarehouse())
          return
        }
        setAdjustments((prev) =>
          prev.map((a) => (a.id === adjId ? { ...a, status: 'Rejected' } : a))
        )
      },

      resolveException(excId, resolutionNotes) {
        if (authToken) {
          void warehouseService.resolveException(authToken, excId, resolutionNotes).then(() => refreshWarehouse())
          return
        }
        setExceptions((prev) =>
          prev.map((e) =>
            e.id === excId
              ? { ...e, status: 'Resolved', notes: e.notes + ' · Resolved: ' + resolutionNotes }
              : e
          )
        )
      },

      addExceptionNote(excId, note) {
        if (authToken) {
          void warehouseService.addExceptionNote(authToken, excId, note).then(() => refreshWarehouse())
          return
        }
        setExceptions((prev) =>
          prev.map((e) => (e.id === excId ? { ...e, notes: e.notes + ' | ' + note } : e))
        )
      },

      submitSopRestorationSignoff(deductionId) {
        if (authToken) {
          void warehouseService.signOffSop(authToken, deductionId).then(() => refreshWarehouse())
          return
        }
        setSopDeductions((prev) =>
          prev.map((d) => (d.id === deductionId ? { ...d, status: 'Verified & Restored' } : d))
        )
      },

      sendChatMessage(conversationId, text) {
        if (authToken) {
          void warehouseService.sendChatMessage(authToken, conversationId, text).then(() => refreshWarehouse())
          return
        }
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
        if (authToken) {
          void warehouseService.startChat(authToken, { name, username, role }).then(() => refreshWarehouse())
        }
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
        if (authToken) {
          void warehouseService.readAllNotifications(authToken).then(() => refreshWarehouse())
          return
        }
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      },

      dismissNotification(id) {
        if (authToken) {
          void warehouseService.dismissNotification(authToken, id).then(() => refreshWarehouse())
          return
        }
        setNotifications((prev) => prev.filter((n) => n.id !== id))
      },

      async fetchReports(params) {
        if (!authToken) return null
        return await warehouseService.getReports(authToken, params)
      },

      async createReplenishmentRequest(payload) {
        if (authToken) {
          await warehouseService.createReplenishmentRequest(authToken, payload)
          await refreshWarehouse()
          return
        }
        setReplenishments((prev) => [
          {
            id: `RPL-${2043 + prev.length}`,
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

      async receiveInboundGoods(payload) {
        if (authToken) {
          await warehouseService.receiveInboundGoods(authToken, payload)
          await refreshWarehouse()
          return
        }
        const total = payload.lines.reduce((s, l) => s + l.receivedQty, 0)
        setGoodsReceipts((prev) => [
          {
            ref: `RCV-${2043 + prev.length}`,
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

      async createKpiRevisionRequest(payload) {
        if (authToken) {
          await warehouseService.createKpiRevisionRequest(authToken, payload)
          await refreshWarehouse()
          return
        }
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
            createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
          ...prev,
        ])
      },

      async createSupplyAdjustment(payload) {
        if (authToken) {
          await warehouseService.createSupplyAdjustment(authToken, payload)
          await refreshWarehouse()
          return
        }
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

      async requestSopFollowUp() {
        if (authToken) {
          await warehouseService.requestSopFollowUp(authToken)
          await refreshWarehouse()
        }
      },
    }),
    [profile, products, requests, adjustments, zones, shelfLocations, exceptions, sopScorecards, sopDeductions, staff, logs, notifications, conversations, pickingTasks, replenishments, goodsReceipts, inboundPurchaseOrders, kpiRevisionRequests, supplyAdjustments, unreadNotificationsCount, isRealMode, realSummary, syncLoading, syncError, username, notificationsEnabled, refreshWarehouse, authToken, onPasswordChanged, onExpired]
  )

  return <WarehouseContext.Provider value={value}>{children}</WarehouseContext.Provider>
}

