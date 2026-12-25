import type { Entry, Workspace } from '../../real/branchApi'
import { memberName, productById } from '../../services/branchViews'
import { BranchTable, Panel } from '../ui/BranchUI'

export function ExceptionTable({
  title,
  entries,
  data,
  onResolve,
  onRemove,
}: {
  title: string
  entries: Entry[]
  data: Workspace
  onResolve: (entry: Entry) => void
  onRemove: (entry: Entry) => void
}) {
  return (
    <Panel
      title={title}
      subtitle="Reported batch and expiry details are unavailable in the current branch schema."
      action={<span className="bp-pill">{entries.length} records</span>}
    >
      <div className="bp-table-scroll">
        <BranchTable
          columns={[
            'Item / SKU',
            'Quantity',
            'Batch / Expiry',
            'Reported by / Date',
            'Status',
            'Action',
          ]}
        >
          {entries.map((entry) => {
            const product = productById(data, entry.productSkuId)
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
                  {memberName(data, entry.actorId)}
                  <small>{new Date(entry.createdUtc).toLocaleString()}</small>
                </td>
                <td>{entry.status}</td>
                <td>
                  {entry.status === 'Pending' && (
                    <div className="bp-button-inline">
                      <button className="bp-secondary bp-small" onClick={() => onResolve(entry)}>
                        Resolve
                      </button>
                      {/* Near-expiry stock can still be sold, so it cannot be removed here. */}
                      {entry.kind !== 'Near expiry' && (
                        <button className="bp-primary bp-small" onClick={() => onRemove(entry)}>
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            )
          })}
        </BranchTable>
        {!entries.length && <p>No matching exception reports.</p>}
      </div>
    </Panel>
  )
}
