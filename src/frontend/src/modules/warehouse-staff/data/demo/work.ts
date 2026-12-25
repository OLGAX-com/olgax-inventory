import type { ExceptionDraft } from '../../components/exceptions/exceptionReport'
import type {
  WarehouseTask,
  WarehouseActivity,
  ManagerInstruction,
  RelocationTask,
  WarehouseException,
} from '../../types/warehouseStaffTypes'

export const initialTasks: WarehouseTask[] = [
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

export const initialActivities: WarehouseActivity[] = [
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

export const initialManagerInstructions: ManagerInstruction[] = [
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

export const initialRelocationTasks: RelocationTask[] = [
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

export const initialExceptions: WarehouseException[] = [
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

/** The report form starts with an example in Demo mode. */
export const demoExceptionDraft: ExceptionDraft = {
  source: 'Stored stock',
  type: 'Expired',
  sku: 'SKU-CL04',
  batch: 'BJ-0710',
  quantity: '12',
  expiryDate: '2026-10-19',
  supplier: 'Ceylon Beverages · PO-4582',
  note: 'During the inbound check, 12 bottled juice units were found expired upon delivery.',
}

export const demoMovements = [
  {
    product: 'SKU-S14 · Sugar 1kg',
    movement: 'Zone C / Bin C02 → Zone C / Bin C06',
    quantity: '40 units',
  },
  {
    product: 'SKU-CL04 · Bio Clean Liquid',
    movement: 'Zone I / Bin I02 → Zone I / Bin I04',
    quantity: '2 units',
  },
  {
    product: 'SKU-FV01 · Fresh Carrots 1kg',
    movement: 'Receiving Bay A → Zone A / Bin A01',
    quantity: '30 units',
  },
]
