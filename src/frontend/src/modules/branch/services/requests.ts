import type { Entry, RequestEvent, Workspace } from '../real/branchApi.ts'

export const requestStatuses = [
  'Pending',
  'Approved',
  'Rejected',
  'Processing',
  'Partially Fulfilled',
  'Fulfilled',
]
export const requestTypes = ['Staff shortage', 'Warehouse stock']
export const emptyFilters = { query: '', type: '', status: '', priority: '', date: '' }

const branchDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' })
export const requestDate = (date = new Date()) => branchDay.format(date)
// SQLite can return UTC columns without a suffix. Never interpret them in the device time zone.
function instant(utc: string) {
  return new Date(/(?:Z|[+-]\d\d:\d\d)$/i.test(utc) ? utc : utc + 'Z')
}
export const requestTime = (utc: string) =>
  instant(utc).toLocaleString('en-GB', {
    timeZone: 'Asia/Colombo',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

type Step = Pick<
  RequestEvent,
  'stage' | 'actor' | 'quantity' | 'occurredUtc' | 'comment' | 'id'
> & { sku: string }

function progress(
  lines: { status: string; requested: number; fulfilled: number }[],
  history: Step[],
) {
  const shipped = lines.reduce((sum, l) => sum + l.fulfilled, 0)
  if (shipped)
    return lines.every((l) => l.fulfilled >= l.requested) ? 'Fulfilled' : 'Partially Fulfilled'
  if (lines.every((l) => l.status === 'Rejected')) return 'Rejected'
  if (lines.some((l) => l.status === 'Pending')) return 'Pending'
  if (
    history.some(
      (e) => !['Submitted', 'Pending', 'Approved', 'Quantity adjusted'].includes(e.stage),
    )
  )
    return 'Processing'
  return lines[0].status
}

// One row per staff entry or warehouse group, regardless of the number of lines or picking tasks.
export function requestRows(data: Workspace, entries = data.entries) {
  const groups = new Map<string, Entry[]>()
  for (const entry of entries) {
    if (entry.kind !== 'Request' && entry.kind !== 'Warehouse request') continue
    const key = entry.kind === 'Request' ? entry.id : (entry.requestGroupId ?? entry.id)
    const group = groups.get(key)
    if (group) group.push(entry)
    else groups.set(key, [entry])
  }
  const events = new Map<string, RequestEvent[]>()
  for (const event of data.requestEvents ?? []) {
    const list = events.get(event.entryId)
    if (list) list.push(event)
    else events.set(event.entryId, [event])
  }
  const products = new Map(data.catalog.map((p) => [p.id, p]))
  const members = new Map(data.members.map((m) => [m.id, m.name]))
  const codes = new Map(data.warehouseLinks?.map((link) => [link.groupId, link.requestCode]))
  return Array.from(groups, ([id, group]) => {
    const first = group[0]
    const staff = first.kind === 'Request'
    const submission = events.get(first.id)?.find((e) => e.stage === 'Pending')
    const owner = members.get(first.actorId) || submission?.actor || 'Former branch member'
    const history: Step[] = []
    const lines = group.map((entry) => {
      const product = products.get(entry.productSkuId ?? '')
      const log = events.get(entry.id) ?? []
      const initial = log.find((event) => event.stage === 'Pending')
      const sku = initial?.warehouseSku ?? product?.sku ?? 'SKU unavailable'
      // Pre-migration entries only have creation and, sometimes, a review timestamp.
      if (!initial)
        history.push({
          id: 0,
          occurredUtc: entry.createdUtc,
          stage: 'Submitted',
          actor: owner,
          quantity: entry.quantity,
          comment: entry.note,
          sku,
        })
      if (!log.length && entry.reviewedUtc)
        history.push({
          id: 0,
          occurredUtc: entry.reviewedUtc,
          stage: entry.status,
          actor: members.get(entry.reviewedById ?? '') ?? 'Reviewer unavailable',
          quantity: entry.quantity,
          comment: null,
          sku,
        })
      for (const event of log) history.push({ ...event, sku })
      return {
        id: entry.id,
        sku,
        name: product?.name ?? 'Unavailable item',
        status: entry.status,
        requested: initial?.quantity ?? entry.quantity,
        approved:
          log.find((e) => e.stage === 'Approved')?.quantity ??
          (['Dispatched', 'Approved'].includes(entry.status) ? entry.quantity : null),
        fulfilled: entry.status === 'Dispatched' ? entry.quantity : 0,
        quantity: entry.quantity,
      }
    })
    history.sort(
      (a, b) => instant(a.occurredUtc).getTime() - instant(b.occurredUtc).getTime() || a.id - b.id,
    )
    return {
      id,
      staff,
      owner,
      history,
      lines,
      code: codes.get(id),
      type: requestTypes[staff ? 0 : 1],
      title: submission?.title || (staff ? lines[0].name : 'Warehouse replenishment'),
      destination: staff
        ? 'Branch Manager'
        : (data.warehouses.find((w) => w.id === first.destinationId)?.name ??
          'Warehouse unavailable'),
      status: staff ? first.status : progress(lines, history),
      created: first.createdUtc,
      updated: history[history.length - 1].occurredUtc,
      priority: first.priority ?? '—',
      requiredOn: submission?.requiredOn,
      reason: submission?.comment ?? first.note,
      notes: submission?.additionalNotes,
    }
  }).sort((a, b) => instant(b.created).getTime() - instant(a.created).getTime())
}
export type RequestRow = ReturnType<typeof requestRows>[number]

export function filterRequests(rows: RequestRow[], filters: typeof emptyFilters) {
  const term = filters.query.trim().toLowerCase()
  return rows.filter(
    (row) =>
      (!filters.type || row.type === filters.type) &&
      (!filters.status || row.status === filters.status) &&
      (!filters.priority || row.priority === filters.priority) &&
      (!filters.date || requestDate(instant(row.created)) === filters.date) &&
      (!term ||
        [
          row.id,
          row.code,
          row.owner,
          row.title,
          row.reason,
          row.notes,
          row.type,
          ...row.lines.flatMap((line) => [line.name, line.sku, line.id]),
        ]
          .join(' ')
          .toLowerCase()
          .includes(term)),
  )
}

export function requestTotals(rows: RequestRow[]) {
  const count = (status: string) => rows.filter((row) => row.status === status).length
  return {
    Total: rows.length,
    Pending: count('Pending'),
    Approved: count('Approved'),
    Rejected: count('Rejected'),
    Fulfilled: count('Fulfilled'),
  }
}
