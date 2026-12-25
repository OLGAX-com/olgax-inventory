import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { WarehouseStaffContext } from './warehouseStaffStore'
import {
  type CreateScannedStockItemInput,
  type SopChecklistItemApi,
  type WarehouseFullWorkspaceApi,
  type warehouseService,
  type WarehouseShelfLocationApi,
  type WarehouseSummaryApi,
  type WarehouseZoneApi,
} from '../../../services/api/warehouseService'
import { formatWarehouseLocalDateTime } from '../../warehouse/data/expiryRulesAndSpecs'

export type WarehouseStaffPage = 'home' | 'scan' | 'requests' | 'sop' | 'kpi' | 'exceptions' | 'locations' | 'profile' | 'settings' | 'chat'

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
  source: 'By Supplier' | 'Within the Warehouse' | 'Supplier arrival' | 'Stored stock' | (string & {})
  qty: number
  unit?: string
  department?: string
  reason?: string
  batch: string
  date: string
  createdAtUtc?: string
  reportedBy?: string
  reportedByName?: string
  status: 'Pending Review' | 'Task Issued' | 'Awaiting Action' | 'Resolved' | 'Approved' | 'Rejected'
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
  page?: string
}

const initialProducts: WarehouseProduct[] = [
  {
    sku: 'SKU-FV01',
    name: 'Fresh Organic Carrots 1kg',
    category: 'Fruits & Vegetables',
    barcode: '4790123456901',
    supplier: 'Highland Farms',
    stock: 50,
    batch: 'FV-1811',
    expiry: '2026-12-05',
    price: 'LKR 380',
    zone: 'Zone A',
    rack: 'Rack 01',
    bin: 'Bin A01',
    zoneEmoji: '🍎',
    status: 'Stored',
  },
  {
    sku: 'SKU-FV02',
    name: 'Red Gala Apples 1kg',
    category: 'Fruits & Vegetables',
    barcode: '4790123456902',
    supplier: 'Lanka Agro Fresh',
    stock: 65,
    batch: 'FV-1911',
    expiry: '2026-12-10',
    price: 'LKR 890',
    zone: 'Zone A',
    rack: 'Rack 02',
    bin: 'Bin A02',
    zoneEmoji: '🍎',
    status: 'Stored',
  },
  {
    sku: 'SKU-MS01',
    name: 'Fresh Chicken Breast Fillet 1kg',
    category: 'Meat & Seafood',
    barcode: '4790123456903',
    supplier: 'Bairaha Farms',
    stock: 35,
    batch: 'MS-2211',
    expiry: '2026-12-02',
    price: 'LKR 1,650',
    zone: 'Zone B',
    rack: 'Rack 01',
    bin: 'Bin B01',
    zoneEmoji: '🥩',
    status: 'Stored',
  },
  {
    sku: 'SKU-R25',
    name: 'Keeri Samba Rice 5kg',
    category: 'Grocery & Dry Products',
    barcode: '4790123456796',
    supplier: 'Lanka Foods',
    stock: 80,
    batch: 'R-2810',
    expiry: '2027-02-28',
    price: 'LKR 1,450',
    zone: 'Zone C',
    rack: 'Rack 01',
    bin: 'Bin C01',
    zoneEmoji: '🌾',
    status: 'Stored',
  },
  {
    sku: 'SKU-O02',
    name: 'Sun Cooking Oil 2L',
    category: 'Grocery & Dry Products',
    barcode: '4790123456840',
    supplier: 'Ceylon Foods',
    stock: 45,
    batch: 'O-3010',
    expiry: '2027-06-01',
    price: 'LKR 1,850',
    zone: 'Zone C',
    rack: 'Rack 02',
    bin: 'Bin C04',
    zoneEmoji: '🌻',
    status: 'Stored',
  },
  {
    sku: 'SKU-F20',
    name: 'Wheat Flour 2kg',
    category: 'Grocery & Dry Products',
    barcode: '4790123456857',
    supplier: 'Prima Ceylon',
    stock: 30,
    batch: 'F-1403',
    expiry: '2027-03-14',
    price: 'LKR 460',
    zone: 'Zone C',
    rack: 'Rack 01',
    bin: 'Bin C03',
    zoneEmoji: '🌾',
    status: 'Stored',
  },
  {
    sku: 'SKU-S14',
    name: 'White Sugar 1kg',
    category: 'Grocery & Dry Products',
    barcode: '4790123456864',
    supplier: 'Lanka Sugar',
    stock: 40,
    batch: 'S-1105',
    expiry: '2027-08-20',
    price: 'LKR 290',
    zone: 'Zone C',
    rack: 'Rack 02',
    bin: 'Bin C06',
    zoneEmoji: '🌾',
    status: 'Stored',
  },
  {
    sku: 'SKU-M01',
    name: 'Rich Life Fresh Milk',
    category: 'Dairy & Chilled Products',
    barcode: '4790123456789',
    supplier: 'Lanka Dairy Co.',
    stock: 24,
    batch: 'M-2710',
    expiry: '2026-10-27',
    price: 'LKR 390',
    zone: 'Zone D',
    rack: 'Rack 02',
    bin: 'Bin D02',
    zoneEmoji: '🥛',
    status: 'Needs Relocation',
  },
  {
    sku: 'SKU-Y12',
    name: 'Yoghurt Cups (Multipack)',
    category: 'Dairy & Chilled Products',
    barcode: '4790123456819',
    supplier: 'Lanka Dairy Co.',
    stock: 38,
    batch: 'Y-2610',
    expiry: '2026-10-28',
    price: 'LKR 720',
    zone: 'Zone D',
    rack: 'Rack 02',
    bin: 'Bin D03',
    zoneEmoji: '🥛',
    status: 'Stored',
  },
  {
    sku: 'SKU-FZ01',
    name: 'Frozen Green Peas 500g',
    category: 'Frozen Products',
    barcode: '4790123456904',
    supplier: 'CoolChain Lanka',
    stock: 40,
    batch: 'FZ-3010',
    expiry: '2027-05-15',
    price: 'LKR 540',
    zone: 'Zone E',
    rack: 'Rack 01',
    bin: 'Bin E01',
    zoneEmoji: '🧊',
    status: 'Stored',
  },
  {
    sku: 'SKU-BK01',
    name: 'Artisan Whole Wheat Bread 450g',
    category: 'Bakery & Prepared Food',
    barcode: '4790123456905',
    supplier: 'Ceylon Bakery Co.',
    stock: 28,
    batch: 'BK-2811',
    expiry: '2026-12-03',
    price: 'LKR 320',
    zone: 'Zone F',
    rack: 'Rack 01',
    bin: 'Bin F01',
    zoneEmoji: '🥖',
    status: 'Stored',
  },
  {
    sku: 'SKU-C01',
    name: 'Ceylon Coffee Beans 1kg',
    category: 'Beverages',
    barcode: '4790123456833',
    supplier: 'Hill Country Coffee',
    stock: 12,
    batch: 'C-2610',
    expiry: '2027-04-02',
    price: 'LKR 2,450',
    zone: 'Zone G',
    rack: 'Rack 01',
    bin: 'Bin G07',
    zoneEmoji: '🧃',
    status: 'Stored',
  },
  {
    sku: 'SKU-PC01',
    name: 'Herbal Aloe Vera Shampoo 400ml',
    category: 'Personal Care & Health',
    barcode: '4790123456906',
    supplier: 'Nature Care Lanka',
    stock: 32,
    batch: 'PC-1108',
    expiry: '2028-01-20',
    price: 'LKR 950',
    zone: 'Zone H',
    rack: 'Rack 01',
    bin: 'Bin H01',
    zoneEmoji: '🧴',
    status: 'Stored',
  },
  {
    sku: 'SKU-CL04',
    name: 'Bio Clean Cleaning Liquid',
    category: 'Household Products',
    barcode: '4790123456826',
    supplier: 'Clean Lanka Chemicals',
    stock: 12,
    batch: 'CL-2410',
    expiry: '2027-01-15',
    price: 'LKR 650',
    zone: 'Zone I',
    rack: 'Rack 01',
    bin: 'Bin I02',
    zoneEmoji: '🧼',
    status: 'Stored',
  },
  {
    sku: 'SKU-OP01',
    name: 'Heavy-Duty Storage Crate (20L)',
    category: 'Other Products',
    barcode: '4790123456907',
    supplier: 'Industrial Packs PLC',
    stock: 20,
    batch: 'OP-0509',
    expiry: '2030-12-31',
    price: 'LKR 1,200',
    zone: 'Zone J',
    rack: 'Rack 01',
    bin: 'Bin J01',
    zoneEmoji: '📦',
    status: 'Stored',
  },
]

