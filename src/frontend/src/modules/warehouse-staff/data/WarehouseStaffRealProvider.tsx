import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { RealSession } from '../../../services/auth'
import {
  warehouseService as api, WarehouseApiError,
  type WarehouseFullWorkspaceApi, type WarehouseOverviewApi, type WarehouseStockItemApi,
} from '../../../services/api/warehouseService'
import { WarehouseStaffContext, type WarehouseStaffStore, type WarehouseProduct } from './warehouseStaffStore'
import { notifyWarehouseInventoryUpdated } from '../../warehouse/data/expiryRulesAndSpecs'

function toStaffProduct(i: WarehouseStockItemApi): WarehouseProduct {
  return {
    sku: i.sku,
    name: i.name,
    category: i.category,
    barcode: i.barcode,
    supplier: i.supplier,
    stock: i.stockQty,
    batch: i.batchNumber,
    expiry: i.expiryDate,
    price: i.unitPriceFormatted,
    zone: i.zoneName,
    zoneCode: i.zoneCode,
    version: i.version,
    rack: i.rack,
    bin: i.bin,
    zoneEmoji: i.zoneEmoji,
    status: i.managerStatus === 'Quarantined' ? 'Quarantined' : i.staffStorageStatus,
  }
}

function mapStaffProducts(overview: WarehouseOverviewApi): WarehouseProduct[] {
  return overview.inventory.map(toStaffProduct)
}

type Props = {
  session: RealSession
  children: ReactNode
  onExpired?: () => void
  onLogout?: () => void
  onPasswordChanged?: () => void
  onThemeSync: (theme: 'light' | 'dark') => void
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Unable to reach the warehouse. Check your connection.'
}

