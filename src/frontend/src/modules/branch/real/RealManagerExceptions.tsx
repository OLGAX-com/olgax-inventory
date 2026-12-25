import { useState } from 'react'
import { matchesSearch } from '../../../utils/search'
import { ExceptionTable } from '../components/exceptions/ExceptionTable'
import { StaffMessageForm, StaffMessageHistory } from '../components/exceptions/StaffMessages'
import { PageFrame, StatCard } from '../components/ui/BranchUI'
import { exceptionMatches, isException } from '../services/branchRules'
import { productById, staffMembersOf, stockOf } from '../services/branchViews'
import type { Entry, SaveBranchRecord, Workspace } from './branchApi'
import { ManagerDialog } from './ManagerDialog'

const isNearExpiry = (entry: Entry) => entry.kind === 'Near expiry'

export function RealManagerExceptions({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [removal, setRemoval] = useState<Entry | null>(null)

  const exceptions = data.entries.filter(isException)
  const pending = exceptions.filter((entry) => entry.status === 'Pending')
  const pendingNearExpiry = pending.filter(isNearExpiry).length
  const visible = exceptions.filter((entry) => {
    const product = productById(data, entry.productSkuId)
    return (
      exceptionMatches(entry, kind) &&
      matchesSearch(query, [`${product?.name ?? ''} ${product?.sku ?? ''} ${entry.note}`])
    )
  })

  const review = (entry: Entry, status: 'Resolved' | 'Removed') =>
    save(`entries/${entry.id}`, 'PATCH', {
      status,
      expectedVersion: stockOf(data, entry.productSkuId)?.version,
    })
  const tableActions = {
    data,
    onResolve: (entry: Entry) => void review(entry, 'Resolved'),
    onRemove: setRemoval,
  }

  return (
    <PageFrame
      workspace={data}
      title="Exceptions"
      subtitle="Act on expiry alerts, brief your team and keep unsafe items off sale."
      tag={data.member.name}
    >
      <div className="bp-toolbar">
        <input
          aria-label="Search exceptions"
          placeholder="Search item, SKU or details..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label="Exception filter"
          value={kind}
          onChange={(event) => setKind(event.target.value)}
        >
          <option value="">All exceptions</option>
          <option value="Near expiry">Near expiry</option>
          <option value="Expiry">Expired</option>
          <option value="Damage">Damaged</option>
        </select>
        <span className="bp-muted">Live branch exception records</span>
      </div>
      <div className="bp-stats bp-stats--three">
        <StatCard
          label="NEAR EXPIRY"
          value={`${pendingNearExpiry} reports`}
          caption="Review reported items"
          tone="orange"
        />
        <StatCard
          label="DAMAGED / EXPIRED"
          value={`${pending.length - pendingNearExpiry} reports`}
          caption="Stop sale and review"
          tone="red"
        />
        <StatCard
          label="STAFF MEMBERS"
          value={String(staffMembersOf(data).length)}
          caption="Available in this branch"
          tone="blue"
        />
      </div>
      <div className="bp-callout">
        <strong>Expiry and batch monitoring:</strong> The current schema stores staff-reported notes
        but has no batch master or expiry-date fields. Confirm physical details before disposition.
      </div>
      {(!kind || kind === 'Near expiry') && (
        <ExceptionTable
          title="Near expiry — prioritize review"
          entries={visible.filter(isNearExpiry)}
          {...tableActions}
        />
      )}
      {kind !== 'Near expiry' && (
        <ExceptionTable
          title="Damaged / expired — stop sale & review"
          entries={visible.filter((entry) => !isNearExpiry(entry))}
          {...tableActions}
        />
      )}
      <StaffMessageForm data={data} save={save} />
      <StaffMessageHistory data={data} />
      {removal && (
        <ManagerDialog title="Confirm stock removal" onClose={() => setRemoval(null)}>
          <p>
            Remove {removal.quantity} units of{' '}
            {productById(data, removal.productSkuId)?.name ?? 'this item'} from {data.member.name}?
          </p>
          <p className="bp-muted">{removal.note}</p>
          <div className="bp-actions-footer">
            <button className="bp-secondary" onClick={() => setRemoval(null)}>
              Cancel
            </button>
            <button
              className="bp-primary"
              onClick={async () => {
                if (await review(removal, 'Removed')) setRemoval(null)
              }}
            >
              Confirm removal
            </button>
          </div>
        </ManagerDialog>
      )}
    </PageFrame>
  )
}
