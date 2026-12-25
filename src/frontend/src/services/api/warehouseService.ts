import { readApiError, readErrorBody } from './apiErrors.ts'
import type {
  CreateAdjustmentInput,
  CreateExceptionInput,
  CreateInstructionInput,
  CreateKpiRevisionInput,
  CreateRelocationInput,
  CreateReplenishmentInput,
  CreateScannedStockItemInput,
  CreateShelfLocationInput,
  CreateStaffTaskInput,
  CreateSupplyAdjustmentInput,
  ExceptionRecordApi,
  GoodsReceiptApi,
  KpiRevisionRequestApi,
  ManagerInstructionApi,
  ReceiveGoodsInput,
  RelocationTaskApi,
  ReplenishmentRequestApi,
  ReportFilter,
  ShelfLocationChange,
  SopChecklistItemApi,
  StaffTaskApi,
  StockAdjustmentApi,
  SupplyAdjustmentRequestApi,
  UpdateWarehouseStockInput,
  UserProfileApi,
  WarehouseFullWorkspaceApi,
  WarehouseOverviewApi,
  WarehousePreferences,
  WarehouseReportsApi,
  WarehouseShelfLocationApi,
  WarehouseStockItemApi,
  WarehouseZoneApi,
} from './warehouseApiTypes.ts'

export class WarehouseApiError extends Error {
  /** HTTP status, or 0 when the server did not answer. */
  readonly status: number

  constructor(status: number, message: string, options?: ErrorOptions) {
    super(message, options)
    this.status = status
  }
}

const requestFailed = 'Warehouse request failed.'

async function errorMessage(response: Response, fallback: string): Promise<string> {
  const { status } = response
  if (status === 401) return 'Session expired. Sign in again.'
  if (status === 403) return 'Your account cannot perform this warehouse operation.'
  // Server error text can contain internal details.
  if (status >= 500) return fallback
  const body = await readErrorBody(response)
  return body ? readApiError(status, body, 'warehouse').message : fallback
}

async function apiRequest<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
  failure = requestFailed,
): Promise<T> {
  if (!accessToken.trim()) throw new WarehouseApiError(401, 'Sign in to use the warehouse.')
  let response: Response
  try {
    response = await fetch(`/api/warehouse/${path}`, {
      cache: 'no-store',
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    })
  } catch (error) {
    // The page cancelled this request itself, so there is nothing to explain to the user.
    if (init.signal?.aborted) throw error
    throw new WarehouseApiError(
      0,
      'The warehouse service could not be reached. Check your connection and try again.',
      { cause: error },
    )
  }
  if (!response.ok)
    throw new WarehouseApiError(response.status, await errorMessage(response, failure))
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T)
}

function send<T>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  token: string,
  body?: object,
  failure?: string,
): Promise<T> {
  return apiRequest(path, token, { method, body: body && JSON.stringify(body) }, failure)
}

function post<T = void>(path: string, token: string, body?: object, failure?: string): Promise<T> {
  return send('POST', path, token, body, failure)
}

/** Runs a named step of a record, for example "approve" of a branch request. */
function runStep(records: string, code: string, step: string, token: string, body?: object) {
  return post(`${records}/${encodeURIComponent(code)}/${step}`, token, body)
}