const initialTasks: WarehouseTask[] = [
  {
    id: 'wt-1',
    title: 'Scan incoming cartons',
    detail: 'Receiving Bay A · Shipment IN-124',
    status: 'In Progress',
    tone: 'blue',
    reference: 'Shipment IN-124',
  },
  {
    id: 'wt-2',
    title: 'Put away new arrivals',
    detail: 'Storage Bin C-04 · 12 units',
    status: 'Pending',
    tone: 'amber',
    reference: 'LOC-REQ-025',
  },
  {
    id: 'wt-3',
    title: 'Inspect short-dated products',
    detail: '🥛 Zone D · Dairy batch',
    status: 'Pending',
    tone: 'amber',
    reference: 'Fresh Milk M-2710',
  },
  {
    id: 'wt-4',
    title: 'Confirm shelf stock count',
    detail: 'Aisle 05 · Dry goods',
    status: 'Completed',
    tone: 'green',
    reference: 'Sugar 1kg S-14',
  },
]

const initialActivities: WarehouseActivity[] = [
  {
    id: 'act-1',
    product: 'Keeri Samba Rice 5kg',
    sku: 'SKU-R25',
    action: 'Inbound scan',
    qty: 30,
    location: 'Receiving A',
    time: '09:42 AM',
    status: 'Scanned',
  },
  {
    id: 'act-2',
    product: 'Rich Life Fresh Milk',
    sku: 'SKU-M01',
    action: 'Bin transfer',
    qty: 24,
    location: '🥛 Zone D',
    time: '09:20 AM',
    status: 'Put Away',
  },
  {
    id: 'act-3',
    product: 'Bio Clean Cleaning Liquid',
    sku: 'SKU-CL04',
    action: 'Damage reported',
    qty: 2,
    location: 'Shelf I2',
    time: '08:50 AM',
    status: 'Flagged',
  },
  {
    id: 'act-4',
    product: 'White Sugar 1kg',
    sku: 'SKU-S14',
    action: 'Stock count',
    qty: 40,
    location: 'Aisle 05',
    time: '08:15 AM',
    status: 'Verified',
  },
]

const initialManagerInstructions: ManagerInstruction[] = [
  {
    id: 'inst-1',
    title: 'Return expired supplier delivery',
    product: 'Bottled Juice (BJ-0710) · 12 units',
    detail: 'Ceylon Beverages · PO-4582 · Expired 19 Oct 2026',
    tag: 'Return to Supplier',
    actionLabel: 'Acknowledge Return Task',
    tone: 'red',
    note: 'Hold at Receiving Bay A until pickup by Ceylon Beverages distributor.',
    acknowledged: false,
  },
  {
    id: 'inst-2',
    title: 'Remove expired warehouse stock',
    product: 'Fresh Cream (FC-0610) · 8 units',
    detail: 'Batch C-1910 · Expired 19 Oct 2026',
    tag: 'Dispose / Write-off',
    actionLabel: 'Acknowledge Disposal Task',
    tone: 'red',
    note: 'Isolate in designated hold bay pending destruction disposal record.',
    acknowledged: false,
  },
  {
    id: 'inst-3',
    title: 'Damage Removal',
    product: 'Cleaning Liquid · 2 leaking units',
    detail: 'Batch CL-2410 · Shelf I2',
    tag: 'Damage Removal',
    actionLabel: 'Acknowledge Damage Task',
    tone: 'blue',
    note: 'Wipe leak residue, secure intact bottles and isolate 2 leaking units in hold bay.',
    acknowledged: false,
  },
]

