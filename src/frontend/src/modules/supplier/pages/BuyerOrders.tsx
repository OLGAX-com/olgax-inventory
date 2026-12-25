import type { RealSession } from '../../../services/auth'
import { Panel } from '../../purchasing/components/WorkspaceUI'
import { InboxControls, InboxLoading } from '../components/buyer/InboxStatus'
import { useBuyerInbox } from '../components/buyer/useBuyerInbox'
import { DeliveryNoteDocument, Invoice } from '../components/documents/SupplierDocuments'
import { match, stage } from '../services/presentation'
import type { Workspace } from '../types/portal'
import '../styles/supplier-live.css'

type ReadyDraft = NonNullable<Workspace['drafts']>[number]

/** The Purchasing Manager issues saved drafts to suppliers here and reads their documents. */
export function BuyerOrders({
  session,
  onExpired,
  search,
  onDraft,
  onRelease,
}: {
  session: RealSession
  onExpired: () => void
  search: string
  onDraft: (id: string) => void
  onRelease: () => Promise<void>
}) {
  const inbox = useBuyerInbox(session, onExpired)
  const { portal } = inbox
  if (!portal) return <InboxLoading error={inbox.error} reload={inbox.reload} />

  const { data, busy } = portal
  const drafts = (data.drafts ?? []).filter((draft) =>
    match(search, draft.reference, draft.supplier, draft.warehouse),
  )
  const orders = data.orders.filter((order) =>
    match(search, order.reference, order.supplier, stage(order)),
  )
  const issue = async (draft: ReadyDraft, unitPrices: number[]) => {
    const question = `Issue ${draft.reference} to @${draft.supplier} with these prices? This revision cannot be recalled.`
    if (!window.confirm(question)) return
    const body = { revision: draft.revision, unitPrices }
    if (!(await inbox.send(`orders/${draft.id}/release`, body))) return
    await onRelease().catch(() =>
      inbox.setNotice('Order issued. Refresh the dashboard to reload drafts.'),
    )
  }

  return (
    <div className="p01-columns p-two-column sup-inbox">
      <Panel title="Issue purchase orders">
        <InboxControls inbox={inbox} />
        <p>
          Create a draft using a registered supplier, active warehouse and catalogue SKU. Only the
          selected revision and prices are shared. Draft notes stay private.
        </p>
        {!drafts.length && <p>No eligible drafts match this view.</p>}
        {drafts.map((draft) => (
          <details key={draft.id + '-' + draft.revision}>
            <summary>
              {draft.reference} · Revision {draft.revision} · @{draft.supplier} · {draft.warehouse}
            </summary>
            <button type="button" onClick={() => onDraft(draft.id)}>
              Review draft
            </button>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                // One price per line, in the same order as the draft lines.
                void issue(draft, new FormData(event.currentTarget).getAll('price').map(Number))
              }}
            >
              {draft.lines.map((line) => (
                <label key={line.sku}>
                  {line.product} · {line.sku} × {line.quantity} {line.unit} · Unit price in LKR
                  <input
                    name="price"
                    type="number"
                    min="0.01"
                    max="999999999999.99"
                    step="0.01"
                    required
                  />
                </label>
              ))}
              <button disabled={busy} type="submit">
                Issue to supplier
              </button>
            </form>
          </details>
        ))}
      </Panel>
      <Panel title="Issued orders and invoices">
        {!orders.length && <p>No issued orders.</p>}
        {orders.map((order) => (
          <details key={order.id}>
            <summary>
              {order.reference} · @{order.supplier} · {stage(order)}{' '}
              {order.invoicedAt && '· Invoice received'}
            </summary>
            <p>{order.note}</p>
            {order.deliveryNotes.map((deliveryNote) => (
              <DeliveryNoteDocument key={deliveryNote.id} deliveryNote={deliveryNote} />
            ))}
            <Invoice order={order} />
          </details>
        ))}
      </Panel>
    </div>
  )
}
