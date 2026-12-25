import type {
  WarehouseManagerProfile,
  WarehouseStaffMember,
  WarehouseNotification,
  WarehouseConversation,
} from '../../types/warehouseTypes'

/* ========================================================
   INITIAL MOCK DATA (Matching Figma Central Warehouse)
   ======================================================== */

export const initialProfile: WarehouseManagerProfile = {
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

export const initialStaff: WarehouseStaffMember[] = [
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

export const initialNotifications: WarehouseNotification[] = [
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
    detail:
      'Zone E occupied capacity reached 91%. Relocate incoming frozen arrivals to Reefer Bay 2.',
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

export const initialConversations: WarehouseConversation[] = [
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