const initialRelocationTasks: RelocationTask[] = [
  {
    id: 'LOC-REQ-024',
    sku: 'SKU-M01',
    product: 'Fresh Milk',
    title: 'Move Fresh Milk to Cold Bin D05',
    sourceLocation: 'Zone D / Bin D02',
    destLocation: 'Zone D / Bin D05',
    qty: 24,
    batch: 'M-2710',
    status: 'Relocation requested',
    priorityTone: 'blue',
  },
  {
    id: 'LOC-REQ-025',
    sku: 'SKU-R25',
    product: 'Rice 5kg',
    title: 'Put received Rice into Bin C04',
    sourceLocation: 'Receiving Bay A',
    destLocation: 'Zone C / Bin C04',
    qty: 30,
    batch: 'R-2100',
    status: 'Putaway assigned',
    priorityTone: 'amber',
  },
]

const initialExceptions: WarehouseException[] = [
  {
    id: 'EXC-WH-041',
    sku: 'SKU-BJ01',
    product: 'Bottled Fruit Juice',
    type: 'Expired',
    source: 'Supplier arrival',
    qty: 12,
    batch: 'BJ-0710',
    date: '21 Oct · 10:15',
    status: 'Pending Review',
    note: 'During inbound check, 12 bottled juice units were found expired upon delivery.',
    supplier: 'Ceylon Beverages · PO-4582',
    expiryDate: '2026-10-19',
    location: 'Receiving Bay A',
  },
  {
    id: 'EXC-WH-038',
    sku: 'SKU-CR03',
    product: 'Fresh Cream',
    type: 'Expired',
    source: 'Stored stock',
    qty: 8,
    batch: 'C-1910',
    date: '20 Oct · 09:10',
    status: 'Task Issued',
    note: 'Batch quarantined. Manager issued disposal instruction.',
    location: 'Zone D / Rack 02',
  },
  {
    id: 'EXC-WH-036',
    sku: 'SKU-CL04',
    product: 'Cleaning Liquid',
    type: 'Damaged',
    source: 'Stored stock',
    qty: 2,
    batch: 'CL-2410',
    date: '20 Oct · 08:30',
    status: 'Awaiting Action',
    note: 'Two bottles leaking packaging on Shelf I2.',
    location: 'Zone I / Shelf I2',
  },
]

const initialChats: WarehouseChat[] = [
  {
    id: 'sahiru',
    name: 'Sahiru Sheyan',
    username: '@sahiru.sheyan',
    role: 'Warehouse Manager · Colombo',
    initials: 'SS',
    snippet: 'Thanks, I received the location move confirmation.',
    messages: [
      { id: 1, from: 'other', body: 'Hi Kapila, please move Fresh Milk stock to Bin D05.', time: '09:15 AM' },
      { id: 2, from: 'me', body: 'Noted. I will verify the batch and quantity.', time: '09:18 AM' },
      { id: 3, from: 'other', body: 'Please also isolate damaged units during scanning.', time: '09:25 AM' },
      { id: 4, from: 'me', body: 'Moved 24 units to D05 and reported 2 damaged items.', time: '09:34 AM' },
      { id: 5, from: 'other', body: 'Thanks, I received the location move confirmation.', time: '09:42 AM' },
    ],
  },
  {
    id: 'himath',
    name: 'Himath Kaveesha',
    username: '@himath.kaveesha',
    role: 'Admin',
    initials: 'HK',
    snippet: 'Warehouse staff access permissions verified.',
    messages: [
      { id: 1, from: 'other', body: 'Warehouse staff access permissions verified.', time: 'Yesterday' },
      { id: 2, from: 'me', body: 'Thank you Himath, barcode scanner working smoothly.', time: 'Yesterday' },
    ],
  },
  {
    id: 'amaya',
    name: 'Amaya Perera',
    username: '@amaya.perera',
    role: 'Assistant Manager',
    initials: 'AP',
    snippet: 'Please verify the PO-4582 supplier delivery.',
    messages: [
      { id: 1, from: 'other', body: 'Please verify the PO-4582 supplier delivery.', time: 'Mon' },
      { id: 2, from: 'me', body: 'Found 12 expired bottles; reported to Sahiru.', time: 'Mon' },
    ],
  },
  {
    id: 'supplier',
    name: 'Demo Supplier',
    username: '@demo.supplier',
    role: 'Supplier · Ceylon Beverages',
    initials: 'DS',
    snippet: 'Driver will pick up quarantined items tomorrow.',
    messages: [
      { id: 1, from: 'other', body: 'Driver will pick up quarantined items tomorrow.', time: 'Sun' },
    ],
  },
]

const initialProfile: WarehouseStaffProfile = {
  firstName: 'Kapila',
  middleName: '',
  lastName: 'Gamage',
  displayName: 'Kapila Gamage',
  birth: '1998-05-14',
  nic: '199813504928',
  gender: 'Male',
  homeTown: 'Colombo',
  age: '28 years',
  email: 'kapila.gamage@aurevix.com',
  mobile: '+94 71 892 4567',
  address: 'No. 45/2, Central Road, Baseline Junction',
  city: 'Colombo 09',
  province: 'Western Province',
  photo: '',
  employeeId: 'EMP-WH-028',
  facility: 'Central Warehouse · WH_001',
  shift: 'Day Shift (07:00 – 16:00)',
  assignedZones: 'Zone A & Zone C',
  joinedDate: '12 January 2022',
}

