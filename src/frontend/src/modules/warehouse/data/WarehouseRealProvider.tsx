import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { RealSession } from '../../../services/auth'
import {
  warehouseService as api, WarehouseApiError,
  type WarehouseFullWorkspaceApi, type WarehouseOverviewApi,
} from '../../../services/api/warehouseService'
import {
  WarehouseContext, type WarehouseStore, type WarehousePage, type WarehouseAuditLog,
  type WarehouseProduct, type StorageZone, type WarehouseShelfRow, type WarehouseException,
} from './warehouseStore'
import { formatWarehouseLocalDateTime, getSavedProductSpecs, notifyWarehouseInventoryUpdated } from './expiryRulesAndSpecs'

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
  return overview.inventory.map((i) => {
    const saved = getSavedProductSpecs(i.sku, i.barcode)
    return {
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
      barcode: i.barcode,
      manufacturer: i.supplier,
      unitPriceLkr: i.unitPriceLkr,
      brandName: saved?.brandName,
      netWeight: saved?.netWeight,
      variant: saved?.variant,
      countryOfRegistration: saved?.countryOfRegistration,
      department: saved?.department,
      addedAt: i.updatedAtUtc,
      version: i.version,
    }
  })
}

function mapOverviewToShelves(overview: WarehouseOverviewApi): WarehouseShelfRow[] {
  return overview.shelfLocations.map((s) => ({
    id: s.locationCode,
    apiId: s.id,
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
    productName: s.assignedProductName ?? undefined,
    productSku: s.assignedProductSku ?? undefined,
    productQty: typeof s.assignedProductQty === 'number' ? s.assignedProductQty : undefined,
    assignedAtUtc: s.assignedAtUtc ?? undefined,
    expiryDate: s.assignedProductExpiry ?? undefined,
    unitPrice: s.assignedProductUnitPrice ?? undefined,
    supplier: s.assignedProductSupplier ?? undefined,
    barcode: s.assignedProductBarcode ?? undefined,
    recentEntries: s.recentEntries ?? undefined,
  }))
}

