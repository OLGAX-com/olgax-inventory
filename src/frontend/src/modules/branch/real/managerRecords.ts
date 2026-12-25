import { memberName, productById } from '../services/branchViews.ts'
import type { Entry, Workspace } from './branchApi'

/** One warehouse request is stored as one entry for each product. This joins them again. */
export function warehouseRequests(data: Workspace, entries = data.entries) {
  const groups = new Map<string, Entry[]>()
  for (const entry of entries) {
    if (entry.kind !== 'Warehouse request') continue
    const key = entry.requestGroupId ?? entry.id
    const lines = groups.get(key)
    if (lines) lines.push(entry)
    else groups.set(key, [entry])
  }
  return Array.from(groups, ([id, lines]) => {
    const first = lines[0]
    return {
      id,
      date: new Date(first.createdUtc).toLocaleString(),
      actor: memberName(data, first.actorId),
      destination:
        data.warehouses.find((warehouse) => warehouse.id === first.destinationId)?.name ??
        'Warehouse unavailable',
      status: first.status,
      items: lines.map((line) => {
        const product = productById(data, line.productSkuId)
        return {
          sku: product?.sku ?? line.id,
          name: product?.name ?? 'Unavailable item',
          quantity: line.quantity,
        }
      }),
    }
  })
}

export function pendingRequests(data: Workspace) {
  return (
    warehouseRequests(data).filter((request) => request.status === 'Pending').length +
    data.entries.filter((entry) => entry.kind === 'Request' && entry.status === 'Pending').length
  )
}

export function activityMatches(entry: Entry, data: Workspace, query: string) {
  const product = productById(data, entry.productSkuId)
  return (
    entry.kind !== 'Message' &&
    [
      entry.id,
      entry.kind,
      entry.status,
      entry.note,
      product?.name,
      product?.sku,
      memberName(data, entry.actorId),
    ]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  )
}

/**
 * Activity after the user last opened the notifications. Users do not see their own new records,
 * but they do see when another person has reviewed them.
 */
export function unreadActivity(data: Workspace, userId: string, manager: boolean) {
  const readAt = data.member.notificationsReadUtc
  return data.entries.filter((entry) => {
    const isNews = entry.actorId !== userId || !!entry.reviewedUtc
    const isForUser = manager || entry.recipientId === userId || entry.actorId === userId
    return isNews && isForUser && (!readAt || (entry.reviewedUtc ?? entry.createdUtc) > readAt)
  })
}