const initialNotifications: WarehouseNotification[] = [
  {
    id: 'wn-1',
    title: 'Stock receipt recorded',
    detail: 'Rice 5kg (SKU-R25): 30 units received. Batch R-2100 is ready for putaway.',
    time: 'Today · 9:42 AM',
    categoryAccent: '#0d9488',
    symbol: '✓',
    read: false,
  },
  {
    id: 'wn-2',
    title: 'Manager: Relocate Fresh Milk',
    detail: 'LOC-REQ-024: move 24 sealed units. Verify the barcode before confirming.',
    time: 'Today · 9:40 AM',
    categoryAccent: '#2563eb',
    symbol: '↗',
    read: false,
  },
  {
    id: 'wn-3',
    title: 'Manager: Supplier return task',
    detail: 'Bottled Juice (BJ-0710): 12 expired units on hold at Receiving Bay A.',
    time: 'Today · 9:15 AM',
    categoryAccent: '#dc5c64',
    symbol: '!',
    read: false,
  },
  {
    id: 'wn-4',
    title: 'Manager: Disposal task',
    detail: 'Fresh Cream (FC-0610): 8 expired units. Await disposal paperwork.',
    time: 'Today · 8:40 AM',
    categoryAccent: '#e59a31',
    symbol: '↗',
    read: false,
  },
  {
    id: 'wn-5',
    title: 'Manager: Damage removal task',
    detail: 'Cleaning Liquid (CL-2410): 2 leaking bottles on Shelf B2.',
    time: 'Today · 8:30 AM',
    categoryAccent: '#2563eb',
    symbol: '!',
    read: false,
  },
]

const initialSopScorecards: WarehouseSopDepartmentScore[] = [
  {
    department: 'Vegetable & Fresh Foods',
    symbol: '🍎',
    score: '19 / 25',
    status: 'Needs attention',
    movement: '25 base − 9 deductions + 3 restored',
    zones: 'Zone A · Fruits & Vegetables\nZone D · Dairy & Chilled Products',
    focus: 'Bulk-bin cleanliness, freshness and expiry checks.',
  },
  {
    department: 'Dry department',
    symbol: '🌾',
    score: '22 / 25',
    status: 'Improving',
    movement: '25 base − 5 deductions + 2 restored',
    zones:
      'Zone C · Grocery & Dry Products\nZone G · Beverages\nZone H · Personal Care & Health\nZone I · Household Products\nZone J · Other Products',
    focus: 'Date labels, pest checks and food/non-food separation.',
  },
  {
    department: 'Meat & Seafood',
    symbol: '🥩',
    score: '18 / 25',
    status: 'Critical findings',
    movement: '25 base − 7 deductions + 0 restored',
    zones: 'Zone B · Meat & Seafood\nZone E · Frozen Products',
    focus: 'Raw-product segregation, leakage and freezer records.',
  },
  {
    department: 'Hot Kitchen',
    symbol: '🥐',
    score: '21 / 25',
    status: 'Needs action',
    movement: '25 base − 4 deductions + 0 restored',
    zones: 'Zone F · Bakery & Prepared Food',
    focus: 'Preparation-area hygiene and completed shift checks.',
  },
]

