import { useState } from 'react'
import type { RealSession } from '../../../services/auth'
import { Metrics, Panel, SearchField, SelectField } from '../../purchasing/components/WorkspaceUI'
import { InboxControls, InboxLoading } from '../components/buyer/InboxStatus'
import { PENDING_REVIEW, ReceivedProposal } from '../components/buyer/ReceivedProposal'
import { SupplierUpdate } from '../components/buyer/SupplierUpdate'
import { useBuyerInbox } from '../components/buyer/useBuyerInbox'
import { match } from '../services/presentation'
import '../styles/supplier-live.css'

/** The Purchasing Manager reviews supplier proposals here and answers supplier messages. */
export function BuyerProposals({
  session,
  onExpired,
  search,
  onSearch,
}: {
  session: RealSession
  onExpired: () => void
  search: string
  onSearch: (value: string) => void
}) {
  const inbox = useBuyerInbox(session, onExpired)
  const [status, setStatus] = useState('')
  const { portal, nameOf } = inbox
  if (!portal) return <InboxLoading error={inbox.error} reload={inbox.reload} />

  const { data, busy } = portal
  const pendingCount = data.proposals.filter((item) => item.status === PENDING_REVIEW).length
  const statuses = [...new Set(data.proposals.map((proposal) => proposal.status))]
  const proposals = data.proposals.filter(
    (proposal) =>
      (!status || proposal.status === status) &&
      match(
        search,
        proposal.details.name,
        proposal.details.sku,
        ...(proposal.lines ?? []).flatMap((line) => [line.product, line.sku]),
        proposal.status,
        nameOf(proposal.contactId),
      ),
  )
  const updates = data.events.filter(
    (event) =>
      (event.incoming || event.kind === 'Chat') &&
      match(search, event.reference, event.text, event.status, nameOf(event.contactId)),
  )

  return (
    <>
      <Metrics
        items={[
          {
            label: 'Supplier proposals',
            value: data.proposals.length,
            note: 'Offers sent to your account',
          },
          { label: 'Pending review', value: pendingCount, note: 'Awaiting your decision' },
          {
            label: 'Reviewed proposals',
            value: data.proposals.length - pendingCount,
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
        <InboxControls inbox={inbox} />
      </div>
      <div className="p01-columns p-two-column sup-inbox">
        <Panel
          title="Supplier proposals"
          subtitle="Review each offer and send your decision with feedback."
        >
          {!proposals.length && <p>No matching offers.</p>}
          {proposals.map((proposal) => (
            <ReceivedProposal
              key={proposal.id}
              proposal={proposal}
              supplier={nameOf(proposal.contactId)}
              busy={busy}
              onDecide={(decision) => void inbox.send(`proposals/${proposal.id}/review`, decision)}
            />
          ))}
        </Panel>
        <Panel title="Supplier updates">
          {!updates.length && <p>No matching supplier updates.</p>}
          {updates.map((event) => (
            <SupplierUpdate
              key={event.id}
              event={event}
              supplier={nameOf(event.contactId)}
              canReply={
                event.kind === 'Chat' &&
                event.incoming &&
                data.contacts.some((contact) => contact.id === event.contactId)
              }
              busy={busy}
              onReply={(text) => portal.save('messages', { contactId: event.contactId, text })}
            />
          ))}
        </Panel>
      </div>
    </>
  )
}
