// STAFF_NOTIFICATION_LOGIN_RESET_V3: Session-scoped Staff notifications.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { StaffContext, type StaffStore } from './staffStore'
import type {
  StaffProduct,
  StaffRequest,
  StaffException,
  StaffActivity,
  StaffChat,
  StaffProfile,
  StaffTask,
} from '../types/staffTypes'

const products: StaffProduct[] = [
  {
    sku: 'SKU-M01',
    name: 'Fresh Milk',
    category: 'Dairy',
    barcode: '4790123456789',
    supplier: 'Lanka Dairy Co.',
    stock: 24,
    batch: 'M-2710',
    expiry: '2026-10-27',
    price: 'LKR 390',
  },
  {
    sku: 'SKU-R25',
    name: 'White Rice',
    category: 'Grains',
    barcode: '4790123456796',
    supplier: 'Lanka Grains',
    stock: 50,
    batch: 'R-2810',
    expiry: '2027-02-28',
    price: 'LKR 280',
  },
  {
    sku: 'SKU-Y12',
    name: 'Yoghurt Cups',
    category: 'Dairy',
    barcode: '4790123456819',
    supplier: 'Lanka Dairy Co.',
    stock: 38,
    batch: 'Y-2610',
    expiry: '2026-10-28',
    price: 'LKR 120',
  },
  {
    sku: 'SKU-CL04',
    name: 'Cleaning Liquid',
    category: 'Household',
    barcode: '4790123456826',
    supplier: 'Clean Lanka',
    stock: 12,
    batch: 'CL-2410',
    expiry: '2027-01-15',
    price: 'LKR 650',
  },
  {
    sku: 'SKU-C01',
    name: 'Coffee Beans',
    category: 'Beverages',
    barcode: '4790123456833',
    supplier: 'Hill Country Coffee',
    stock: 12,
    batch: 'C-2610',
    expiry: '2027-04-02',
    price: 'LKR 1,450',
  },
  {
    sku: 'SKU-O02',
    name: 'Cooking Oil',
    category: 'Grocery',
    barcode: '4790123456840',
    supplier: 'Ceylon Foods',
    stock: 45,
    batch: 'O-3010',
    expiry: '2027-06-01',
    price: 'LKR 850',
  },
]
const seedRequests: StaffRequest[] = [
  {
    id: 'REQ-024',
    sku: 'SKU-M01',
    product: 'Fresh Milk',
    qty: 60,
    priority: 'High',
    date: '20 Oct · 09:40',
    status: 'Pending',
    note: 'Shelf A3 replenishment',
  },
  {
    id: 'REQ-021',
    sku: 'SKU-C01',
    product: 'Coffee Beans',
    qty: 36,
    priority: 'High',
    date: '19 Oct · 14:20',
    status: 'Approved',
    note: 'Demand increased',
  },
  {
    id: 'REQ-018',
    sku: 'SKU-Y12',
    product: 'Yoghurt Cups',
    qty: 80,
    priority: 'Medium',
    date: '18 Oct · 10:15',
    status: 'Reviewed',
    note: 'Next stock cycle',
  },
]
const seedExceptions: StaffException[] = [
  {
    id: 'EXC-031',
    product: 'Cleaning Liquid',
    sku: 'SKU-CL04',
    type: 'Damaged',
    qty: 2,
    date: '21 Oct · 10:15',
    status: 'Sent to Manager',
    batch: 'CL-2410',
    note: 'Two bottles leaking, shelf B2',
  },
  {
    id: 'EXC-029',
    product: 'Fresh Cream',
    sku: 'SKU-CR03',
    type: 'Expired',
    qty: 8,
    date: '20 Oct · 09:10',
    status: 'Under Review',
    batch: 'C-1910',
    note: 'Batch quarantined',
  },
  {
    id: 'EXC-028',
    product: 'Fresh Milk',
    sku: 'SKU-M01',
    type: 'Near Expiry',
    qty: 24,
    date: '20 Oct · 08:20',
    status: 'Manager Replied',
    batch: 'M-2710',
    note: 'Priority review required',
  },
]
const seedActivities: StaffActivity[] = [
  {
    id: 'a1',
    product: 'Fresh Milk',
    sku: 'SKU-M01',
    action: 'Stock count updated',
    qty: 24,
    time: '09:42 AM',
    status: 'Completed',
  },
  {
    id: 'a2',
    product: 'White Rice',
    sku: 'SKU-R25',
    action: 'Product scanned',
    qty: 10,
    time: '09:18 AM',
    status: 'Completed',
  },
  {
    id: 'a3',
    product: 'Yoghurt Cups',
    sku: 'SKU-Y12',
    action: 'Near-expiry report',
    qty: 8,
    time: '08:55 AM',
    status: 'Submitted',
  },
  {
    id: 'a4',
    product: 'Cleaning Liquid',
    sku: 'SKU-CL04',
    action: 'Damage recorded',
    qty: 2,
    time: '08:31 AM',
    status: 'Submitted',
  },
]
const seedTasks: StaffTask[] = [
  {
    id: 't1',
    title: 'Scan morning shelf inventory',
    detail: 'Grocery aisle · 18 items',
    status: 'In progress',
    tone: 'blue',
  },
  {
    id: 't2',
    title: 'Check near-expiry dairy items',
    detail: 'Fresh Milk · 24 units',
    status: 'Pending',
    tone: 'amber',
  },
  {
    id: 't3',
    title: 'Record damaged stock',
    detail: 'Warehouse return shelf',
    status: 'Pending',
    tone: 'amber',
  },
  {
    id: 't4',
    title: 'Update newly received products',
    detail: 'New stock · 12 items',
    status: 'Completed',
    tone: 'green',
  },
]
const seedChats: StaffChat[] = [
  {
    id: 'sandeepa',
    name: 'Sandeepa Dilmina',
    username: '@sandeepa.dilmina',
    role: 'Branch Manager · Moratuwa',
    snippet: 'Please check today’s low-stock list.',
    messages: [
      {
        id: 1,
        from: 'other',
        body: 'Hi Nimal, please verify the Fresh Milk stock today.',
        time: '09:18 AM',
      },
      { id: 2, from: 'me', body: 'Good morning! The stock is down to 24 units.', time: '09:22 AM' },
      {
        id: 3,
        from: 'other',
        body: 'Thanks. Please send a low-stock request and check damaged stock.',
        time: '09:27 AM',
      },
      {
        id: 4,
        from: 'me',
        body: 'REQ-024 sent. I also isolated 2 damaged Cleaning Liquid bottles.',
        time: '09:34 AM',
      },
      {
        id: 5,
        from: 'other',
        body: 'Received. I will review both the request and exception report.',
        time: '09:42 AM',
      },
    ],
  },
  {
    id: 'himath',
    name: 'Himath Kaveesha',
    username: '@himath.kaveesha',
    role: 'Admin',
    snippet: 'Access review completed.',
    messages: [{ id: 1, from: 'other', body: 'Access review completed.', time: 'Yesterday' }],
  },
  {
    id: 'amaya',
    name: 'Amaya Perera',
    username: '@amaya.perera',
    role: 'Assistant Manager',
    snippet: 'Thanks for the update.',
    messages: [{ id: 1, from: 'other', body: 'Thanks for the update.', time: 'Mon' }],
  },
  {
    id: 'supplier',
    name: 'Demo Supplier',
    username: '@demo.supplier',
    role: 'Supplier',
    snippet: 'Quotation details received.',
    messages: [{ id: 1, from: 'other', body: 'Quotation details received.', time: 'Sun' }],
  },
]
const seedProfile: StaffProfile = {
  firstName: 'Nimal',
  middleName: '',
  lastName: 'Kariyawasam',
  displayName: 'Nimal Kariyawasam',
  birth: '2004-09-20',
  nic: '199712345678',
  gender: 'Male',
  homeTown: 'Moratuwa',
  age: '22 years',
  email: 'nimal.kariyawasam@gmail.com',
  mobile: '+94 77 123 4567',
  address: 'No. 18, Galle Road',
  city: 'Moratuwa',
  province: 'Western Province',
  photo: '',
}
// AUREVIX_STAFF_USERNAME_MIGRATION_V1: keep prior Staff demo records after sign-in rename.
const NEW_STAFF_DATA_PREFIX = 'aurevix-branch-staff-v1-nimal.kariyawasam-'
const OLD_STAFF_DATA_PREFIX = 'aurevix-branch-staff-v1-demo.ishara-'
function load<T>(key: string, fallback: T): T {
  try {
    let value = window.localStorage.getItem(key)
    if (
      value === null &&
      key.startsWith(NEW_STAFF_DATA_PREFIX) &&
      !key.endsWith('notifications') &&
      !key.endsWith('notifications-read')
    ) {
      const oldKey = OLD_STAFF_DATA_PREFIX + key.slice(NEW_STAFF_DATA_PREFIX.length)
      value = window.localStorage.getItem(oldKey)
      if (value !== null) window.localStorage.setItem(key, value)
    }
    return value !== null ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}
const staffSeedNotifications: string[] = [
  'Stock scan completed',
  'Low-stock request sent',
  'Manager: Remove expired stock',
  'Manager: Apply approved offer',
  'Manager: Inspect damaged stock',
]
// Notification deletions last only until logout (not across separate logins).
// Using sessionStorage also prevents old localStorage [] values from hiding seed records.
function loadSessionNotifications(key: string): string[] {
  try {
    const raw = window.sessionStorage.getItem(key)
    if (raw === null) return [...staffSeedNotifications]
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.every((item): item is string => typeof item === 'string')
      ? parsed
      : [...staffSeedNotifications]
  } catch {
    return [...staffSeedNotifications]
  }
}
export function StaffProvider({ username, children }: { username: string; children: ReactNode }) {
  const prefix = `aurevix-branch-staff-v1-${username}-`
  const [productList, setProducts] = useState(() => load(prefix + 'products', products))
  const [requests, setRequests] = useState(() => load(prefix + 'requests', seedRequests))
  const [exceptions, setExceptions] = useState(() => load(prefix + 'exceptions', seedExceptions))
  const [activities, setActivities] = useState(() => load(prefix + 'activities', seedActivities))
  const [tasks, setTasks] = useState(() => load(prefix + 'tasks', seedTasks))
  const [chats, setChats] = useState(() => load(prefix + 'chats', seedChats))
  const [profile, setProfile] = useState(() => load(prefix + 'profile', seedProfile))
  const [notifications, setNotifications] = useState(() =>
    loadSessionNotifications(prefix + 'notifications'),
  )
  useEffect(() => {
    for (const [k, v] of Object.entries({
      products: productList,
      requests,
      exceptions,
      activities,
      tasks,
      chats,
      profile,
    })) {
      try {
        window.localStorage.setItem(prefix + k, JSON.stringify(v))
      } catch {
        /* storage optional */
      }
    }
  }, [prefix, productList, requests, exceptions, activities, tasks, chats, profile])
  // Keep notification deletion state through page refresh, but not through a logout.
  useEffect(() => {
    try {
      window.sessionStorage.setItem(prefix + 'notifications', JSON.stringify(notifications))
    } catch {
      /* storage optional */
    }
  }, [prefix, notifications])
  const value = useMemo<StaffStore>(
    () => ({
      products: productList,
      requests,
      exceptions,
      activities,
      tasks,
      chats,
      profile,
      notifications,
      setProfile,
      setNotifications,
      addRequest(r) {
        setRequests((v) => [r, ...v])
        setActivities((v) => [
          {
            id: r.id,
            product: r.product,
            sku: r.sku,
            action: 'Low-stock request',
            qty: r.qty,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            status: 'Submitted',
          },
          ...v,
        ])
      },
      addException(e) {
        setExceptions((v) => [e, ...v])
        setActivities((v) => [
          {
            id: e.id,
            product: e.product,
            sku: e.sku,
            action: `${e.type} report`,
            qty: e.qty,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            status: 'Submitted',
          },
          ...v,
        ])
      },
      updateProduct(sku, qty) {
        setProducts((v) => v.map((p) => (p.sku === sku ? { ...p, stock: qty } : p)))
        const p = productList.find((x) => x.sku === sku)
        if (p)
          setActivities((v) => [
            {
              id: `sc-${Date.now()}`,
              sku,
              product: p.name,
              action: 'Stock count updated',
              qty,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              status: 'Updated',
            },
            ...v,
          ])
      },
      changeTask(id) {
        setTasks((v) =>
          v.map((t) =>
            t.id === id
              ? {
                  ...t,
                  status: t.status === 'Completed' ? 'Pending' : 'Completed',
                  tone: t.status === 'Completed' ? 'amber' : 'green',
                }
              : t,
          ),
        )
      },
      addChatMessage(id, body) {
        setChats((v) =>
          v.map((c) =>
            c.id === id
              ? {
                  ...c,
                  snippet: body,
                  messages: [
                    ...c.messages,
                    {
                      id: Date.now(),
                      from: 'me',
                      body,
                      time: new Date().toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    },
                  ],
                }
              : c,
          ),
        )
      },
      addChat(name, username, role) {
        setChats((v) =>
          v.some((c) => c.username === username)
            ? v
            : [
                {
                  id: username.replace('@', ''),
                  name,
                  username,
                  role,
                  snippet: 'Start a conversation',
                  messages: [],
                },
                ...v,
              ],
        )
      },
    }),
    [productList, requests, exceptions, activities, tasks, chats, profile, notifications],
  )
  return <StaffContext.Provider value={value}>{children}</StaffContext.Provider>
}