export function WarehouseStaffRealProvider({ session, children, onExpired, onLogout, onPasswordChanged, onThemeSync }: Props) {
  const token = session.accessToken
  const username = session.user.username
  const [workspace, setWorkspace] = useState<WarehouseFullWorkspaceApi | null>(null)
  const [syncError, setSyncError] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const mounted = useRef(false)
  const activeRead = useRef<AbortController | null>(null)

  const report = useCallback((reason: unknown) => {
    if (reason instanceof WarehouseApiError && reason.status === 401) onExpired?.()
    return message(reason)
  }, [onExpired])

  const reload = useCallback(async (saved = false) => {
    activeRead.current?.abort()
    const controller = new AbortController()
    activeRead.current = controller
    try {
      const next = await api.getFullWorkspace(token, controller.signal)
      if (controller.signal.aborted) return
      if (next.profile?.username !== username || next.profile.role !== 'WarehouseStaff' || !next.overview)
        throw new Error('The warehouse profile does not match the signed-in account.')
      setWorkspace(next)
      setSyncError('')
      const theme = next.profile.themePreference
      if (theme === 'dark' || theme === 'light') onThemeSync(theme)
    } catch (reason) {
      if (!controller.signal.aborted)
        setSyncError((saved ? 'Saved. Refresh failed. ' : '') + report(reason))
    } finally {
      if (activeRead.current === controller) activeRead.current = null
    }
  }, [token, username, onThemeSync, report])

  useEffect(() => {
    mounted.current = true
    const initial = window.setTimeout(() => void reload(), 0)
    const timer = window.setInterval(() => {
      if (!document.hidden && !busy.current && !activeRead.current) void reload()
    }, 15000)
    const onWake = () => {
      if (!document.hidden && !busy.current && !activeRead.current) void reload()
    }
    const onStorageSync = (e: StorageEvent) => {
      if (e.key === 'olgax_warehouse_live_sync_pulse' && !busy.current) void reload()
    }
    window.addEventListener('focus', onWake)
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('storage', onStorageSync)
    let bc: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('olgax_warehouse_sync')
      bc.onmessage = () => {
        if (!busy.current) void reload()
      }
    }
    return () => {
      mounted.current = false
      window.clearTimeout(initial)
      window.clearInterval(timer)
      window.removeEventListener('focus', onWake)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('storage', onStorageSync)
      bc?.close()
      activeRead.current?.abort()
    }
  }, [reload])

  // A confirmed write is never retried because its subsequent refresh failed.
  const save = useCallback(async (work: () => Promise<unknown>) => {
    if (busy.current) throw new Error('Another warehouse change is still saving.')
    if (syncError) throw new Error('Refresh the workspace before making another change.')
    busy.current = true
    activeRead.current?.abort()
    setPending(true)
    setError('')
    try {
      await work()
      if (mounted.current) await reload(true)
    } catch (reason) {
      const detail = mounted.current ? report(reason) : message(reason)
      if (mounted.current) setError(detail)
      throw new Error(detail, { cause: reason })
    } finally {
      busy.current = false
      if (mounted.current) setPending(false)
    }
  }, [reload, report, syncError])

  const command = useCallback(async (work: () => Promise<unknown>) => {
    try { await save(work); return true } catch { return false }
  }, [save])

  const store = useMemo<WarehouseStaffStore | null>(() => {
    if (!workspace) return null
    const { overview, profile, sopScorecards } = workspace
    const notifications = profile.notificationsEnabled === false ? [] : workspace.notifications
    return {
      username, isRealMode: true, syncLoading: false, syncError,
      realSummary: overview.summary, products: mapStaffProducts(overview),
      zones: overview.zones, shelfLocations: overview.shelfLocations,
      profile: {
        ...profile, mobile: profile.phone, shift: profile.shiftHours,
        facility: [profile.facility, profile.facilityCode].filter(Boolean).join(' · '),
      },
      accountActive: profile.isActive, notificationsEnabled: profile.notificationsEnabled ?? true,
      notifications, unreadCount: notifications.filter(item => !item.read).length,
      tasks: workspace.staffTasks, managerInstructions: workspace.instructions,
      relocationTasks: workspace.relocationTasks,
      activities: overview.recentLogs.map(log => ({
        id: log.id, product: log.detail, sku: log.reference, action: log.type, location: log.location,
        time: new Date(log.createdAtUtc).toLocaleString(), status: 'Recorded',
      })),
      exceptions: workspace.exceptions.map(e => ({
        ...e, date: e.reportedDate, status: e.staffStatus, note: e.notes, location: e.zone,
      })),
      sopFindings: workspace.sopFindings.map(item => ({ ...item, reference: item.criterion, status: item.staffStatus })),
      sopScorecards: sopScorecards.map(score => ({ ...score, focus: score.keyFocus })),
      sopChecklist: workspace.sopChecklist ?? [],
      refreshStaffWarehouse: () => reload(),
      markNotificationsAllRead: () => command(() => api.readAllNotifications(token)),
      dismissNotification: id => command(() => api.dismissNotification(token, id)),
      toggleTask: id => command(() => api.toggleStaffTask(token, id)),
      acknowledgeInstruction: id => command(() => api.acknowledgeInstruction(token, id)),
      confirmRelocation: id => command(() => api.confirmRelocation(token, id)),
      updateStock: (sku, stockQty, bin, version, expiryDate, category, unitPriceLkr, extraSpecs) => command(() => {
        const shelf = overview.shelfLocations.find(item => item.locationCode === bin)
        if (version == null || (bin && !shelf)) throw new Error('Look up the product and destination again.')
        return api.updateStock(token, sku, {
          stockQty, version, bin, zoneCode: shelf?.zoneCode,
          expiryDate: expiryDate || undefined,
          category: category || undefined,
          unitPriceLkr,
          brandName: extraSpecs?.brandName,
          manufacturer: extraSpecs?.manufacturer,
          netWeight: extraSpecs?.netWeight,
          variant: extraSpecs?.variant,
          countryOfRegistration: extraSpecs?.countryOfRegistration,
          department: extraSpecs?.department,
          batchNumber: extraSpecs?.batchNumber,
          staffStorageStatus: shelf ? 'Stored' : undefined, reason: 'Staff scan and stock handling',
        })
      }),
      async addScannedProduct(input) {
        let created: WarehouseStockItemApi | null = null
        await save(async () => {
          created = await api.addScannedProduct(token, input)
        })
        return created ? toStaffProduct(created) : null
      },
      async addException(input) {
        let code = ''
        await command(async () => { code = (await api.createException(token, input)).id })
        if (code) notifyWarehouseInventoryUpdated()
        return code
      },
      submitSopEvidence: (code, note) => command(() => api.submitSopEvidence(token, code, note)),
      acknowledgeSopFinding: code => command(() => api.acknowledgeSopFinding(token, code)),
      toggleSopChecklist: code => command(() => api.toggleSopChecklist(token, code)),
      updateProfile: draft => save(() => api.updateProfile(token, {
        firstName: draft.firstName, middleName: draft.middleName, lastName: draft.lastName,
        displayName: draft.displayName, phone: draft.mobile, address: draft.address,
        city: draft.city, province: draft.province, birth: draft.birth, nic: draft.nic,
        gender: draft.gender, homeTown: draft.homeTown, age: draft.age, joinedDate: draft.joinedDate, photo: draft.photo,
      })),
      updatePreferences: prefs => save(() => api.updatePreferences(token, prefs)),
      async changePassword(current, next) {
        if (await api.changePassword(token, current, next) === 'unauthorized') {
          onExpired?.()
          throw new Error('Your session expired. Sign in again.')
        }
        if (onPasswordChanged) onPasswordChanged()
        else onExpired?.()
      },
      chats: [],
      startNewChat() { throw new Error('Choose a contact in Private Chat.') },
      sendChatMessage() { throw new Error('Send messages using Private Chat.') },
      live: {
        pickingTasks: workspace.pickingTasks,
        adjustments: workspace.adjustments,
        adjustmentHistory: workspace.adjustmentHistory ?? [],
        scanIntakeHistory: workspace.scanIntakeHistory ?? [],
        inboundPurchaseOrders: workspace.inboundPurchaseOrders, goodsReceipts: workspace.goodsReceipts,
        replenishments: workspace.replenishments,
        startPicking: code => command(() => api.startPickingTask(token, code)),
        confirmPicked: (code, qty, barcode) => command(() => api.confirmPickedQty(token, code, qty, barcode)),
        discrepancy: (code, note) => command(() => api.reportPickingDiscrepancy(token, code, note)),
        startPacking: code => command(() => api.startPackingTask(token, code)),
        completePacking: code => command(() => api.completePackingTask(token, code)),
        reopenPacking: code => command(() => api.reopenPickingPacking(token, code)),
        submitDispatch: code => command(() => api.submitPickingToDispatch(token, code)),
        adjust: async input => {
          const ok = await command(() => api.createAdjustment(token, input))
          if (ok) notifyWarehouseInventoryUpdated()
          return ok
        },
        resubmitAdjustment: async (code, input) => {
          const ok = await command(() => api.resubmitAdjustment(token, code, input))
          if (ok) notifyWarehouseInventoryUpdated()
          return ok
        },
        deleteAdjustment: async code => {
          const ok = await command(() => api.deleteAdjustment(token, code))
          if (ok) notifyWarehouseInventoryUpdated()
          return ok
        },
        receive: async input => {
          const ok = await command(() => api.receiveInboundGoods(token, input))
          if (ok) notifyWarehouseInventoryUpdated()
          return ok
        },
      },
    }
  }, [workspace, username, syncError, reload, command, save, token, onExpired, onPasswordChanged])

  return <>
    {(syncError || error) && <div role="alert" className="ws-save-feedback">
      {syncError || error}
      {syncError && <button type="button" onClick={() => void reload()}>Retry refresh</button>}
      {syncError && !workspace && onLogout && <button type="button" onClick={onLogout}>Sign out</button>}
      {error && <button type="button" onClick={() => setError('')}>Dismiss</button>}
    </div>}
    {pending && <div className="ws-save-feedback" role="status">Saving warehouse changes…</div>}
    {workspace ? <WarehouseStaffContext.Provider value={store}>{children}</WarehouseStaffContext.Provider>
      : !syncError && <p className="sp-page-state" role="status">Loading your warehouse…</p>}
  </>
}
