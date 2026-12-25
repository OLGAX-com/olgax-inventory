import { useStoredState } from '../../../utils/useStoredState'
import { currentClockTime } from '../../../utils/dateTime'
import { demoZones } from './demo/zones'
import { type ReactNode, useState, useMemo } from 'react'
import type {
  WarehouseActivity,
  WarehouseProduct,
  WarehouseException,
  WarehouseChat,
  WarehouseStaffStore,
  WarehouseChatMessage,
} from '../types/warehouseStaffTypes'
import { initialProducts } from './demo/products'
import type { SopChecklistItemApi } from '../../../services/api/warehouseApiTypes'
import {
  initialTasks,
  initialActivities,
  initialManagerInstructions,
  initialRelocationTasks,
  initialExceptions,
} from './demo/work'
import { initialChats, initialProfile, initialNotifications } from './demo/account'
import { initialSopScorecards, initialSopFindings } from './demo/sop'
import { WarehouseStaffContext } from './warehouseStaffStore'

export function WarehouseStaffProvider({
  username,
  children,
}: {
  username: string
  children: ReactNode
}) {
  const prefix = `aurevix-warehouse-staff-v1-${username}-`

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true)

  const [products, setProducts] = useStoredState(prefix + 'products', initialProducts)
  const [tasks, setTasks] = useStoredState(prefix + 'tasks', initialTasks)
  const [activities, setActivities] = useStoredState(prefix + 'activities', initialActivities)
  const [managerInstructions, setManagerInstructions] = useStoredState(
    prefix + 'instructions',
    initialManagerInstructions,
  )
  const [relocationTasks, setRelocationTasks] = useStoredState(
    prefix + 'relocations',
    initialRelocationTasks,
  )
  const [exceptions, setExceptions] = useStoredState(prefix + 'exceptions', initialExceptions)
  const [chats, setChats] = useStoredState(prefix + 'chats', initialChats)
  const [profile, setProfile] = useStoredState(prefix + 'profile', initialProfile)
  const [notifications, setNotifications] = useStoredState(
    prefix + 'notifications',
    initialNotifications,
  )
  const [sopFindings, setSopFindings] = useStoredState(prefix + 'sop-findings', initialSopFindings)
  const [sopChecklist, setSopChecklist] = useState<SopChecklistItemApi[]>([])

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications])

  const addActivity = (activity: Omit<WarehouseActivity, 'id' | 'time'>, idPrefix = 'act') =>
    setActivities((prev) => [
      { ...activity, id: `${idPrefix}-${Date.now()}`, time: currentClockTime() },
      ...prev,
    ])

  const value: WarehouseStaffStore = {
    products,
    zones: [],
    shelfLocations: [],
    realSummary: null,
    isRealMode: false,
    syncLoading: false,
    syncError: '',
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
    sopScorecards: initialSopScorecards,
    sopFindings,
    sopChecklist,
    refreshStaffWarehouse: async () => {},
    markNotificationsAllRead() {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    },
    dismissNotification(id: string) {
      setNotifications((prev) => prev.filter((n) => n.id !== id))
    },
    async addScannedProduct(input) {
      const skuUpper = input.sku.trim().toUpperCase()
      const barcodeTrim = input.barcode.trim()
      if (products.some((p) => p.sku.toUpperCase() === skuUpper)) {
        throw new Error(`SKU '${skuUpper}' already exists in inventory.`)
      }
      if (products.some((p) => p.barcode === barcodeTrim)) {
        throw new Error(`Barcode '${barcodeTrim}' is already assigned to an existing item.`)
      }
      const zInfo = demoZones[input.zoneCode] ?? {
        name: input.zoneCode,
        category: input.category || 'General Storage',
        emoji: '📦',
      }
      const created: WarehouseProduct = {
        sku: skuUpper,
        name: input.name.trim(),
        category: input.category?.trim() || zInfo.category,
        barcode: barcodeTrim,
        supplier: input.supplier?.trim() || 'Scanned Inbound',
        stock: input.stockQty,
        batch:
          input.batchNumber?.trim() ||
          `SCN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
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
      addActivity({
        product: created.name,
        sku: created.sku,
        action: 'Scan & Add',
        qty: created.stock,
        location: `${created.zone} / ${created.bin}`,
        status: 'Scanned',
      })
      return created
    },
    async updateStock(sku: string, newQty: number, destBin?: string) {
      setProducts((prev) =>
        prev.map((p) => {
          if (p.sku === sku) {
            return {
              ...p,
              stock: newQty,
              bin: destBin || p.bin,
              status: 'Stored',
            }
          }
          return p
        }),
      )
      const target = products.find((p) => p.sku === sku)
      if (target) {
        addActivity({
          product: target.name,
          sku: target.sku,
          action: 'Stock receipt',
          qty: newQty,
          location: destBin ? `${target.zone} / ${destBin}` : `${target.zone} / ${target.bin}`,
          status: 'Received',
        })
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
        }),
      )
    },
    acknowledgeInstruction(id: string) {
      setManagerInstructions((prev) =>
        prev.map((inst) => (inst.id === id ? { ...inst, acknowledged: true } : inst)),
      )
    },
    confirmRelocation(id: string) {
      setRelocationTasks((prev) =>
        prev.map((req) => (req.id === id ? { ...req, status: 'Completed' } : req)),
      )
      const found = relocationTasks.find((r) => r.id === id)
      if (found) {
        addActivity({
          product: found.product,
          sku: found.sku,
          action: 'Location move',
          qty: found.qty,
          location: found.destLocation,
          status: 'Put Away',
        })
      }
    },
    addException(ex) {
      const id = `EXC-WH-${Date.now().toString().slice(-4)}`
      const date = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
      const newRecord: WarehouseException = {
        ...ex,
        id,
        date,
        status: 'Pending Review',
      }
      setExceptions((prev) => [newRecord, ...prev])
      addActivity({
        product: ex.product,
        sku: ex.sku,
        action: `${ex.type} report`,
        qty: ex.qty,
        location: ex.location || 'Warehouse',
        status: 'Flagged',
      })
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
    async changePassword() {
      throw new Error('Password changes require a real account.')
    },
    sendChatMessage(chatId: string, body: string) {
      setChats((prev) =>
        prev.map((c) => {
          if (c.id === chatId) {
            const newMsg: WarehouseChatMessage = {
              id: Date.now(),
              from: 'me',
              body,
              time: currentClockTime(),
            }
            return {
              ...c,
              snippet: body,
              messages: [...c.messages, newMsg],
            }
          }
          return c
        }),
      )
    },
    startNewChat(name: string, username: string, role: string) {
      const id = username.replace('@', '').toLowerCase()
      const existing = chats.find(
        (c) => c.id === id || c.username.toLowerCase() === username.toLowerCase(),
      )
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
            time: currentClockTime(),
          },
        ],
      }
      setChats((prev) => [newChatObj, ...prev])
      return id
    },
    submitSopEvidence(findingId: string, note: string) {
      const timeStr =
        new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) +
        ', ' +
        currentClockTime()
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
        }),
      )
      const target = sopFindings.find((f) => f.id === findingId)
      if (target) {
        addActivity(
          {
            product: target.title,
            sku: target.reference,
            action: 'SOP Evidence Submitted',
            qty: 1,
            location: target.zone,
            status: 'Verified',
          },
          'act-sop',
        )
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
        }),
      )
    },
    async toggleSopChecklist(code: string) {
      setSopChecklist((prev) =>
        prev.map((c) => (c.code === code ? { ...c, isChecked: !c.isChecked } : c)),
      )
    },
  }

  return <WarehouseStaffContext.Provider value={value}>{children}</WarehouseStaffContext.Provider>
}