function mapOverviewToLogs(overview: WarehouseOverviewApi): WarehouseAuditLog[] {
  return overview.recentLogs.map((l) => {
    return {
      id: l.eventCode || l.id,
      eventCode: l.eventCode,
      timestamp: formatWarehouseLocalDateTime(l.createdAtUtc),
      createdAt: l.createdAtUtc,
      type: l.type as WarehouseAuditLog['type'],
      reference: l.reference,
      detail: l.detail,
      actor: l.actor,
      actorName: l.actorName,
      location: l.location,
    }
  })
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

export function WarehouseRealProvider({ session, children, onExpired, onLogout, onPasswordChanged, onThemeSync }: Props) {
  const token = session.accessToken
  const username = session.user.username
  const [workspace, setWorkspace] = useState<WarehouseFullWorkspaceApi | null>(null)
  const [syncError, setSyncError] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [syncing, setSyncing] = useState(false)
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
    if (mounted.current) setSyncing(true)
    try {
      const next = await api.getFullWorkspace(token, controller.signal)
      if (controller.signal.aborted) return
      if (next.profile?.username !== username || next.profile.role !== 'WarehouseManager' || !next.overview)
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
      if (mounted.current) setSyncing(false)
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
      const detail = report(reason)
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

  const fetchReports = useCallback<WarehouseStore['fetchReports']>(async params => {
    try { return await api.getReports(token, params) }
    catch (reason) { throw new Error(report(reason), { cause: reason }) }
  }, [token, report])

  const store = useMemo<WarehouseStore | null>(() => {
    if (!workspace) return null
    const { overview, profile } = workspace
    const enabled = profile.notificationsEnabled ?? true
    const notifications = enabled ? workspace.notifications.map(n => ({
      ...n, page: n.page as WarehousePage | undefined,
    })) : []
    const baseStaff = workspace.staff ?? []
    const existingKeys = new Set(baseStaff.map(m => (m.username || m.id).replace(/^@/, '').toLowerCase()))
    const directoryStaff = [
      ...baseStaff,
      ...(workspace.assignableStaff ?? [])
        .filter(a => !existingKeys.has(a.username.replace(/^@/, '').toLowerCase()))
        .map(a => ({
          id: a.username,
          name: a.displayName,
          username: a.username,
          role: 'Warehouse Staff' as const,
          zone: 'Central Warehouse (WH_001)',
          shift: 'Day Shift' as const,
          status: 'On Duty' as const,
          phone: '—',
          email: '—',
          completedTasks: workspace.pickingTasks.filter(
            p => p.assignedStaff.replace(/^@/, '').toLowerCase() === a.username.replace(/^@/, '').toLowerCase() &&
              (p.status === 'Completed' || p.status === 'Packed')
          ).length,
        })),
    ]
    return {
      username, isRealMode: true, realSummary: overview.summary, syncLoading: syncing, syncError,
      assignableStaff: workspace.assignableStaff ?? [],
      locationStaff: (() => {
        const merged = [...(overview.locationStaff ?? []), ...(workspace.assignableStaff ?? [])]
        const byUser = new Map<string, { username: string; displayName: string }>()
        for (const item of merged) {
          const key = item.username.trim().toLowerCase()
          if (key && !byUser.has(key)) byUser.set(key, item)
        }
        return Array.from(byUser.values())
      })(),
      products: mapOverviewToProducts(overview), zones: mapOverviewToZones(overview),
      shelfLocations: mapOverviewToShelves(overview), logs: mapOverviewToLogs(overview),
      requests: workspace.requests, pickingTasks: workspace.pickingTasks, adjustments: workspace.adjustments,
      exceptions: workspace.exceptions.map(e => ({
        ...e, type: e.type as WarehouseException['type'], status: e.managerStatus,
      })),
      sopScorecards: workspace.sopScorecards,
      sopDeductions: workspace.sopFindings.map(item => ({
        ...item, status: item.managerStatus, marksDeducted: item.points,
      })),
      staff: directoryStaff, notificationsEnabled: enabled, notifications,
      unreadNotificationsCount: notifications.filter(item => !item.read).length,
      profile: { ...profile, name: profile.displayName, role: 'Warehouse Manager' },
      replenishments: workspace.replenishments ?? [], goodsReceipts: workspace.goodsReceipts ?? [],
      inboundPurchaseOrders: workspace.inboundPurchaseOrders ?? [],
      kpiRevisionRequests: workspace.kpiRevisionRequests ?? [], supplyAdjustments: workspace.supplyAdjustments ?? [],
      regularPurchases: workspace.regularPurchases ?? [],
      expiryRules: workspace.expiryRules ?? [],
      exceptionDispositions: workspace.exceptionDispositions ?? [],
      adjustmentHistory: workspace.adjustmentHistory ?? [],
      exceptionDecisionHistory: workspace.exceptionDecisionHistory ?? [],
      homePriorities: workspace.homePriorities ?? [],
      homeSupportingMetrics: workspace.homeSupportingMetrics,
      homeKpiCards: workspace.homeKpiCards ?? [],
      inventoryOperations: workspace.inventoryOperations ?? [],
      staffDutySchedules: workspace.staffDutySchedules ?? [],
      staffCounts: workspace.staffCounts ?? null,
      approvedRequestHistory: workspace.approvedRequestHistory ?? [],
      completedDispatchHistory: workspace.completedDispatchHistory ?? [],
      refreshWarehouse: () => reload(), fetchReports,
      initializeZones: () => save(() => api.initializeZones(token)),
      initializeLocationCatalog: () => save(() => api.initializeLocationCatalog(token)),
      addShelfLocation: input => save(() => api.createShelfLocation(token, input)),
      createZoneWithLocations: input => save(() => api.createZoneWithLocations(token, input)),
      updateShelfLocation: (id, input) => save(() => api.updateShelfLocation(token, id, input)),
      saveStaffDutySchedule: (targetUsername, input) => save(() => api.saveStaffDutySchedule(token, targetUsername, input)),
      createStaffTask: input => save(() => api.createStaffTask(token, input)),
      createRelocationTask: input => save(() => api.createRelocationTask(token, input)),
      createManagerInstruction: input => save(() => api.createManagerInstruction(token, input)),
      updateProfile: draft => save(() => api.updateProfile(token, {
        displayName: draft.displayName.trim(),
        phone: draft.phone.trim(),
        address: draft.address.trim(),
        city: draft.city?.trim() ?? '',
        province: draft.province?.trim() ?? '',
        age: draft.age?.trim() ?? '',
        joinedDate: draft.joinedDate?.trim() ?? '',
        photo: draft.photo,
      })),
      updatePreferences: prefs => save(async () => {
        const updated = await api.updatePreferences(token, prefs)
        if (updated.themePreference) onThemeSync(updated.themePreference)
      }),
      async changePassword(current, next) {
        if (await api.changePassword(token, current, next) === 'unauthorized') {
          onExpired?.()
          throw new Error('Your session expired. Sign in again.')
        }
        if (onPasswordChanged) onPasswordChanged()
        else onExpired?.()
      },
      // The Real page uses the shared, participant-authorized chat service directly.
      conversations: [],
      startNewChat() { throw new Error('Choose a contact in Private Chat.') },
      sendChatMessage() { throw new Error('Use Private Chat to send a message.') },
      approveBranchRequest: (id, assignedStaff) => command(() => api.approveBranchRequest(token, id, assignedStaff)),
      rejectBranchRequest: (id, reason) => command(() => api.rejectBranchRequest(token, id, reason)),
      adjustBranchRequestQuantity: (id, items, reason, note) =>
        command(() => api.adjustBranchRequestQuantity(token, id, { items, reason, note })),
      createPickingList: (id, staff) => command(() => api.createPickingList(token, id, staff)),
      assignPickingStaff: (id, staff) => command(() => api.assignPickingStaff(token, id, staff)),
      startPickingTask: (id) => command(() => api.startPickingTask(token, id)),
      verifyPickingTask: (id) => command(() => api.verifyPickingTask(token, id)),
      startPackingTask: (id) => command(() => api.startPackingTask(token, id)),
      completePackingTask: (id) => command(() => api.completePackingTask(token, id)),
      markReadyForDispatch: (id) => command(() => api.markReadyForDispatch(token, id)),
      holdDispatchTask: (id, reason) => command(() => api.holdDispatchTask(token, id, reason)),
      rejectDispatchTask: (id, reason) => command(() => api.rejectDispatchTask(token, id, reason)),
      completeFulfillmentTask: (id) => command(() => api.completeFulfillmentTask(token, id)),
      confirmPickedQty: (id, qty) => command(() => api.confirmPickedQty(token, id, qty)),
      reportPickingDiscrepancy: (id, note) => command(() => api.reportPickingDiscrepancy(token, id, note)),
      createStockAdjustment: async (input) => {
        const ok = await command(() => api.createAdjustment(token, input))
        if (ok) notifyWarehouseInventoryUpdated()
        return ok
      },
      approveStockAdjustment: async (id) => {
        const ok = await command(() => api.approveAdjustment(token, id))
        if (ok) notifyWarehouseInventoryUpdated()
        return ok
      },
      rejectStockAdjustment: async (id) => {
        const ok = await command(() => api.rejectAdjustment(token, id))
        if (ok) notifyWarehouseInventoryUpdated()
        return ok
      },
      resolveException: (id, note) => command(() => api.resolveException(token, id, note)),
      approveException: async (id, note) => {
        const ok = await command(() => api.approveException(token, id, note))
        if (ok) notifyWarehouseInventoryUpdated()
        return ok
      },
      rejectException: async (id, note) => {
        const ok = await command(() => api.rejectException(token, id, note))
        if (ok) notifyWarehouseInventoryUpdated()
        return ok
      },
      writeOffExpiredException: async (payload) => {
        const ok = await command(() => api.writeOffExpiredException(token, payload))
        if (ok) notifyWarehouseInventoryUpdated()
        return ok
      },
      addExceptionNote: (id, note, status, actionRequired) => command(() => api.addExceptionNote(token, id, note, status, actionRequired)),
      submitSopRestorationSignoff: (id) => command(() => api.signOffSop(token, id)),
      markAllNotificationsRead: () => command(() => api.readAllNotifications(token)),
      dismissNotification: (id) => command(() => api.dismissNotification(token, id)),
      createReplenishmentRequest: input => save(() => api.createReplenishmentRequest(token, input)),
      createRegularPurchase: input => save(() => api.createRegularPurchase(token, input)),
      updateRegularPurchase: (code, input) => save(() => api.updateRegularPurchase(token, code, input)),
      deleteRegularPurchase: code => save(() => api.deleteRegularPurchase(token, code)),
      receiveInboundGoods: input => save(() => api.receiveInboundGoods(token, input)),
      createKpiRevisionRequest: input => save(() => api.createKpiRevisionRequest(token, input)),
      createSupplyAdjustment: input => save(() => api.createSupplyAdjustment(token, input)),
      initializeSopAudit: () => save(() => api.initializeSopAudit(token)),
      requestSopFollowUp: () => save(() => api.requestSopFollowUp(token)),
      saveProductExpiryRule: (sku, thresholdDays) => save(() => api.upsertProductExpiryRule(token, sku, thresholdDays)),
      createExceptionDisposition: input => save(() => api.createExceptionDisposition(token, input)),
      updateReorderLevel: (sku, reorderLevel, version) => save(() => api.updateReorderLevel(token, sku, { reorderLevel, version })),
      fetchStockHistory: sku => api.getStockHistory(token, sku),
    }
  }, [workspace, username, syncing, syncError, reload, fetchReports, save, token, onThemeSync, onExpired, onPasswordChanged, command])

  return <>
    {(syncError || error) && <div role="alert" className="wm-save-feedback">
      {syncError || error}
      {syncError && <button type="button" onClick={() => void reload()}>Retry refresh</button>}
      {syncError && !workspace && onLogout && <button type="button" onClick={onLogout}>Sign out</button>}
      {error && <button type="button" onClick={() => setError('')}>Dismiss</button>}
    </div>}
    {pending && <div className="wm-save-feedback" role="status">Saving warehouse changes…</div>}
    {workspace ? <WarehouseContext.Provider value={store}>{children}</WarehouseContext.Provider>
      : !syncError && <p className="sp-page-state" role="status">Loading your warehouse…</p>}
  </>
}
