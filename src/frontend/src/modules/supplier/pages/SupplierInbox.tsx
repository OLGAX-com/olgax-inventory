import { useState } from 'react'
import type { RealSession } from '../../../services/auth'
import { useSupplier } from '../services/useSupplier'
import { dateLabel, match, stage } from '../services/presentation'
import { OfferDetails, Invoice } from './LiveOperations'
import { PortalChat } from './LiveAccount'
import '../styles/supplier-live.css'

type Props = { session: RealSession; onExpired: () => void; search: string; onRelease: () => Promise<void> }
export function SupplierInbox({ session, onExpired, search, onRelease }: Props) {
  const { portal, reload, error } = useSupplier(session, true, onExpired)
  const [notice, setNotice] = useState('')
  if (!portal)
    return (
      <section role={error ? 'alert' : 'status'}>
        {error || 'Loading supplier activity…'}
        {error && <button onClick={reload}>Retry</button>}
      </section>
    )
  const { data, busy, save } = portal
  const name = (id: string | null) => data.contacts.find((c) => c.id === id)?.username ?? 'Unavailable account'
  const send = async (path: string, body: object) => {
    setNotice('')
    if (await save(path, body)) {
      setNotice('Update sent to the supplier.')
      if (path.endsWith('/release')) await onRelease().catch(() => undefined)
    }
  }
  const proposals = data.proposals.filter((p) =>
    match(search, p.details.name, p.details.sku, p.status, name(p.contactId)),
  )
  return (
    <div className="sup-inbox">
      <section>
        <h2>Supplier proposals</h2>
        <p>Only offers sent to your account are shown. Branch suggestions remain unavailable.</p>
        <button disabled={busy} onClick={reload}>
          Refresh
        </button>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {!proposals.length && <p>No matching offers.</p>}
        {proposals.map((p) => (
          <details key={p.id}>
            <summary>
              {p.details.name} · @{name(p.contactId)} · {p.status} · {dateLabel(p.updatedAt)}
            </summary>
            <OfferDetails offer={p.details} />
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
      </section>
      <section>
        <h2>Issue purchase orders</h2>
        <p>
          Create a draft using a registered supplier, active warehouse and catalogue SKU. Only the selected
          revision and prices are shared. Draft notes stay private.
        </p>
        {!data.drafts?.length && <p>No eligible drafts.</p>}
        {data.drafts?.map((d) => (
          <details key={d.id + '-' + d.revision}>
            <summary>
              {d.reference} · Revision {d.revision} · @{d.supplier} · {d.warehouse}
            </summary>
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
                  void send('orders/' + d.id + '/release', { revision: d.revision, unitPrices: prices })
              }}
            >
              {d.lines.map((l) => (
                <label key={l.sku}>
                  {l.product} · {l.sku} × {l.quantity} {l.unit} · Unit price in LKR
                  <input name="price" type="number" min="0.01" max="999999999999.99" step="0.01" required />
                </label>
              ))}
              <button disabled={busy} type="submit">
                Issue to supplier
              </button>
            </form>
          </details>
        ))}
      </section>
      <section>
        <h2>Issued orders and invoices</h2>
        {!data.orders.length && <p>No issued orders.</p>}
        {data.orders.map((o) => (
          <details key={o.id}>
            <summary>
              {o.reference} · @{o.supplier} · {stage(o)} {o.invoicedAt && '· Invoice received'}
            </summary>
            <p>{o.note}</p>
            <Invoice order={o} />
          </details>
        ))}
      </section>
      <section>
        <h2>Supplier updates</h2>
        {data.events
          .filter((e) => e.incoming && e.kind !== 'Chat')
          .map((e) => (
            <p key={e.id}>
              {dateLabel(e.at)} · @{name(e.contactId)} · {e.reference} · {e.status} · {e.text}
            </p>
          ))}
      </section>
      <section>
        <h2>Supplier messages</h2>
        <PortalChat portal={portal} buyer />
      </section>
    </div>
  )
}
