import { useState } from 'react'
import type { RealSession } from '../../../services/auth'
import { useSupplier } from '../services/useSupplier'
import { dateLabel, match, stage } from '../services/presentation'
import { OfferDetails, Invoice, DeliveryNoteDocument } from './LiveOperations'
import { Metrics, Panel, SearchField, SelectField } from '../../purchasing/components/WorkspaceUI'
import '../styles/supplier-live.css'

type Props = {
  session: RealSession
  onExpired: () => void
  search: string
  onSearch: (value: string) => void
  onDraft: (id: string) => void
  onRelease?: () => Promise<void>
}
export function SupplierInbox({ session, onExpired, search, onSearch, onDraft, onRelease }: Props) {
  const { portal, reload, error } = useSupplier(session, true, onExpired)
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState('')
  if (!portal)
    return (
      <section className="p01-panel" role={error ? 'alert' : 'status'}>
        {error || 'Loading supplier activity…'}
        {error && <button onClick={reload}>Retry</button>}
      </section>
    )
  const { data, busy, save } = portal
  const name = (id: string | null) =>
    data.contacts.find((c) => c.id === id)?.username ?? 'Unavailable account'
  const send = async (path: string, body: object) => {
    setNotice('')
    if (await save(path, body)) {
      setNotice('Update sent to the supplier.')
      if (path.endsWith('/release'))
        await onRelease?.().catch(() =>
          setNotice('Order issued. Refresh the dashboard to reload drafts.'),
        )
    }
  }
  const proposals = data.proposals.filter(
    (p) =>
      (!status || p.status === status) &&
      match(
        search,
        p.details.name,
        p.details.sku,
        ...(p.lines ?? []).flatMap((line) => [line.product, line.sku]),
        p.status,
        name(p.contactId),
      ),
  )
  const statuses = [...new Set(data.proposals.map((proposal) => proposal.status))]
  const updates = data.events.filter(
    (event) =>
      (event.incoming || event.kind === 'Chat') &&
      match(search, event.reference, event.text, event.status, name(event.contactId)),
  )
  const drafts = data.drafts?.filter((draft) =>
    match(search, draft.reference, draft.supplier, draft.warehouse),
  )
  const orders = data.orders.filter((order) =>
    match(search, order.reference, order.supplier, stage(order)),
  )
  const controls = (
    <>
      <button type="button" disabled={busy} onClick={reload}>
        Refresh
      </button>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </>
  )

  if (!onRelease)
    return (
      <>
        <Metrics
          items={[
            {
              label: 'Supplier proposals',
              value: data.proposals.length,
              note: 'Offers sent to your account',
            },
            {
              label: 'Pending review',
              value: data.proposals.filter((p) => p.status === 'Pending review').length,
              note: 'Awaiting your decision',
            },
            {
              label: 'Reviewed proposals',
              value: data.proposals.filter((p) => p.status !== 'Pending review').length,
              note: 'Supplier decisions and revisions',
            },
          ]}
        />
        <div className="p-filter-bar">
          <SearchField
            label="Search proposals"
            placeholder="Search proposals or suppliers"
            value={search}
            onChange={onSearch}
          />
          <SelectField
            label="Proposal status"
            value={status}
            onChange={setStatus}
            options={statuses.map((value) => ({ value, label: value }))}
          />
          {controls}
        </div>
        <div className="p01-columns p-two-column sup-inbox">
          <Panel
            title="Supplier proposals"
            subtitle="Review each offer and send your decision with feedback."
          >
            {!proposals.length && <p>No matching offers.</p>}
            {proposals.map((p) => (
              <details key={p.id}>
                <summary>
                  {p.lines?.length
                    ? p.lines.map((line) => line.product).join(', ')
                    : p.details.name}{' '}
                  · @{name(p.contactId)} · {p.status} · {dateLabel(p.updatedAt)}
                </summary>
                {p.lines?.length ? (
                  <section aria-label="Catalogue proposal lines">
                    <h3>Catalogue proposal lines</h3>
                    {p.lines.map((line) => (
                      <article key={line.productSkuId}>
                        <strong>
                          {line.product} · {line.sku}
                        </strong>
                        {line.variantId && (
                          <p className="p01-muted">Variant reference: {line.variantId}</p>
                        )}
                        <p>
                          {line.unit} · Proposed order quantity: {line.proposedOrderQuantity} · Unit
                          price: LKR {line.unitPrice.toFixed(2)}
                        </p>
                        <p>
                          Minimum order quantity: {line.minimumOrderQuantity} · Available stock:{' '}
                          {line.availableQuantity ?? 'Not supplied'}
                        </p>
                      </article>
                    ))}
                    {p.details.message && <p>{p.details.message}</p>}
                  </section>
                ) : (
                  <OfferDetails offer={p.details} />
                )}
                {p.status === 'Pending review' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      const values = new FormData(e.currentTarget)
                      void send('proposals/' + p.id + '/review', {
                        version: p.version,
                        status: values.get('decision'),
                        note: values.get('note'),
                      })
                    }}
                  >
                    <label>
                      Decision
                      <select required name="decision" defaultValue="">
                        <option value="">Select decision</option>
                        {['Approved', 'Revision asked', 'Rejected'].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Feedback
                      <input name="note" maxLength={500} />
                    </label>
                    <button disabled={busy} type="submit">
                      Send decision
                    </button>
                  </form>
                )}
              </details>
            ))}
          </Panel>
          <Panel title="Supplier updates">
            {!updates.length && <p>No matching supplier updates.</p>}
            {updates.map((event) => (
              <article key={event.id}>
                <strong>
                  {!event.incoming && 'To '}
                  {event.contactId ? '@' + name(event.contactId) : 'Supplier'}
                </strong>
                <p className="p01-muted">
                  {dateLabel(event.at)} {event.reference} {event.status}
                </p>
                <p>{event.text}</p>
                {event.kind === 'Chat' &&
                  event.incoming &&
                  data.contacts.some((c) => c.id === event.contactId) && (
                    <details>
                      <summary>Reply to supplier</summary>
                      <form
                        onSubmit={async (eventForm) => {
                          eventForm.preventDefault()
                          const form = eventForm.currentTarget
                          const text = String(new FormData(form).get('reply')).trim()
                          if (
                            text &&
                            (await save('messages', { contactId: event.contactId, text }))
                          )
                            form.reset()
                        }}
                      >
                        <label>
                          Reply to @{name(event.contactId)}
                          <input
                            name="reply"
                            maxLength={2000}
                            required
                            pattern=".*\S.*"
                            disabled={busy}
                          />
                        </label>
                        <button disabled={busy} type="submit">
                          Send reply
                        </button>
                      </form>
                    </details>
                  )}
              </article>
            ))}
          </Panel>
        </div>
      </>
    )

  return (
    <div className="p01-columns p-two-column sup-inbox">
      <Panel title="Issue purchase orders">
        {controls}
        <p>
          Create a draft using a registered supplier, active warehouse and catalogue SKU. Only the
          selected revision and prices are shared. Draft notes stay private.
        </p>
        {!drafts?.length && <p>No eligible drafts match this view.</p>}
        {drafts?.map((d) => (
          <details key={d.id + '-' + d.revision}>
            <summary>
              {d.reference} · Revision {d.revision} · @{d.supplier} · {d.warehouse}
            </summary>
            <button type="button" onClick={() => onDraft(d.id)}>
              Review draft
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const prices = new FormData(e.currentTarget).getAll('price').map(Number)
                if (
                  window.confirm(
                    'Issue ' +
                      d.reference +
                      ' to @' +
                      d.supplier +
                      ' with these prices? This revision cannot be recalled.',
                  )
                )
                  void send('orders/' + d.id + '/release', {
                    revision: d.revision,
                    unitPrices: prices,
                  })
              }}
            >
              {d.lines.map((l) => (
                <label key={l.sku}>
                  {l.product} · {l.sku} × {l.quantity} {l.unit} · Unit price in LKR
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
        {orders.map((o) => (
          <details key={o.id}>
            <summary>
              {o.reference} · @{o.supplier} · {stage(o)} {o.invoicedAt && '· Invoice received'}
            </summary>
            <p>{o.note}</p>
            {o.deliveryNotes.map((document) => (
              <DeliveryNoteDocument key={document.id} document={document} />
            ))}
            <Invoice order={o} />
          </details>
        ))}
      </Panel>
    </div>
  )
}
