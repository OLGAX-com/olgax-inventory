import { readApiError, readErrorBody } from '../../../services/api/apiErrors.ts'
import type { RealSession } from '../../../services/auth'

export type CatalogItem = {
  id: string
  sku: string
  name: string
  category: string
  barcode: string | null
  status: string
}
export type Stock = { skuId: string; quantity: number; threshold: number; version: string }
export type Entry = {
  id: string
  kind: string
  actorId: string
  recipientId: string | null
  productSkuId: string | null
  quantity: number
  note: string
  status: string
  createdUtc: string
  priority: string | null
  destinationId: string | null
  requestGroupId: string | null
  reviewedUtc: string | null
  reviewedById: string | null
}
export type WarehouseCatalogItem = {
  warehouseId: string
  skuId: string | null
  sku: string
  name: string
  category: string
  stockQty: number
  status: string
}
export type WarehouseProduct = WarehouseCatalogItem & {
  stockItemId: string
  productCode: string
  barcode: string
  unit: string
}
export type WarehouseProducts = {
  warehouse: { id: string; name: string }
  products: WarehouseProduct[]
}
export type LoadProducts = (signal: AbortSignal) => Promise<WarehouseProducts>
export type RequestEvent = {
  id: number
  entryId: string
  occurredUtc: string
  actor: string
  stage: string
  quantity: number
  comment: string | null
  title: string | null
  requiredOn: string | null
  additionalNotes: string | null
  warehouseSku: string | null
}
export type Workspace = {
  requestEvents?: RequestEvent[]
  warehouseLinks?: { groupId: string; requestCode: string }[]
  member: {
    locationId: string
    name: string
    code: string
    address: string
    fullName: string | null
    notificationsReadUtc: string | null
    theme: 'light' | 'dark'
  }
  warehouses: { id: string; name: string; central?: boolean }[]
  warehouseCatalog?: WarehouseCatalogItem[]
  stocks: Stock[]
  catalog: CatalogItem[]
  entries: Entry[]
  members: { id: string; name: string; username: string; roles: string[] }[]
}

export class BranchAccessDenied extends Error {}
export class SessionExpired extends Error {}

/** Sends one save request. The result is false when it failed; the page shows the reason. */
export type SaveBranchRecord = (
  path: string,
  method: string,
  body: unknown,
  onReceipt?: (id: string) => void,
) => Promise<boolean>

export async function branchApi<T = Workspace>(
  session: RealSession,
  path: string,
  method = 'GET',
  body?: unknown,
  onReceipt?: (id: string) => void,
  signal?: AbortSignal,
) {
  let response: Response
  try {
    response = await fetch('/api/branch/' + path, {
      method,
      signal,
      headers: {
        Authorization: 'Bearer ' + session.accessToken,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    })
  } catch {
    throw new Error('Could not reach the branch service. Check your connection and try again.')
  }
  if (response.status === 401) throw new SessionExpired()
  if (response.status === 403)
    throw new BranchAccessDenied('Access denied. Check your active branch assignment and role.')
  if (!response.ok) {
    const { message } = readApiError(response.status, await readErrorBody(response), 'Branch')
    throw new Error(message)
  }
  if (onReceipt) {
    const reference =
      response.headers.get('X-Warehouse-Request') ?? response.headers.get('X-Request-Id')
    if (reference) onReceipt(reference)
  }
  return response.status === 204 ? undefined : ((await response.json()) as T)
}
