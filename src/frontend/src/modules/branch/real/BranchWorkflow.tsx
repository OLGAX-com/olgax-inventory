import { useState, type FormEvent, type ReactNode } from 'react'
import { StaffPanel, StaffPill } from '../../branch-staff/components/StaffChrome'
import { StaffExceptionView } from '../../branch-staff/pages/Exceptions'
import { StaffRequestView } from '../../branch-staff/pages/Requests'
import { InventoryPage } from '../pages/InventoryPage'
import { Panel } from '../pages/Shared'
import { BranchReports } from '../pages/ReportsPage'
import type { Entry, Workspace } from './branchApi'
import { RealStaffScan } from './RealStaffScan'
import { RealManagerRequests } from './RealManagerRequests'
import { RealManagerHistory } from './RealManagerHistory'
import { RealManagerExceptions } from './RealManagerExceptions'
import { RealManagerStaffDetails } from './RealManagerStaffDetails'
import { RealBranchSettings } from './RealBranchSettings'

type Save = (path: string, method: string, body: unknown) => Promise<boolean>
type Props = {
  data: Workspace
  page: string
  manager: boolean
  actor: string
  save: Save
  passwordPanel?: ReactNode
}

export function BranchWorkflow({ data, page, manager, actor, save, passwordPanel }: Props) {
  const [skuId, setSkuId] = useState('')
  const [recipient, setRecipient] = useState('')
  const [status, setStatus] = useState('')
  const [days, setDays] = useState(0)
  const [editVersion, setEditVersion] = useState<string | null>(null)
  const [quantity, setQuantity] = useState('')
  const [threshold, setThreshold] = useState('')
  const selected = data.catalog.find((x) => x.id === skuId)
  const stock = data.stocks.find((x) => x.skuId === skuId)
  const members = data.members.filter(
    (x) => x.id !== actor && (page !== 'staff' || x.roles.includes('BranchStaff')),
  )
  const Section = manager ? Panel : StaffPanel
  const isStock = page === 'scan' || page === 'inventory'
  const exceptionKinds = ['Damage', 'Expiry', 'Near expiry']
  const productName = (id: string | null) => data.catalog.find((x) => x.id === id)?.name ?? ''
  const person = (id: string | null) =>
    data.members.find((x) => x.id === id)?.name ?? 'Former member'
  const onSelect = (id: string) => {
    const current = data.stocks.find((x) => x.skuId === id)
    setSkuId(id)
    setQuantity(String(current?.quantity ?? 0))
    setThreshold(String(current?.threshold ?? 0))
    setEditVersion(current?.version ?? null)
  }
  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget,
      values = new FormData(form)
    const kind = page === 'exceptions' ? String(values.get('kind')) : 'Task'
    const addressed = kind === 'Task'
    const ok = await save('entries', 'POST', {
      kind,
      skuId: addressed ? null : skuId,
      quantity: addressed ? 0 : Number(values.get('qty')),
      note: String(values.get('note') ?? ''),
      recipientId: addressed ? recipient : null,
    })
    if (ok) form.reset()
  }
  const count = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const ok = await save('stock', 'PUT', {
      skuId,
      quantity: Number(quantity),
      threshold: manager ? Number(threshold) : null,
      expectedVersion: editVersion,
      reason: new FormData(e.currentTarget).get('reason'),
    })
    if (ok) onSelect('')
  }
  if (manager && page === 'requests') return <RealManagerRequests data={data} save={save} />
  if (manager && page === 'history') return <RealManagerHistory data={data} save={save} />
  if (manager && page === 'exceptions') return <RealManagerExceptions data={data} save={save} />
  if (manager && page === 'staff')
    return <RealManagerStaffDetails data={data} save={save} actor={actor} />
  if (page === 'settings')
    return (
      <RealBranchSettings
        data={data}
        manager={manager}
        actorId={actor}
        save={save}
        passwordPanel={passwordPanel}
      />
    )
  const available = data.catalog.filter(
    (x) =>
      x.status === 'Active' &&
      (page === 'requests' || (manager && isStock) || data.stocks.some((s) => s.skuId === x.id)),
  )
  const productSelect = (
    <label>
      Product or SKU
      <select required value={skuId} onChange={(e) => onSelect(e.target.value)}>
        <option value="">Choose a product</option>
        {available.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name} · {x.sku}
          </option>
        ))}
      </select>
    </label>
  )
  const visibleEntries = data.entries.filter((e) => {
    if (
      (page === 'requests' && !['Request', 'Warehouse request'].includes(e.kind)) ||
      (page === 'exceptions' && !exceptionKinds.includes(e.kind)) ||
      (page === 'staff' && e.kind !== 'Task')
    )
      return false
    if (e.kind === 'Message') return false
    return (
      (!status || e.status === status) &&
      (!days || Date.parse(e.createdUtc) >= Date.now() - days * 86400000)
    )
  })
  const table = (entries: Entry[]) => (
    <div className="bp-table-scroll">
      <table className={manager ? 'bp-native-table' : 'bs-table'}>
        <thead>
          <tr>
            {[
              'Date',
              'Activity',
              'Product / recipient',
              'Quantity',
              'From',
              'Details',
              'Status',
              'Action',
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id}>
              <td>{new Date(e.createdUtc).toLocaleString()}</td>
              <td>
                {e.kind}
                {e.priority && ' · ' + e.priority}
                {e.destinationId &&
                  ' · ' +
                    (data.warehouses.find((w) => w.id === e.destinationId)?.name ?? 'Warehouse')}
                {e.requestGroupId && ' · ' + e.requestGroupId.slice(0, 8)}
              </td>
              <td>
                {e.productSkuId
                  ? productName(e.productSkuId)
                  : e.recipientId
                    ? person(e.recipientId)
                    : '—'}
              </td>
              <td>{e.productSkuId ? e.quantity : '—'}</td>
              <td>{person(e.actorId)}</td>
              <td>{e.note}</td>
              <td>
                <StaffPill status={e.status} />
              </td>
              <td>
                {e.status === 'Pending' &&
                  (e.kind === 'Task' && e.recipientId === actor
                    ? ['Completed']
                    : manager && e.kind === 'Request'
                      ? ['Approved', 'Rejected']
                      : manager && exceptionKinds.includes(e.kind)
                        ? e.kind === 'Near expiry'
                          ? ['Resolved']
                          : ['Resolved', 'Removed']
                        : []
                  ).map((next) => (
                    <button
                      key={next}
                      onClick={() =>
                        (next !== 'Removed' ||
                          window.confirm('Remove ' + e.quantity + ' units from branch stock?')) &&
                        save('entries/' + e.id, 'PATCH', {
                          status: next,
                          expectedVersion: data.stocks.find((s) => s.skuId === e.productSkuId)
                            ?.version,
                        })
                      }
                    >
                      {next}
                    </button>
                  ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!entries.length && <p>No matching records.</p>}
    </div>
  )
  if (page === 'exceptions' && !manager)
    return (
      <StaffExceptionView
        products={data.catalog
          .filter((p) => p.status === 'Active' && data.stocks.some((s) => s.skuId === p.id))
          .map((p) => ({ ...p, batch: '' }))}
        exceptions={data.entries
          .filter((e) => exceptionKinds.includes(e.kind))
          .map((e) => ({
            id: e.id,
            sku: data.catalog.find((p) => p.id === e.productSkuId)?.sku ?? '',
            product: productName(e.productSkuId),
            type: e.kind,
            qty: e.quantity,
            date: new Date(e.createdUtc).toLocaleString(),
            status: e.status,
            batch: '',
            note: e.note,
          }))}
        live={{
          branch: data.member.name,
          tasks: data.entries
            .filter((e) => e.kind === 'Task' && e.recipientId === actor && e.status !== 'Completed')
            .map((e) => ({ id: e.id, title: e.note, status: e.status })),
          acknowledge: (id) => save('entries/' + id, 'PATCH', { status: 'Acknowledged' }),
        }}
        addException={(r) =>
          save('entries', 'POST', {
            kind: { Damaged: 'Damage', Expired: 'Expiry', 'Near Expiry': 'Near expiry' }[r.type],
            skuId: data.catalog.find((p) => p.sku === r.sku)?.id,
            quantity: r.qty,
            note: 'Batch ' + r.batch + ' · ' + r.note,
            recipientId: null,
          })
        }
      />
    )
  if (page === 'requests' && !manager)
    return (
      <StaffRequestView
        live={{
          branch: data.member.name,
          name: data.member.fullName ?? '',
          lowSkus: data.stocks
            .filter((s) => s.quantity <= s.threshold)
            .flatMap((s) => data.catalog.find((c) => c.id === s.skuId)?.sku ?? []),
        }}
        products={data.catalog
          .filter((p) => p.status === 'Active')
          .map((p) => ({ ...p, stock: data.stocks.find((s) => s.skuId === p.id)?.quantity ?? 0 }))}
        requests={data.entries
          .filter((e) => e.kind === 'Request')
          .map((e) => ({
            id: e.id,
            sku: data.catalog.find((p) => p.id === e.productSkuId)?.sku ?? '',
            product: productName(e.productSkuId),
            qty: e.quantity,
            priority: e.priority ?? '',
            date: new Date(e.createdUtc).toLocaleString(),
            status: e.status,
            note: e.note,
          }))}
        addRequest={(r) =>
          save('entries', 'POST', {
            kind: 'Request',
            skuId: data.catalog.find((p) => p.sku === r.sku)?.id,
            quantity: r.qty,
            priority: r.priority,
            note: r.note,
            recipientId: null,
          })
        }
      />
    )
  if (isStock)
    return (
      <>
        {manager ? (
          <InventoryPage
            branch={data.member.name}
            workspace={data}
            items={data.stocks.map((s) => {
              const item = data.catalog.find((x) => x.id === s.skuId)!
              return {
                name: item.name,
                sku: item.sku,
                category: item.category,
                quantity: s.quantity,
                status:
                  s.quantity === 0
                    ? 'Out of stock'
                    : s.quantity <= s.threshold
                      ? 'Low stock'
                      : 'Available',
                notes: s.quantity <= s.threshold ? 'Replenishment needed' : '—',
              }
            })}
          />
        ) : (
          <RealStaffScan
            branch={data.member.name}
            products={data.stocks.flatMap((stockRow) => {
              const product = data.catalog.find((item) => item.id === stockRow.skuId)
              return product
                ? [
                    {
                      sku: product.sku,
                      name: product.name,
                      category: product.category,
                      barcode: product.barcode ?? '',
                      supplier: '',
                      stock: stockRow.quantity,
                      batch: '',
                      expiry: '',
                      price: '',
                    },
                  ]
                : []
            })}
            activities={data.entries
              .filter((entry) => ['Scan', 'Count'].includes(entry.kind))
              .map((entry) => ({
                id: entry.id,
                product: productName(entry.productSkuId),
                sku: data.catalog.find((item) => item.id === entry.productSkuId)?.sku ?? '',
                action: entry.kind,
                qty: entry.quantity,
                time: new Date(entry.createdUtc).toLocaleString(),
                status: entry.status,
              }))}
            exceptions={data.entries
              .filter((entry) => exceptionKinds.includes(entry.kind))
              .map((entry) => ({
                id: entry.id,
                sku: data.catalog.find((item) => item.id === entry.productSkuId)?.sku ?? '',
                product: productName(entry.productSkuId),
                type: entry.kind,
                qty: entry.quantity,
                date: new Date(entry.createdUtc).toLocaleString(),
                status: entry.status,
                batch: '',
                note: entry.note,
              }))}
            onCount={async (sku, counted, reason) => {
              const item = data.catalog.find((product) => product.sku === sku)
              const current = item && data.stocks.find((row) => row.skuId === item.id)
              if (!item || !current) return false
              return save('stock', 'PUT', {
                skuId: item.id,
                quantity: counted,
                expectedVersion: current.version,
                reason,
                threshold: null,
              })
            }}
            onException={({ kind, skuId: productSku, quantity: reported, note }) =>
              save('entries', 'POST', {
                kind,
                skuId: data.catalog.find((product) => product.sku === productSku)?.id,
                quantity: reported,
                note,
                recipientId: null,
              })
            }
            onScan={(sku) =>
              save('entries', 'POST', {
                kind: 'Scan',
                skuId: data.catalog.find((item) => item.sku === sku)?.id,
                quantity: 1,
                note: 'Barcode / SKU lookup',
              })
            }
          />
        )}
        {manager && (
          <div className="bm-pages">
            <Panel
              title="Physical stock count"
              subtitle="Record a verified count and the reason for the adjustment."
            >
              <form className="bm-operation-form" onSubmit={count}>
                {productSelect}
                {selected && (
                  <p>
                    {selected.category} · {selected.barcode || selected.sku} ·{' '}
                    {stock?.quantity ?? 0} units on hand
                  </p>
                )}
                <label>
                  Counted quantity
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </label>
                {manager && (
                  <label>
                    Low-stock threshold
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={threshold}
                      onChange={(e) => setThreshold(e.target.value)}
                    />
                  </label>
                )}
                <label>
                  Reason
                  <input name="reason" required maxLength={500} />
                </label>
                <button className="bp-primary">Save count</button>
              </form>
            </Panel>
          </div>
        )}
      </>
    )
  if (page === 'reports')
    return (
      <BranchReports
        data={data}
        onExport={(report, format) => save('report-exports', 'POST', { report, format })}
      />
    )
  return (
    <>
      {['exceptions', 'staff'].includes(page) && (
        <Section
          title={
            {
              requests: 'New stock request',
              exceptions: 'Report a stock exception',
              chat: 'Send a private message',
              staff: 'Assign a task',
            }[page]!
          }
        >
          <form onSubmit={create}>
            {page === 'staff' ? (
              <label>
                Recipient
                <select required value={recipient} onChange={(e) => setRecipient(e.target.value)}>
                  <option value="">Choose a member</option>
                  {members.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                {productSelect}
                <label>
                  Quantity
                  <input required min="1" type="number" name="qty" />
                </label>
              </>
            )}
            {page === 'exceptions' && (
              <label>
                Exception type
                <select name="kind">
                  {exceptionKinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Details
              <textarea name="note" maxLength={1000} required />
            </label>
            <button>Submit</button>
          </form>
        </Section>
      )}
      <Section
        title={
          {
            chat: 'Private messages',
            requests: 'Request history',
            exceptions: 'Branch exceptions',
            staff: 'Assigned tasks',
            history: 'Activity history',
            tasks: 'My tasks',
          }[page] ?? 'Activity'
        }
      >
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {[
              'Pending',
              'Approved',
              'Rejected',
              'Resolved',
              'Removed',
              'Completed',
              'Recorded',
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Period
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={0}>All time</option>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </label>
        {table(visibleEntries)}
      </Section>
    </>
  )
}
