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
export type Workspace = {
  member: {
    locationId: string
    name: string
    code: string
    address: string
    fullName: string | null
    notificationsReadUtc: string | null
    theme: 'light' | 'dark'
  }
  warehouses: { id: string; name: string }[]
  warehouseCatalog?: WarehouseCatalogItem[]
  stocks: Stock[]
  catalog: CatalogItem[]
  entries: Entry[]
  members: { id: string; name: string; username: string; roles: string[] }[]
}

export async function branchApi(
  session: RealSession,
  path: string,
  method = 'GET',
  body?: unknown
) {
  const response = await fetch('/api/branch/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + session.accessToken, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  })
  if (!response.ok) {
    if (response.status === 401) throw new SessionExpired()
    if (response.status === 403)
      throw new Error('Access denied. Check your active branch assignment and role.')
    const message = await response.text()
    throw new Error(
      message.startsWith('{')
        ? 'The operation failed (' + response.status + '). Check the fields and refresh.'
        : message || 'The branch service is unavailable.'
    )
  }
  return response.status === 204 ? undefined : ((await response.json()) as Workspace)
}
export class SessionExpired extends Error {}
