import { useWarehouseSync } from '../../warehouse/data/useWarehouseSync'
import { WarehouseSyncStatus } from '../../warehouse/components/WarehouseSyncStatus'
import { useMemo, type ReactNode } from 'react'
import type { RealSession } from '../../../services/auth'
import { warehouseService as api } from '../../../services/api/warehouseService'
import type {
  WarehouseOverviewApi,
  WarehouseStockItemApi,
} from '../../../services/api/warehouseApiTypes'
import { WarehouseStaffContext } from './warehouseStaffStore'
import type { WarehouseStaffStore, WarehouseProduct } from '../types/warehouseStaffTypes'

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

export function WarehouseStaffRealProvider({
  session,
  children,
  onExpired,
  onLogout,
  onPasswordChanged,
  onThemeSync,
}: Props) {
  const token = session.accessToken
  const username = session.user.username
  const { workspace, syncError, error, pending, clearError, reload, save, command } =
    useWarehouseSync({ session, role: 'WarehouseStaff', onExpired, onThemeSync })

  const store = useMemo<WarehouseStaffStore | null>(() => {
    if (!workspace) return null
    const { overview, profile, sopScorecards } = workspace
    const notifications = profile.notificationsEnabled === false ? [] : workspace.notifications
    return {
      username,
      isRealMode: true,
      syncLoading: false,
      syncError,
      realSummary: overview.summary,
      products: mapStaffProducts(overview),
      zones: overview.zones,
      shelfLocations: overview.shelfLocations,
      profile: {
        ...profile,
        mobile: profile.phone,
        shift: profile.shiftHours,
        facility: [profile.facility, profile.facilityCode].filter(Boolean).join(' · '),
      },
      accountActive: profile.isActive,
      notificationsEnabled: profile.notificationsEnabled ?? true,
      notifications,
      unreadCount: notifications.filter((item) => !item.read).length,
      tasks: workspace.staffTasks,
      managerInstructions: workspace.instructions,
      relocationTasks: workspace.relocationTasks,
      activities: overview.recentLogs.map((log) => ({
        id: log.id,
        product: log.detail,
        sku: log.reference,
        action: log.type,
        location: log.location,
        time: new Date(log.createdAtUtc).toLocaleString(),
        status: 'Recorded',
      })),
      exceptions: workspace.exceptions.map((e) => ({
        ...e,
        date: e.reportedDate,
        status: e.staffStatus,
        note: e.notes,
        location: e.zone,
      })),
      sopFindings: workspace.sopFindings.map((item) => ({
        ...item,
        reference: item.criterion,
        status: item.staffStatus,
      })),
      sopScorecards: sopScorecards.map((score) => ({ ...score, focus: score.keyFocus })),
      sopChecklist: workspace.sopChecklist ?? [],
      refreshStaffWarehouse: () => reload(),
      markNotificationsAllRead: () => command(() => api.readAllNotifications(token)),
      dismissNotification: (id) => command(() => api.dismissNotification(token, id)),
      toggleTask: (id) => command(() => api.toggleStaffTask(token, id)),
      acknowledgeInstruction: (id) => command(() => api.acknowledgeInstruction(token, id)),
      confirmRelocation: (id) => command(() => api.confirmRelocation(token, id)),
      updateStock: (sku, stockQty, bin, version) =>
        command(() => {
          const shelf = overview.shelfLocations.find((item) => item.locationCode === bin)
          if (version == null || (bin && !shelf))
            throw new Error('Look up the product and destination again.')
          return api.updateStock(token, sku, {
            stockQty,
            version,
            bin,
            zoneCode: shelf?.zoneCode,
            staffStorageStatus: shelf ? 'Stored' : undefined,
            reason: 'Staff scan and stock handling',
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
        await command(async () => {
          code = (await api.createException(token, input)).id
        })
        return code
      },
      submitSopEvidence: (code, note) => command(() => api.submitSopEvidence(token, code, note)),
      acknowledgeSopFinding: (code) => command(() => api.acknowledgeSopFinding(token, code)),
      toggleSopChecklist: (code) => command(() => api.toggleSopChecklist(token, code)),
      updateProfile: (draft) =>
        save(() =>
          api.updateProfile(token, {
            firstName: draft.firstName,
            middleName: draft.middleName,
            lastName: draft.lastName,
            displayName: draft.displayName,
            phone: draft.mobile,
            address: draft.address,
            city: draft.city,
            province: draft.province,
            birth: draft.birth,
            nic: draft.nic,
            gender: draft.gender,
            homeTown: draft.homeTown,
            age: draft.age,
            photo: draft.photo,
          }),
        ),
      updatePreferences: (prefs) => save(() => api.updatePreferences(token, prefs)),
      async changePassword(current, next) {
        if ((await api.changePassword(token, current, next)) === 'unauthorized') {
          onExpired?.()
          throw new Error('Your session expired. Sign in again.')
        }
        if (onPasswordChanged) onPasswordChanged()
        else onExpired?.()
      },
      chats: [],
      startNewChat() {
        throw new Error('Choose a contact in Private Chat.')
      },
      sendChatMessage() {
        throw new Error('Send messages using Private Chat.')
      },
      live: {
        pickingTasks: workspace.pickingTasks,
        adjustments: workspace.adjustments,
        inboundPurchaseOrders: workspace.inboundPurchaseOrders,
        goodsReceipts: workspace.goodsReceipts,
        replenishments: workspace.replenishments,
        startPicking: (code) => command(() => api.startPickingTask(token, code)),
        confirmPicked: (code, qty, barcode) =>
          command(() => api.confirmPickedQty(token, code, qty, barcode)),
        discrepancy: (code, note) => command(() => api.reportPickingDiscrepancy(token, code, note)),
        startPacking: (code) => command(() => api.startPackingTask(token, code)),
        completePacking: (code) => command(() => api.completePackingTask(token, code)),
        adjust: (input) => command(() => api.createAdjustment(token, input)),
        receive: (input) => command(() => api.receiveInboundGoods(token, input)),
      },
    }
  }, [workspace, username, syncError, reload, command, save, token, onExpired, onPasswordChanged])

  return (
    <WarehouseSyncStatus
      className="ws-save-feedback"
      loaded={workspace !== null}
      syncError={syncError}
      error={error}
      pending={pending}
      onRetry={() => void reload()}
      onDismiss={clearError}
      onLogout={onLogout}
    >
      <WarehouseStaffContext.Provider value={store}>{children}</WarehouseStaffContext.Provider>
    </WarehouseSyncStatus>
  )
}
