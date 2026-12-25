import { useState } from 'react'
import type { StaffMessage } from '../data/portalData'
import { useBranchDemo } from '../data/branchDemoStore'
import { PageFrame, Panel, StatCard } from './Shared'
import { showBranchPopup } from '../components/branchPopupEvents'
const near = [
  {
    name: 'Fresh milk · 1 L',
    sku: 'SKU-001',
    amount: '24 units',
    expiry: '22 Oct 2026',
    reported: '20 Oct · 08:00',
    staff: 'Diluni',
    status: 'Draft · not sent',
  },
  {
    name: 'Strawberry yogurt · 80 g',
    sku: 'SKU-009',
    amount: '18 units',
    expiry: '23 Oct 2026',
    reported: '19 Oct · 11:40',
    staff: 'Amaya',
    status: 'Not sent',
  },
  {
    name: 'Sandwich bread · 450 g',
    sku: 'SKU-010',
    amount: '12 units',
    expiry: '21 Oct 2026',
    reported: '18 Oct · 08:00',
    staff: 'Nimal',
    status: 'Sent · 20 Oct',
  },
]
const expired = [
  {
    name: 'Fresh cream · 200 ml',
    sku: 'SKU-011',
    amount: '8 units',
    expiry: '19 Oct 2026',
    reported: '20 Oct · 09:00',
    status: 'Draft · not sent',
  },
  {
    name: 'Orange juice · 1 L',
    sku: 'SKU-012',
    amount: '6 units',
    expiry: '18 Oct 2026',
    reported: '19 Oct · 08:00',
    status: 'Sent · 18 Oct',
  },
]
function Draft({
  type,
  initial,
  onSend,
}: {
  type: string
  initial: string
  onSend: (item: StaffMessage) => void
}) {
  const [recipients, setRecipients] = useState(
      type === 'Offer at sell-first' ? 'Sales & Cashiers' : 'Stock team',
    ),
    [subject, setSubject] = useState(type),
    [body, setBody] = useState(initial),
    [feedback, setFeedback] = useState('')
  const send = () => {
    if (!body.trim() || !subject.trim()) {
      setFeedback('Subject and message are required.')
      return
    }
    onSend({
      id: `SM-${Date.now()}`,
      type,
      subject,
      body,
      recipient: recipients,
      date: new Date().toLocaleString(),
    })
    setFeedback('')
    showBranchPopup({
      kind: type === 'Offer at sell-first' ? 'staff-offer' : 'staff-removal',
      recipient: recipients,
      subject,
    })
  }
  return (
    <div className="bp-draft">
      <div className="bp-draft-heading">
        <strong>{type} message</strong>
        <span className="bp-pill">Draft · not sent</span>
      </div>
      <div className="bp-highlight">
        {type === 'Offer at sell-first'
          ? 'FRESH MILK · 24 units · Expires 22 Oct 2026'
          : 'FRESH CREAM · 8 expired units · Expired 19 Oct 2026'}
      </div>
      <div className="bp-form-grid">
        <label>
          To · Moratuwa Branch staff
          <select value={recipients} onChange={(e) => setRecipients(e.target.value)}>
            <option>Sales & Cashiers</option>
            <option>Stock team</option>
            <option>All branch staff</option>
          </select>
        </label>
        <label>
          Template
          <select defaultValue={type}>
            <option>{type}</option>
            <option>General instruction</option>
          </select>
        </label>
      </div>
      <label>
        Subject
        <input value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <label>
        Editable message
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8} />
      </label>
      <div className="bp-draft-actions">
        <button
          className="bp-secondary"
          onClick={() =>
            setFeedback('Draft remains on this page. Save/Send to persist it locally.')
          }
        >
          Save draft
        </button>
        <button className="bp-primary" onClick={send}>
          Send staff message
        </button>
      </div>
      {feedback && (
        <p className="bp-feedback" role="status">
          {feedback}
        </p>
      )}
    </div>
  )
}
export function ExceptionsPage() {
  const { staffMessages, setStaffMessages } = useBranchDemo()
  const [query, setQuery] = useState(''),
    [category, setCategory] = useState('All expiry exceptions'),
    [focus, setFocus] = useState('')
  const add = (m: StaffMessage) => setStaffMessages((all) => [m, ...all])
  const filter = (r: { name: string; sku: string }) =>
    `${r.name} ${r.sku}`.toLowerCase().includes(query.toLowerCase())
  return (
    <PageFrame
      title="Exceptions"
      subtitle="Act on expiry alerts, brief your team and keep unsafe items off sale."
      tag="Moratuwa Branch · BR_001"
    >
      <div className="bp-toolbar">
        <input
          aria-label="Search exceptions"
          placeholder="Search item, SKU or batch..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Exception filter"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option>All expiry exceptions</option>
          <option>Near expiry</option>
          <option>Expired</option>
        </select>
        <span className="bp-muted">Sample data · As of 20 Oct 2026, 10:00</span>
      </div>
      <div className="bp-stats bp-stats--three">
        <StatCard
          label="NEAR EXPIRY"
          value="3 batches"
          caption="Prioritize selling"
          tone="orange"
        />
        <StatCard label="EXPIRED" value="2 batches" caption="Stop sale & remove" tone="red" />
        <StatCard
          label="STAFF MESSAGES TO SEND"
          value="3 to send"
          caption="Send now to staff"
          tone="blue"
        />
      </div>
      <div className="bp-callout">
        ⚠ <strong>Manager alerts arrive 7 days before expiry.</strong> Illustrated batches and
        quantities only — do not use this to dispose of actual stock.
      </div>
      {category !== 'Expired' && (
        <Panel
          title="Near expiry — prioritize selling"
          subtitle="Act on near-expired offer and sell before the batch expiry date."
          action={<span className="bp-tag-orange">3 batches · 54 units</span>}
        >
          <div className="bp-table-scroll">
            <table className="bp-native-table">
              <thead>
                <tr>
                  <th>Item / Sample batch</th>
                  <th>Quantity</th>
                  <th>Expiry / Time left</th>
                  <th>Manager alert</th>
                  <th>Staff message</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {near.filter(filter).map((x) => (
                  <tr key={x.sku} className={focus === x.sku ? 'bp-selected' : ''}>
                    <td>
                      <b>⬡ {x.name}</b>
                      <small>{x.sku} · LOT-2026</small>
                    </td>
                    <td>{x.amount}</td>
                    <td>
                      {x.expiry}
                      <small>Near expiry</small>
                    </td>
                    <td>
                      {x.reported}
                      <small>Reported by {x.staff}</small>
                    </td>
                    <td>{x.status}</td>
                    <td>
                      <button
                        className="bp-secondary bp-small"
                        onClick={() => {
                          setFocus(x.sku)
                          document
                            .getElementById('bm-staff-message-drafts')
                            ?.scrollIntoView({ behavior: 'smooth' })
                        }}
                      >
                        Compose offer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {category !== 'Near expiry' && (
        <Panel
          title="Expired — stop sale & remove from stock"
          subtitle="Expired products are not safe for sale. Ask staff to isolate items and submit a removal request."
          action={<span className="bp-tag-red">2 batches · 14 units</span>}
        >
          <div className="bp-table-scroll">
            <table className="bp-native-table">
              <thead>
                <tr>
                  <th>Item / Sample batch</th>
                  <th>Quantity</th>
                  <th>Expiry date</th>
                  <th>Manager alert</th>
                  <th>Staff message</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {expired.filter(filter).map((x) => (
                  <tr key={x.sku}>
                    <td>
                      <b>⬡ {x.name}</b>
                      <small>{x.sku}</small>
                    </td>
                    <td>{x.amount}</td>
                    <td>{x.expiry}</td>
                    <td>{x.reported}</td>
                    <td>{x.status}</td>
                    <td>
                      <button
                        className="bp-secondary bp-small"
                        onClick={() =>
                          document
                            .getElementById('bm-staff-message-drafts')
                            ?.scrollIntoView({ behavior: 'smooth' })
                        }
                      >
                        Compose removal
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="bp-info bp-info--red">
            ⚠ Message sent ≠ stock removed. A stock removal request and approval are still required.
          </p>
        </Panel>
      )}
      <Panel
        title="Quick staff messages"
        subtitle="Review stock alerts and edit the prepared templates before sending. Both messages below are starter sample drafts."
        action={<span className="bp-pill">2 selected batches</span>}
      >
        <div id="bm-staff-message-drafts" className="bp-two">
          <Draft
            type="Offer at sell-first"
            initial="Team, our Fresh Milk (SKU-001), batch LOT-2712, expires soon. Please prioritize selling these units today and keep the batch isolated if expiry arrives."
            onSend={add}
          />
          <Draft
            type="Stop sale & remove"
            initial="Team, 8 units of Fresh Cream have expired. Stop sale immediately, isolate the items, and start the approved removal process."
            onSend={add}
          />
        </div>
      </Panel>
      <Panel
        title="Staff communication history"
        subtitle="Sample sent messages · Sent by Sandeepa Dilmina"
        action={<span className="bp-pill">{staffMessages.length} messages sent</span>}
      >
        {staffMessages.map((m) => (
          <div className="bp-sent-message" key={m.id}>
            <span>▤</span>
            <div>
              <b>{m.subject}</b>
              <small>
                {m.recipient} · {m.body}
              </small>
              <em>{m.date}</em>
            </div>
            <span className="bp-status bp-status--approved">Sent · locally</span>
          </div>
        ))}
      </Panel>
    </PageFrame>
  )
}