const initialSopFindings: WarehouseSopFinding[] = [
  {
    id: 'SOP-F-01',
    title: 'Expired produce in bulk bin',
    reference: 'SOP-02 · Expiry control',
    department: 'Vegetable & Fresh Foods',
    zone: 'Zone A · Fruits & Vegetables',
    points: -5,
    status: 'Critical',
    actionLabel: 'Fix & submit  →',
    containmentAction: 'Immediately remove expired fruits to quarantine bin and document waste.',
  },
  {
    id: 'SOP-F-02',
    title: 'Household products beside food stock',
    reference: 'SOP-04 · Segregation',
    department: 'Dry department',
    zone: 'Zone I · Household Products',
    points: -2,
    status: 'Assigned',
    actionLabel: 'Fix & submit  →',
    containmentAction: 'Move bleach and chemical detergents to chemical rack I-04 away from cereals.',
  },
  {
    id: 'SOP-F-03',
    title: 'Raw seafood leakage risk',
    reference: 'SOP-05 · Safe separation',
    department: 'Meat & Seafood',
    zone: 'Zone B · Meat & Seafood',
    points: -4,
    status: 'Assigned',
    actionLabel: 'Fix & submit  →',
    containmentAction: 'Store in catch trays below poultry and disinfect bottom rack.',
  },
  {
    id: 'SOP-F-04',
    title: 'Freezer inspection log incomplete',
    reference: 'SOP-06 · Record keeping',
    department: 'Meat & Seafood',
    zone: 'Zone E · Frozen Products',
    points: -3,
    status: 'Awaiting admin review',
    actionLabel: 'View submission  →',
    evidenceNote: 'Digital temperature log sheet updated with morning and afternoon readings (-18°C).',
    evidenceSubmittedAt: '18 Nov, 16:40',
    containmentAction: 'Updated temperature chart attached to door and digital logger checked.',
  },
  {
    id: 'SOP-F-05',
    title: 'Handwashing check not recorded',
    reference: 'SOP-07 · Prep-area hygiene',
    department: 'Hot Kitchen',
    zone: 'Zone F · Bakery & Prepared Food',
    points: -4,
    status: 'Warning',
    actionLabel: 'Fix & submit  →',
    containmentAction: 'Re-fill hand sanitiser unit and sign morning hygiene checklist.',
  },
  {
    id: 'SOP-F-06',
    title: 'Bulk produce bins not clean',
    reference: 'SOP-01 · Bulk-bin hygiene',
    department: 'Vegetable & Fresh Foods',
    zone: 'Zone A · Fruits & Vegetables',
    points: -4,
    status: 'Verified correction',
    actionLabel: 'View verification  →',
    evidenceNote: 'All produce crates pressure-washed, sanitised and dried.',
    evidenceSubmittedAt: '17 Nov, 11:20',
  },
  {
    id: 'SOP-F-07',
    title: 'Date labels missing on stock',
    reference: 'SOP-03 · Date identification',
    department: 'Dry department',
    zone: 'Zone C · Grocery & Dry Products',
    points: -3,
    status: 'Verified correction',
    actionLabel: 'View verification  →',
    evidenceNote: 'All 40 cartons verified with printed expiry labels.',
    evidenceSubmittedAt: '17 Nov, 14:15',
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

type WarehouseApi = typeof warehouseService

export type StaffOperations = Pick<WarehouseFullWorkspaceApi,
  'pickingTasks' | 'adjustments' | 'adjustmentHistory' | 'scanIntakeHistory' | 'goodsReceipts' | 'replenishments' | 'inboundPurchaseOrders'> & {
  startPicking: (code: string) => Promise<boolean>
  confirmPicked: (code: string, qty: number, barcode: string) => Promise<boolean>
  discrepancy: (code: string, note: string) => Promise<boolean>
  startPacking: (code: string) => Promise<boolean>
  completePacking: (code: string) => Promise<boolean>
  reopenPacking: (code: string) => Promise<boolean>
  submitDispatch: (code: string) => Promise<boolean>
  adjust: (input: Parameters<WarehouseApi['createAdjustment']>[1]) => Promise<boolean>
  resubmitAdjustment?: (code: string, input: Parameters<WarehouseApi['createAdjustment']>[1]) => Promise<boolean>
  deleteAdjustment?: (code: string) => Promise<boolean>
  receive: (input: Parameters<WarehouseApi['receiveInboundGoods']>[1]) => Promise<boolean>
}

export type WarehouseStaffStore = {
  live?: StaffOperations
  demoPicking?: StaffOperations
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
    expiryDate?: string,
    category?: string,
    unitPriceLkr?: number,
    extraSpecs?: {
      brandName?: string
      manufacturer?: string
      netWeight?: string
      variant?: string
      countryOfRegistration?: string
      department?: string
      batchNumber?: string
    }
  ) => Promise<boolean | void> | void
  addScannedProduct: (input: CreateScannedStockItemInput) => Promise<WarehouseProduct | null>
  toggleTask: (id: string) => void | Promise<boolean>
  acknowledgeInstruction: (id: string) => void | Promise<boolean>
  confirmRelocation: (id: string) => void | Promise<boolean>
  addException: (ex: Omit<WarehouseException, 'id' | 'date' | 'status'>) => string | Promise<string>
  updateProfile: (draft: WarehouseStaffProfile) => Promise<void> | void
  updatePreferences: (prefs: { themePreference?: 'light' | 'dark'; notificationsEnabled?: boolean }) => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
  sendChatMessage: (chatId: string, body: string) => void
  startNewChat: (name: string, username: string, role: string) => string
  submitSopEvidence: (findingId: string, note: string) => void | Promise<boolean>
  acknowledgeSopFinding: (findingId: string) => void | Promise<boolean>
  toggleSopChecklist: (code: string) => Promise<boolean | void>
}



export function WarehouseStaffProvider({ username, children }: { username: string; children: ReactNode }) {
  const isRealMode = false
  const prefix = `aurevix-warehouse-staff-v1-${username}-`

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true)

  const [products, setProducts] = useState<WarehouseProduct[]>(() =>
    loadStorage(prefix + 'products', initialProducts)
  )
  const [zones] = useState<WarehouseZoneApi[]>([])
  const [shelfLocations] = useState<WarehouseShelfLocationApi[]>([])
  const [realSummary] = useState<WarehouseSummaryApi | null>(null)
  const [syncLoading] = useState<boolean>(isRealMode)
  const [syncError] = useState<string>('')
  const [tasks, setTasks] = useState<WarehouseTask[]>(() =>
    loadStorage(prefix + 'tasks', initialTasks)
  )
  const [activities, setActivities] = useState<WarehouseActivity[]>(() =>
    loadStorage(prefix + 'activities', initialActivities)
  )
  const [managerInstructions, setManagerInstructions] = useState<ManagerInstruction[]>(() =>
    loadStorage(prefix + 'instructions', initialManagerInstructions)
  )
  const [relocationTasks, setRelocationTasks] = useState<RelocationTask[]>(() =>
    loadStorage(prefix + 'relocations', initialRelocationTasks)
  )
  const [exceptions, setExceptions] = useState<WarehouseException[]>(() =>
    loadStorage(prefix + 'exceptions', initialExceptions)
  )
  const [chats, setChats] = useState<WarehouseChat[]>(() =>
    loadStorage(prefix + 'chats', initialChats)
  )
  const [profile, setProfile] = useState<WarehouseStaffProfile>(() => loadStorage(prefix + 'profile', initialProfile))
  const [notifications, setNotifications] = useState<WarehouseNotification[]>(() =>
    loadStorage(prefix + 'notifications', initialNotifications)
  )
  const [sopScorecards] = useState<WarehouseSopDepartmentScore[]>(() =>
    initialSopScorecards
  )
  const [sopFindings, setSopFindings] = useState<WarehouseSopFinding[]>(() =>
    loadStorage(prefix + 'sop-findings', initialSopFindings)
  )
  const [sopChecklist, setSopChecklist] = useState<SopChecklistItemApi[]>([])
  const [demoPickingTasks, setDemoPickingTasks] = useState<WarehouseFullWorkspaceApi['pickingTasks']>(() => [
    {
      id: 'PKL-1053-01',
      requestId: 'BREQ-1053',
      branchName: 'Negombo Branch',
      branchCode: 'BR_005',
      department: 'Zone C · Grocery & Dry Products',
      assignedStaff: '@' + username,
      productName: 'Keeri Samba Rice 5kg',
      sku: 'SKU-R25',
      barcode: '4790123456796',
      batchNumber: 'R-2810',
      expiryDate: '2027-02-28',
      storageLocation: 'Zone C · Grocery & Dry Products',
      rackShelf: 'Rack 04 · Bin C02',
      approvedQty: 25,
      pickedQty: 0,
      remainingQty: 25,
      status: 'Pending',
      progress: 0,
      fefoCompliant: true,
    },
    {
      id: 'PKL-1054-01',
      requestId: 'BREQ-1054',
      branchName: 'Kurunegala Branch',
      branchCode: 'BR_004',
      department: 'Zone D · Dairy & Chilled Products',
      assignedStaff: '@' + username,
      productName: 'Rich Life Fresh Milk 1L',
      sku: 'SKU-M01',
      barcode: '4790123456801',
      batchNumber: 'M-1102',
      expiryDate: '2027-01-30',
      storageLocation: 'Zone D · Dairy & Chilled Products',
      rackShelf: 'Rack 02 · Bin D01',
      approvedQty: 30,
      pickedQty: 0,
      remainingQty: 30,
      status: 'Pending',
      progress: 0,
      fefoCompliant: true,
    },
    {
      id: 'PKL-1055-01',
      requestId: 'BREQ-1055',
      branchName: 'Gampaha Branch',
      branchCode: 'BR_006',
      department: 'Zone D · Dairy & Chilled Products',
      assignedStaff: '@' + username,
      productName: 'Kotmale Set Yoghurt 80ml (8-pack)',
      sku: 'SKU-YGT',
      barcode: '4790123456803',
      batchNumber: 'Y-0912',
      expiryDate: '2027-01-12',
      storageLocation: 'Zone D · Dairy & Chilled Products',
      rackShelf: 'Rack 03 · Bin D04',
      approvedQty: 40,
      pickedQty: 25,
      remainingQty: 15,
      status: 'In Progress',
      progress: 63,
      fefoCompliant: true,
    },
    {
      id: 'PKL-1056-01',
      requestId: 'BREQ-1056',
      branchName: 'Panadura Branch',
      branchCode: 'BR_007',
      department: 'Zone D · Dairy & Chilled Products',
      assignedStaff: '@' + username,
      productName: 'Highland Salted Butter 200g',
      sku: 'SKU-BTR',
      barcode: '4790123456802',
      batchNumber: 'B-0411',
      expiryDate: '2027-03-10',
      storageLocation: 'Zone D · Dairy & Chilled Products',
      rackShelf: 'Rack 01 · Bin D02',
      approvedQty: 30,
      pickedQty: 30,
      remainingQty: 0,
      status: 'Packed',
      progress: 100,
      fefoCompliant: true,
      packingSlipId: 'PSL-1002',
    },
    {
      id: 'PKL-1057-01',
      requestId: 'BREQ-1057',
      branchName: 'Maharagama Branch',
      branchCode: 'BR_008',
      department: 'Zone C · Grocery & Dry Products',
      assignedStaff: '@' + username,
      productName: 'Prima Superior Wheat Flour 1kg',
      sku: 'SKU-FLR',
      barcode: '4790123456798',
      batchNumber: 'F-1208',
      expiryDate: '2027-06-15',
      storageLocation: 'Zone C · Grocery & Dry Products',
      rackShelf: 'Rack 05 · Bin C08',
      approvedQty: 35,
      pickedQty: 35,
      remainingQty: 0,
      status: 'Ready for Dispatch',
      progress: 100,
      fefoCompliant: true,
      packingSlipId: 'PSL-1003',
    },
    {
      id: 'PKL-1058-01',
      requestId: 'BREQ-1058',
      branchName: 'Matara Branch',
      branchCode: 'BR_009',
      department: 'Zone C · Grocery & Dry Products',
      assignedStaff: '@' + username,
      productName: 'Fortune Cooking Oil 1L Bottle',
      sku: 'SKU-OIL',
      barcode: '4790123456799',
      batchNumber: 'O-2204',
      expiryDate: '2027-08-20',
      storageLocation: 'Zone C · Grocery & Dry Products',
      rackShelf: 'Rack 02 · Bin C03',
      approvedQty: 20,
      pickedQty: 20,
      remainingQty: 0,
      status: 'Ready for Dispatch',
      progress: 100,
      fefoCompliant: true,
      packingSlipId: 'PSL-1004',
    },
    {
      id: 'PKL-1059-01',
      requestId: 'BREQ-1059',
      branchName: 'Nugegoda Branch',
      branchCode: 'BR_010',
      department: 'Zone C · Grocery & Dry Products',
      assignedStaff: '@' + username,
      productName: 'Red Split Dhal (Mysore) 1kg',
      sku: 'SKU-DHL',
      barcode: '4790123456800',
      batchNumber: 'D-3105',
      expiryDate: '2027-07-18',
      storageLocation: 'Zone C · Grocery & Dry Products',
      rackShelf: 'Rack 06 · Bin C06',
      approvedQty: 40,
      pickedQty: 40,
      remainingQty: 0,
      status: 'Completed',
      progress: 100,
      fefoCompliant: true,
      packingSlipId: 'PSL-1005',
    },
    {
      id: 'PKL-1060-01',
      requestId: 'BREQ-1060',
      branchName: 'Wattala Branch',
      branchCode: 'BR_011',
      department: 'Zone G · Beverages',
      assignedStaff: '@' + username,
      productName: 'Zesta Premium BOPF Tea 200g',
      sku: 'SKU-TEA',
      barcode: '4790123456808',
      batchNumber: 'T-1190',
      expiryDate: '2027-09-25',
      storageLocation: 'Zone G · Beverages',
      rackShelf: 'Rack 01 · Bin G01',
      approvedQty: 25,
      pickedQty: 25,
      remainingQty: 0,
      status: 'Completed',
      progress: 100,
      fefoCompliant: true,
      packingSlipId: 'PSL-1006',
    },
  ])

  const refreshStaffWarehouse = useCallback(async () => {}, [])
  useEffect(() => {
    try {
      window.localStorage.setItem(prefix + 'products', JSON.stringify(products))
      window.localStorage.setItem(prefix + 'tasks', JSON.stringify(tasks))
      window.localStorage.setItem(prefix + 'activities', JSON.stringify(activities))
      window.localStorage.setItem(prefix + 'instructions', JSON.stringify(managerInstructions))
      window.localStorage.setItem(prefix + 'relocations', JSON.stringify(relocationTasks))
      window.localStorage.setItem(prefix + 'exceptions', JSON.stringify(exceptions))
      window.localStorage.setItem(prefix + 'chats', JSON.stringify(chats))
      window.localStorage.setItem(prefix + 'profile', JSON.stringify(profile))
      window.localStorage.setItem(prefix + 'notifications', JSON.stringify(notifications))
      window.localStorage.setItem(prefix + 'sop-findings', JSON.stringify(sopFindings))
    } catch {
      /* optional storage */
    }
  }, [prefix, products, tasks, activities, managerInstructions, relocationTasks, exceptions, chats, profile, notifications, sopFindings])

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications])

  const value = useMemo<WarehouseStaffStore>(
    () => ({
      products,
      zones,
      shelfLocations,
      realSummary,
      isRealMode,
      syncLoading,
      syncError,
      tasks,
      activities,
      managerInstructions,
      relocationTasks,
      exceptions,
      chats,
      profile,
      username,
      notificationsEnabled,
      notifications,
      unreadCount,
      sopScorecards,
      sopFindings,
      sopChecklist,
      refreshStaffWarehouse,
      markNotificationsAllRead() {
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      },
      dismissNotification(id: string) {
        setNotifications((prev) => prev.filter((n) => n.id !== id))
      },
      async addScannedProduct(input) {
        const zoneLookup: Record<string, { name: string; category: string; emoji: string }> = {
          'ZONE-A': { name: 'Zone A · Fruits & Vegetables', category: 'Fruits & Vegetables', emoji: '🍎' },
          'ZONE-B': { name: 'Zone B · Meat & Seafood', category: 'Meat & Seafood', emoji: '🥩' },
          'ZONE-C': { name: 'Zone C · Grocery & Dry Products', category: 'Grocery & Dry Products', emoji: '🌾' },
          'ZONE-D': { name: 'Zone D · Dairy & Chilled Products', category: 'Dairy & Chilled Products', emoji: '🥛' },
          'ZONE-E': { name: 'Zone E · Frozen Products', category: 'Frozen Products', emoji: '🧊' },
          'ZONE-F': { name: 'Zone F · Bakery & Prepared Food', category: 'Bakery & Prepared Food', emoji: '🥖' },
          'ZONE-G': { name: 'Zone G · Beverages', category: 'Beverages', emoji: '🧃' },
          'ZONE-H': { name: 'Zone H · Personal Care & Health', category: 'Personal Care & Health', emoji: '🧼' },
          'ZONE-I': { name: 'Zone I · Household Products', category: 'Household Products', emoji: '🧹' },
          'ZONE-J': { name: 'Zone J · Other Products', category: 'Other Products', emoji: '📦' },
        }
        const skuUpper = input.sku.trim().toUpperCase()
        const barcodeTrim = input.barcode.trim()
        if (products.some((p) => p.sku.toUpperCase() === skuUpper)) {
          throw new Error(`SKU '${skuUpper}' already exists in inventory.`)
        }
        if (products.some((p) => p.barcode === barcodeTrim)) {
          throw new Error(`Barcode '${barcodeTrim}' is already assigned to an existing item.`)
        }
        const zInfo = zoneLookup[input.zoneCode] ?? { name: input.zoneCode, category: input.category || 'General Storage', emoji: '📦' }
        const created: WarehouseProduct = {
          sku: skuUpper,
          name: input.name.trim(),
          category: input.category?.trim() || zInfo.category,
          barcode: barcodeTrim,
          supplier: input.supplier?.trim() || 'Scanned Inbound',
          stock: input.stockQty,
          batch: input.batchNumber?.trim() || `SCN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
          expiry: input.expiryDate?.trim() || '2027-12-31',
          price: `LKR ${(input.unitPriceLkr ?? 0).toLocaleString()}`,
          zone: zInfo.name,
          zoneCode: input.zoneCode,
          rack: input.locationCode ? input.locationCode.split('-')[1] || 'Rack 01' : 'Receiving',
          bin: input.locationCode || 'Staging',
          zoneEmoji: zInfo.emoji,
          status: input.locationCode && input.stockQty > 0 ? 'Stored' : 'Awaiting Putaway',
        }
        setProducts((prev) => [created, ...prev])
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        setActivities((prev) => [
          {
            id: `act-${Date.now()}`,
            product: created.name,
            sku: created.sku,
            action: 'Scan & Add',
            qty: created.stock,
            location: `${created.zone} / ${created.bin}`,
            time,
            status: 'Scanned',
          },
          ...prev,
        ])
        return created
      },
      async updateStock(sku: string, newQty: number, destBin?: string, _version?: number, expiryDate?: string, category?: string, unitPriceLkr?: number) {
        setProducts((prev) => {
          const idx = prev.findIndex((p) => p.sku === sku)
          if (idx < 0) return prev
          const existing = prev[idx]
          const updated = {
            ...existing,
            stock: newQty,
            bin: destBin || existing.bin,
            expiry: expiryDate || existing.expiry,
            category: category || existing.category,
            price: typeof unitPriceLkr === 'number' && unitPriceLkr >= 0 ? `LKR ${unitPriceLkr.toLocaleString()}` : existing.price,
            status: 'Stored' as const,
          }
          const rest = prev.filter((_, i) => i !== idx)
          return [updated, ...rest]
        })
        const target = products.find((p) => p.sku === sku)
        if (target) {
          const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          setActivities((prev) => [
            {
              id: `act-${Date.now()}`,
              product: target.name,
              sku: target.sku,
              action: 'Stock receipt',
              qty: newQty,
              location: destBin ? `${target.zone} / ${destBin}` : `${target.zone} / ${target.bin}`,
              time,
              status: 'Received',
            },
            ...prev,
          ])
        }
      },
      toggleTask(id: string) {
        setTasks((prev) =>
          prev.map((t) => {
            if (t.id === id) {
              const nextStatus = t.status === 'Completed' ? 'In Progress' : 'Completed'
              return {
                ...t,
                status: nextStatus,
                tone: nextStatus === 'Completed' ? 'green' : 'blue',
              }
            }
            return t
          })
        )
      },
      acknowledgeInstruction(id: string) {
        setManagerInstructions((prev) =>
          prev.map((inst) => (inst.id === id ? { ...inst, acknowledged: true } : inst))
        )
      },
      confirmRelocation(id: string) {
        setRelocationTasks((prev) =>
          prev.map((req) => (req.id === id ? { ...req, status: 'Completed' } : req))
        )
        const found = relocationTasks.find((r) => r.id === id)
        if (found) {
          const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          setActivities((prev) => [
            {
              id: `act-${Date.now()}`,
              product: found.product,
              sku: found.sku,
              action: 'Location move',
              qty: found.qty,
              location: found.destLocation,
              time,
              status: 'Put Away',
            },
            ...prev,
          ])
        }
      },
      addException(ex) {
        const id = `EXC-WH-${Date.now().toString().slice(-4)}`
        const createdAtUtc = new Date().toISOString()
        const date = formatWarehouseLocalDateTime(createdAtUtc)
        const staffFullName =
          profile.displayName?.trim() ||
          [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() ||
          username
        const newRecord: WarehouseException = {
          ...ex,
          id,
          date,
          createdAtUtc,
          reportedBy: username,
          reportedByName: staffFullName,
          status: 'Pending Review',
        }
        setExceptions((prev) => [newRecord, ...prev])
        setActivities((prev) => [
          {
            id: `act-${Date.now()}`,
            product: ex.product,
            sku: ex.sku,
            action: `${ex.type} report`,
            qty: ex.qty,
            location: ex.location || 'Warehouse',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            status: 'Flagged',
          },
          ...prev,
        ])
        return id
      },
      async updateProfile(draft) {
        setProfile(draft)
      },
      async updatePreferences(prefs) {
        if (typeof prefs.notificationsEnabled === 'boolean') {
          setNotificationsEnabled(prefs.notificationsEnabled)
        }
      },
      async changePassword() { throw new Error('Password changes require a real account.') },
      sendChatMessage(chatId: string, body: string) {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        setChats((prev) =>
          prev.map((c) => {
            if (c.id === chatId) {
              const newMsg: WarehouseChatMessage = {
                id: Date.now(),
                from: 'me',
                body,
                time,
              }
              return {
                ...c,
                snippet: body,
                messages: [...c.messages, newMsg],
              }
            }
            return c
          })
        )
      },
      startNewChat(name: string, username: string, role: string) {
        const id = username.replace('@', '').toLowerCase()
        const existing = chats.find((c) => c.id === id || c.username.toLowerCase() === username.toLowerCase())
        if (existing) {
          return existing.id
        }
        const initials = name
          .split(' ')
          .map((w) => w[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()
        const newChatObj: WarehouseChat = {
          id,
          name,
          username,
          role,
          initials,
          snippet: 'Chat conversation started.',
          messages: [
            {
              id: 1,
              from: 'me',
              body: `Hello ${name}, starting private conversation.`,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ],
        }
        setChats((prev) => [newChatObj, ...prev])
        return id
      },
      submitSopEvidence(findingId: string, note: string) {
        const timeStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ', ' +
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        setSopFindings((prev) =>
          prev.map((f) => {
            if (f.id === findingId) {
              return {
                ...f,
                status: 'Awaiting admin review',
                actionLabel: 'View submission  →',
                evidenceNote: note,
                evidenceSubmittedAt: timeStr,
              }
            }
            return f
          })
        )
        const target = sopFindings.find((f) => f.id === findingId)
        if (target) {
          setActivities((prev) => [
            {
              id: `act-sop-${Date.now()}`,
              product: target.title,
              sku: target.reference,
              action: 'SOP Evidence Submitted',
              qty: 1,
              location: target.zone,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              status: 'Verified',
            },
            ...prev,
          ])
        }
      },
      acknowledgeSopFinding(findingId: string) {
        setSopFindings((prev) =>
          prev.map((f) => {
            if (f.id === findingId && (f.status === 'Critical' || f.status === 'Warning')) {
              return {
                ...f,
                status: 'Assigned',
              }
            }
            return f
          })
        )
      },
      async toggleSopChecklist(code: string) {
        setSopChecklist((prev) =>
          prev.map((c) => (c.code === code ? { ...c, isChecked: !c.isChecked } : c))
        )
      },
      demoPicking: {
        pickingTasks: demoPickingTasks,
        adjustments: [],
        goodsReceipts: [],
        replenishments: [],
        inboundPurchaseOrders: [],
        async startPicking(code) {
          setDemoPickingTasks((prev) => prev.map((t) => (t.id === code ? { ...t, status: 'In Progress' } : t)))
          return true
        },
        async confirmPicked(code, pickedQty) {
          setDemoPickingTasks((prev) =>
            prev.map((t) => {
              if (t.id !== code) return t
              const clamped = Math.min(t.approvedQty, Math.max(t.pickedQty, pickedQty))
              const rem = Math.max(0, t.approvedQty - clamped)
              const prog = t.approvedQty > 0 ? Math.round((clamped / t.approvedQty) * 100) : 100
              return { ...t, pickedQty: clamped, remainingQty: rem, progress: prog, status: rem === 0 ? 'Picked' : 'In Progress' }
            })
          )
          return true
        },
        async discrepancy(code, note) {
          setDemoPickingTasks((prev) =>
            prev.map((t) => (t.id === code ? { ...t, status: 'Discrepancy', discrepancyNote: note } : t))
          )
          return true
        },
        async startPacking(code) {
          setDemoPickingTasks((prev) => prev.map((t) => (t.id === code ? { ...t, status: 'Packing' } : t)))
          return true
        },
        async completePacking(code) {
          const slip = `PSL-${1001 + demoPickingTasks.filter((t) => t.packingSlipId).length}`
          setDemoPickingTasks((prev) =>
            prev.map((t) => (t.id === code ? { ...t, status: 'Packed', packingSlipId: t.packingSlipId || slip } : t))
          )
          return true
        },
        async reopenPacking(code) {
          setDemoPickingTasks((prev) => prev.map((t) => (t.id === code ? { ...t, status: 'Packing' } : t)))
          return true
        },
        async submitDispatch(code) {
          setDemoPickingTasks((prev) =>
            prev.map((t) => (t.id === code ? { ...t, status: 'Ready for Dispatch' } : t))
          )
          return true
        },
        async adjust() { return true },
        async receive() { return true },
      },
    }),
    [
      products,
      zones,
      shelfLocations,
      realSummary,
      isRealMode,
      username,
      notificationsEnabled,
      syncLoading,
      syncError,
      tasks,
      activities,
      managerInstructions,
      relocationTasks,
      exceptions,
      chats,
      profile,
      notifications,
      unreadCount,
      sopScorecards,
      sopFindings,
      sopChecklist,
      demoPickingTasks,
      refreshStaffWarehouse,
    ]
  )

  return <WarehouseStaffContext.Provider value={value}>{children}</WarehouseStaffContext.Provider>
}