/** All calls to the warehouse API. The access token always comes from the signed-in session. */
export const warehouseService = {
  getFullWorkspace: (token: string, signal?: AbortSignal) =>
    apiRequest<WarehouseFullWorkspaceApi>(
      'workspace',
      token,
      { signal },
      'Failed to load warehouse workspace.',
    ),

  // Locations and stock
  createShelfLocation: (token: string, location: CreateShelfLocationInput) =>
    post<WarehouseShelfLocationApi>(
      'locations',
      token,
      location,
      'Failed to create storage location.',
    ),
  updateShelfLocation: (token: string, id: string, change: ShelfLocationChange) =>
    send<WarehouseShelfLocationApi>(
      'PATCH',
      `locations/${encodeURIComponent(id)}`,
      token,
      change,
      'Failed to update storage location.',
    ),
  initializeZones: (token: string) =>
    post<WarehouseZoneApi[]>(
      'zones/initialize',
      token,
      undefined,
      'Failed to initialize storage zones.',
    ),
  initializeLocationCatalog: (token: string) =>
    post<WarehouseOverviewApi>(
      'locations/initialize-catalog',
      token,
      undefined,
      'Failed to initialize zone products and shelf locations.',
    ),
  updateStock: (token: string, sku: string, change: UpdateWarehouseStockInput) =>
    send<WarehouseStockItemApi>(
      'PATCH',
      `inventory/${encodeURIComponent(sku)}/stock`,
      token,
      change,
      'Failed to update warehouse stock.',
    ),
  addScannedProduct: (token: string, product: CreateScannedStockItemInput) =>
    post<WarehouseStockItemApi>(
      'inventory/scan-add',
      token,
      product,
      'Failed to add scanned product to inventory.',
    ),
  createRelocationTask: (token: string, relocation: CreateRelocationInput) =>
    post<RelocationTaskApi>('relocations', token, relocation, 'Failed to assign relocation task.'),
  confirmRelocation: (token: string, taskCode: string) =>
    runStep('relocations', taskCode, 'confirm', token),

  // Branch requests, picking and packing
  approveBranchRequest: (token: string, requestCode: string) =>
    runStep('requests', requestCode, 'approve', token),
  rejectBranchRequest: (token: string, requestCode: string, reason: string) =>
    runStep('requests', requestCode, 'reject', token, { reason }),
  createPickingList: (token: string, requestCode: string, assignedStaff?: string) =>
    runStep('requests', requestCode, 'picking-list', token, { assignedStaff }),
  assignPickingStaff: (token: string, taskCode: string, staffName: string) =>
    runStep('picking-tasks', taskCode, 'assign', token, { staffName }),
  startPickingTask: (token: string, taskCode: string) =>
    runStep('picking-tasks', taskCode, 'start', token),
  confirmPickedQty: (token: string, taskCode: string, pickedQty: number, barcode?: string) =>
    runStep('picking-tasks', taskCode, 'confirm-qty', token, { pickedQty, barcode }),
  reportPickingDiscrepancy: (token: string, taskCode: string, note: string) =>
    runStep('picking-tasks', taskCode, 'discrepancy', token, { note }),
  verifyPickingTask: (token: string, taskCode: string) =>
    runStep('picking-tasks', taskCode, 'verify', token),
  startPackingTask: (token: string, taskCode: string) =>
    runStep('picking-tasks', taskCode, 'start-packing', token),
  completePackingTask: (token: string, taskCode: string) =>
    runStep('picking-tasks', taskCode, 'complete-packing', token),
  markReadyForDispatch: (token: string, taskCode: string) =>
    runStep('picking-tasks', taskCode, 'ready-dispatch', token),
  completeFulfillmentTask: (token: string, taskCode: string) =>
    runStep('picking-tasks', taskCode, 'complete', token),

  // Staff tasks and instructions
  createStaffTask: (token: string, task: CreateStaffTaskInput) =>
    post<StaffTaskApi>('staff-tasks', token, task, 'Failed to assign shift task.'),
  toggleStaffTask: (token: string, taskCode: string) =>
    runStep('staff-tasks', taskCode, 'toggle', token),
  createManagerInstruction: (token: string, instruction: CreateInstructionInput) =>
    post<ManagerInstructionApi>(
      'instructions',
      token,
      instruction,
      'Failed to issue staff instruction.',
    ),
  acknowledgeInstruction: (token: string, code: string) =>
    runStep('instructions', code, 'acknowledge', token),

  // Stock adjustments and exceptions
  createAdjustment: (token: string, adjustment: CreateAdjustmentInput) =>
    post<StockAdjustmentApi>('adjustments', token, adjustment),
  approveAdjustment: (token: string, code: string) =>
    runStep('adjustments', code, 'approve', token),
  rejectAdjustment: (token: string, code: string) => runStep('adjustments', code, 'reject', token),
  createException: (token: string, exception: CreateExceptionInput) =>
    post<ExceptionRecordApi>('exceptions', token, exception),
  // Empty optional values are not sent, so the server keeps the current status.
  addExceptionNote: (
    token: string,
    code: string,
    text: string,
    status?: string,
    actionRequired?: string,
  ) =>
    runStep('exceptions', code, 'notes', token, {
      text,
      status: status || undefined,
      actionRequired: actionRequired || undefined,
    }),
  resolveException: (token: string, code: string, text: string) =>
    runStep('exceptions', code, 'resolve', token, { text }),

  // SOP audit
  initializeSopAudit: (token: string) =>
    post('sop/initialize', token, undefined, 'Failed to initialize SOP audit data.'),
  submitSopEvidence: (token: string, findingCode: string, evidenceNote: string) =>
    runStep('sop/findings', findingCode, 'evidence', token, { evidenceNote }),
  signOffSop: (token: string, findingCode: string) =>
    runStep('sop/findings', findingCode, 'sign-off', token),
  acknowledgeSopFinding: (token: string, findingCode: string) =>
    runStep('sop/findings', findingCode, 'acknowledge', token),
  requestSopFollowUp: (token: string) => post('sop/follow-up', token),
  toggleSopChecklist: (token: string, code: string) =>
    post<SopChecklistItemApi>(`sop/checklist/${encodeURIComponent(code)}/toggle`, token),

  // Reports, supply and KPI requests
  getReports: (token: string, filter: ReportFilter) => {
    const chosen = Object.entries(filter).filter(([, value]) => value)
    return apiRequest<WarehouseReportsApi>(`reports?${new URLSearchParams(chosen)}`, token)
  },
  createReplenishmentRequest: (token: string, request: CreateReplenishmentInput) =>
    post<ReplenishmentRequestApi>('replenishment-requests', token, request),
  receiveInboundGoods: (token: string, receipt: ReceiveGoodsInput) =>
    post<GoodsReceiptApi>('inbound-orders/receive', token, receipt),
  createKpiRevisionRequest: (token: string, revision: CreateKpiRevisionInput) =>
    post<KpiRevisionRequestApi>('kpi/revision-requests', token, revision),
  createSupplyAdjustment: (token: string, adjustment: CreateSupplyAdjustmentInput) =>
    post<SupplyAdjustmentRequestApi>('supply-adjustments', token, adjustment),

  // Notifications, profile and password
  readAllNotifications: (token: string) => post('notifications/read-all', token),
  dismissNotification: (token: string, id: string) =>
    send<void>('DELETE', `notifications/${encodeURIComponent(id)}`, token),
  updateProfile: (token: string, profile: Record<string, string>) =>
    send<UserProfileApi>('PUT', 'profile', token, profile),
  updatePreferences: (token: string, preferences: WarehousePreferences) =>
    send<UserProfileApi>('PUT', 'preferences', token, preferences),
  async changePassword(
    token: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<'ok' | 'unauthorized'> {
    let response: Response
    try {
      response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
        cache: 'no-store',
      })
    } catch (error) {
      throw new Error('Could not reach the authentication service. Try again.', { cause: error })
    }
    if (response.ok) return 'ok'
    if (response.status === 401) return 'unauthorized'
    const body = (await response.json().catch(() => null)) as { message?: string } | null
    throw new Error(
      body?.message || 'Password change failed. Check your current password and try again.',
    )
  },
}
