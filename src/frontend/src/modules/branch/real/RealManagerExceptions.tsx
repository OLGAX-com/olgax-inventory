import { useMemo, useState, type FormEvent } from 'react'
import { ManagerDialog } from './ManagerDialog'
import { PageFrame, Panel, StatCard } from '../pages/Shared'
import type { Entry, Workspace } from './branchApi'

type Save = (path: string, method: string, body: unknown) => Promise<boolean>
export function RealManagerExceptions({ data, save }: { data: Workspace; save: Save }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All exceptions')
  const [recipient, setRecipient] = useState('')
  const [subject, setSubject] = useState('Branch stock exception follow-up')
  const [body, setBody] = useState(
    'Please review the reported item and advise on the next branch action.',
  )
  const [removal, chooseRemoval] = useState<Entry | null>(null)
  const [feedback, setFeedback] = useState('')
  const exceptions = useMemo(
    () => data.entries.filter((entry) => ['Damage', 'Expiry', 'Near expiry'].includes(entry.kind)),
    [data.entries],
  )
  const matching = (entry: Entry) => {
    const product = data.catalog.find((item) => item.id === entry.productSkuId)
    return (
      `${product?.name ?? ''} ${product?.sku ?? ''} ${entry.note}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (category === 'All exceptions' || entry.kind === category)
    )
  }
  const near = exceptions.filter((entry) => entry.kind === 'Near expiry' && matching(entry))
  const expired = exceptions.filter((entry) => entry.kind !== 'Near expiry' && matching(entry))
  const staff = data.members.filter((member) => member.roles.includes('BranchStaff'))
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!recipient || !subject.trim() || !body.trim()) return
    if (
      await save('entries', 'POST', {
        kind: 'Message',
        recipientId: recipient,
        note: `${subject.trim()}: ${body.trim()}`,
        skuId: null,
        quantity: 0,
      })
    ) {
      setFeedback('Private message sent to the selected branch staff member.')
      setBody('')
    }
  }
  const review = (entry: Entry, status: string) =>
    save(`entries/${entry.id}`, 'PATCH', {
      status,
      expectedVersion: data.stocks.find((stock) => stock.skuId === entry.productSkuId)?.version,
    })
  const rows = (items: Entry[], title: string) => (
    <Panel
      title={title}
      subtitle="Reported batch and expiry details are unavailable in the current branch schema."
      action={<span className="bp-pill">{items.length} records</span>}
    >
      <div className="bp-table-scroll">
        <table className="bp-native-table">
          <thead>
            <tr>
              <th>Item / SKU</th>
              <th>Quantity</th>
              <th>Batch / Expiry</th>
              <th>Reported by / Date</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {items.map((entry) => {
              const product = data.catalog.find((item) => item.id === entry.productSkuId)
              return (
                <tr key={entry.id}>
                  <td>
                    <details>
                      <summary>
                        <b>{product?.name ?? 'Unknown item'}</b>
                      </summary>
                      <p>{entry.note || 'No details recorded.'}</p>
                    </details>
                    <small>{product?.sku ?? 'SKU unavailable'}</small>
                  </td>
                  <td>{entry.quantity} units</td>
                  <td>Unavailable</td>
                  <td>
                    {data.members.find((member) => member.id === entry.actorId)?.name ??
                      'Branch member'}
                    <small>{new Date(entry.createdUtc).toLocaleString()}</small>
                  </td>
                  <td>{entry.status}</td>
                  <td>
                    {entry.status === 'Pending' && (
                      <div className="bp-button-inline">
                        <button
                          className="bp-secondary bp-small"
                          onClick={() => void review(entry, 'Resolved')}
                        >
                          Resolve
                        </button>
                        {entry.kind !== 'Near expiry' && (
                          <button
                            className="bp-primary bp-small"
                            onClick={() => chooseRemoval(entry)}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!items.length && <p>No matching exception reports.</p>}
      </div>
    </Panel>
  )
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
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option>All exceptions</option>
          <option>Near expiry</option>
          <option value="Expiry">Expired</option>
          <option value="Damage">Damaged</option>
        </select>
        <span className="bp-muted">Live branch exception records</span>
      </div>
      <div className="bp-stats bp-stats--three">
        <StatCard
          label="NEAR EXPIRY"
          value={`${exceptions.filter((entry) => entry.kind === 'Near expiry' && entry.status === 'Pending').length} reports`}
          caption="Review reported items"
          tone="orange"
        />
        <StatCard
          label="DAMAGED / EXPIRED"
          value={`${exceptions.filter((entry) => entry.kind !== 'Near expiry' && entry.status === 'Pending').length} reports`}
          caption="Stop sale and review"
          tone="red"
        />
        <StatCard
          label="STAFF MEMBERS"
          value={String(staff.length)}
          caption="Available in this branch"
          tone="blue"
        />
      </div>
      <div className="bp-callout">
        <strong>Expiry and batch monitoring:</strong> The current schema stores staff-reported notes
        but has no batch master or expiry-date fields. Confirm physical details before disposition.
      </div>
      {category !== 'Expired' && rows(near, 'Near expiry — prioritize review')}
      {category !== 'Near expiry' && rows(expired, 'Damaged / expired — stop sale & review')}
      <Panel
        title="Quick staff messages"
        subtitle="Messages are private and stored through the branch messaging API."
      >
        <form className="bp-draft" onSubmit={(event) => void send(event)}>
          <div className="bp-form-grid">
            <label>
              To · Branch staff
              <select
                required
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
              >
                <option value="">Choose staff member</option>
                {staff.map((member) => (
                  <option value={member.id} key={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Subject
              <input
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                required
                maxLength={120}
              />
            </label>
          </div>
          <label>
            Editable message
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={5}
              required
              maxLength={900}
            />
          </label>
          <div className="bp-draft-actions">
            <span>Stored as a private branch message.</span>
            <button className="bp-primary">Send staff message</button>
          </div>
          {feedback && <p role="status">{feedback}</p>}
        </form>
      </Panel>
      <Panel
        title="Staff communication history"
        subtitle="Persisted private messages involving this branch."
        action={
          <span className="bp-pill">
            {data.entries.filter((entry) => entry.kind === 'Message').length} messages
          </span>
        }
      >
        {data.entries
          .filter((entry) => entry.kind === 'Message')
          .map((entry) => (
            <div className="bp-sent-message" key={entry.id}>
              <span>▤</span>
              <div>
                <b>{entry.note}</b>
                <small>
                  {data.members.find((member) => member.id === entry.actorId)?.name ??
                    'Branch member'}{' '}
                  to{' '}
                  {data.members.find((member) => member.id === entry.recipientId)?.name ??
                    'Branch member'}
                </small>
                <em>{new Date(entry.createdUtc).toLocaleString()}</em>
              </div>
              <span className="bp-status bp-status--approved">Stored</span>
            </div>
          ))}
        {!data.entries.some((entry) => entry.kind === 'Message') && <p>No branch messages yet.</p>}
      </Panel>
      {removal && (
        <ManagerDialog title="Confirm stock removal" onClose={() => chooseRemoval(null)}>
          <p>
            Remove {removal.quantity} units of{' '}
            {data.catalog.find((p) => p.id === removal.productSkuId)?.name ?? 'this item'} from{' '}
            {data.member.name}?
          </p>
          <p className="bp-muted">{removal.note}</p>
          <div className="bp-actions-footer">
            <button className="bp-secondary" onClick={() => chooseRemoval(null)}>
              Cancel
            </button>
            <button
              className="bp-primary"
              onClick={async () => {
                if (await review(removal, 'Removed')) chooseRemoval(null)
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
