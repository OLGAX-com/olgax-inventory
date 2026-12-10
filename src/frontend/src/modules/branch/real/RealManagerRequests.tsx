import { useMemo, useState } from 'react'
import { PageFrame, Panel, RequestTable } from '../pages/Shared'
import type { StockRequest } from '../data/portalData'
import type { Workspace } from './branchApi'
import { WarehouseRequest } from './WarehouseRequest'

type Save = (path: string, method: string, body: unknown) => Promise<boolean>
export function RealManagerRequests({ data, save }: { data: Workspace; save: Save }) {
  const [query, setQuery] = useState('')
  const requests = useMemo<StockRequest[]>(() => {
    const grouped = new Map<string, typeof data.entries>()
    for (const entry of data.entries.filter((item) => item.kind === 'Warehouse request')) {
      const key = entry.requestGroupId ?? entry.id
      grouped.set(key, [...(grouped.get(key) ?? []), entry])
    }
    return [...grouped.entries()].map(([id, entries]) => ({
      id: id.slice(0, 12),
      destination: data.warehouses.find((warehouse) => warehouse.id === entries[0].destinationId)?.name ?? 'Warehouse unavailable',
      date: new Date(entries[0].createdUtc).toLocaleString(),
      items: entries.flatMap((entry) => {
        const product = data.catalog.find((item) => item.id === entry.productSkuId)
        return product ? [{ sku: product.sku, name: product.name, quantity: entry.quantity }] : []
      }),
      status: entries[0].status as StockRequest['status'],
      actor: data.members.find((member) => member.id === entries[0].actorId)?.name ?? 'Branch member',
    }))
  }, [data])
  const visible = requests.filter((request) => [request.id, request.destination, ...request.items.map((item) => item.name)]
    .join(' ').toLowerCase().includes(query.toLowerCase()))
  const staffRequests = data.entries.filter((entry) => entry.kind === 'Request' &&
    [entry.id, entry.note, data.catalog.find((item) => item.id === entry.productSkuId)?.name ?? '']
      .join(' ').toLowerCase().includes(query.toLowerCase()))
  return <PageFrame title="Requests" subtitle="Request stock from the warehouse and track your branch's requests." tag={`${requests.filter((request) => request.status === 'Pending').length} pending requests`}>
    <WarehouseRequest data={data} save={save} />
    <Panel title="Sent requests" subtitle={`Warehouse request history for ${data.member.name}`}>
      <div className="bp-request-filters"><input value={query} type="search" placeholder="Search request ID or item..." aria-label="Search branch requests" onChange={(event) => setQuery(event.target.value)} /><span>{visible.length} requests</span></div>
      <RequestTable requests={visible} showControls />
      {!visible.length && <p className="bp-empty-inline">No warehouse requests have been recorded for this branch.</p>}
    </Panel>
    <Panel title="Staff stock requests" subtitle="Shortage requests submitted by branch staff; review them from the Requests activity list.">
      <div className="bp-stats bp-stats--three">{['Pending', 'Approved', 'Rejected'].map((status) => <article className="bp-stat" key={status}><span>{status.toUpperCase()}</span><strong>{data.entries.filter((entry) => entry.kind === 'Request' && entry.status === status).length}</strong><small>Staff requests</small></article>)}</div>
      <div className="bp-table-scroll"><table className="bp-native-table"><thead><tr><th>Request / Item</th><th>Quantity</th><th>Priority</th><th>Submitted by</th><th>Date</th><th>Status / Action</th></tr></thead><tbody>
        {staffRequests.map((entry) => <tr key={entry.id}><td><b>{entry.id.slice(0, 8)} · {data.catalog.find((item) => item.id === entry.productSkuId)?.name ?? 'Unknown SKU'}</b><small>{entry.note}</small></td><td>{entry.quantity} units</td><td>{entry.priority ?? '—'}</td><td>{data.members.find((member) => member.id === entry.actorId)?.name ?? 'Branch member'}</td><td>{new Date(entry.createdUtc).toLocaleString()}</td><td>{entry.status === 'Pending' ? <div className="bp-button-inline"><button className="bp-primary bp-small" onClick={() => void save(`entries/${entry.id}`, 'PATCH', { status: 'Approved' })}>Approve</button><button className="bp-secondary bp-small" onClick={() => void save(`entries/${entry.id}`, 'PATCH', { status: 'Rejected' })}>Reject</button></div> : entry.status}</td></tr>)}
      </tbody></table>{!staffRequests.length && <p>No staff requests match the current search.</p>}</div>
    </Panel>
  </PageFrame>
}
