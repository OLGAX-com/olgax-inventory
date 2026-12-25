import type { Entry, Workspace } from './branchApi'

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
      actor: data.members.find((m) => m.id === first.actorId)?.name ?? 'Branch member',
      destination:
        data.warehouses.find((w) => w.id === first.destinationId)?.name ?? 'Warehouse unavailable',
      status: first.status,
      items: lines.map((line) => {
        const product = data.catalog.find((item) => item.id === line.productSkuId)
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
  const product = data.catalog.find((item) => item.id === entry.productSkuId)
  return (
    entry.kind !== 'Message' &&
    [
      entry.id,
      entry.kind,
      entry.status,
      entry.note,
      product?.name,
      product?.sku,
      data.members.find((m) => m.id === entry.actorId)?.name,
    ]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  )
}
