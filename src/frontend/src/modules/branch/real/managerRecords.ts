import { requestRows } from '../services/requests.ts'
import { memberName, productById } from '../services/branchViews.ts'
import type { Entry, Workspace } from './branchApi'

export function warehouseRequests(data: Workspace, entries = data.entries) {
  return requestRows(
    data,
    entries.filter((entry) => entry.kind === 'Warehouse request'),
  ).map((row) => ({
    id: row.id,
    date: new Date(row.created).toLocaleString(),
    actor: row.owner,
    destination: row.destination,
    status: row.status,
    items: row.lines.map(({ sku, name, quantity }) => ({ sku, name, quantity })),
  }))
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
