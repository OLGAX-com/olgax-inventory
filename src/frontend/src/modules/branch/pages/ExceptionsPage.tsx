import { useState } from 'react'
import { matchesSearch } from '../../../utils/search'
import { DemoStaffMessage } from '../components/exceptions/DemoStaffMessage'
import { BranchTable, PageFrame, Panel, StatCard } from '../components/ui/BranchUI'
import { useBranchDemo } from '../data/branchDemoStore'
import { expiredBatches, nearExpiryBatches, staffMessageTemplates } from '../data/demo/exceptions'

const messagesId = 'bm-staff-message-drafts'
const scrollToMessages = () =>
  document.getElementById(messagesId)?.scrollIntoView({ behavior: 'smooth' })

export function ExceptionsPage() {
  const { staffMessages, setStaffMessages } = useBranchDemo()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All expiry exceptions')
  const [selectedSku, setSelectedSku] = useState('')
  const isFound = (batch: { name: string; sku: string }) =>
    matchesSearch(query, [`${batch.name} ${batch.sku}`])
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
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label="Exception filter"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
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
            <BranchTable
              columns={[
                'Item / Sample batch',
                'Quantity',
                'Expiry / Time left',
                'Manager alert',
                'Staff message',
                'Action',
              ]}
            >
              {nearExpiryBatches.filter(isFound).map((batch) => (
                <tr key={batch.sku} className={selectedSku === batch.sku ? 'bp-selected' : ''}>
                  <td>
                    <b>⬡ {batch.name}</b>
                    <small>{batch.sku} · LOT-2026</small>
                  </td>
                  <td>{batch.amount}</td>
                  <td>
                    {batch.expiry}
                    <small>Near expiry</small>
                  </td>
                  <td>
                    {batch.reported}
                    <small>Reported by {batch.staff}</small>
                  </td>
                  <td>{batch.status}</td>
                  <td>
                    <button
                      className="bp-secondary bp-small"
                      onClick={() => {
                        setSelectedSku(batch.sku)
                        scrollToMessages()
                      }}
                    >
                      Compose offer
                    </button>
                  </td>
                </tr>
              ))}
            </BranchTable>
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
            <BranchTable
              columns={[
                'Item / Sample batch',
                'Quantity',
                'Expiry date',
                'Manager alert',
                'Staff message',
                'Action',
              ]}
            >
              {expiredBatches.filter(isFound).map((batch) => (
                <tr key={batch.sku}>
                  <td>
                    <b>⬡ {batch.name}</b>
                    <small>{batch.sku}</small>
                  </td>
                  <td>{batch.amount}</td>
                  <td>{batch.expiry}</td>
                  <td>{batch.reported}</td>
                  <td>{batch.status}</td>
                  <td>
                    <button className="bp-secondary bp-small" onClick={scrollToMessages}>
                      Compose removal
                    </button>
                  </td>
                </tr>
              ))}
            </BranchTable>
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
        <div id={messagesId} className="bp-two">
          {staffMessageTemplates.map((template) => (
            <DemoStaffMessage
              key={template.type}
              template={template}
              onSend={(message) => setStaffMessages((all) => [message, ...all])}
            />
          ))}
        </div>
      </Panel>
      <Panel
        title="Staff communication history"
        subtitle="Sample sent messages · Sent by Sandeepa Dilmina"
        action={<span className="bp-pill">{staffMessages.length} messages sent</span>}
      >
        {staffMessages.map((message) => (
          <div className="bp-sent-message" key={message.id}>
            <span>▤</span>
            <div>
              <b>{message.subject}</b>
              <small>
                {message.recipient} · {message.body}
              </small>
              <em>{message.date}</em>
            </div>
            <span className="bp-status bp-status--approved">Sent · locally</span>
          </div>
        ))}
      </Panel>
    </PageFrame>
  )
}
