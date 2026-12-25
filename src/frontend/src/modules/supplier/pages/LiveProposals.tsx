import { useState } from 'react'
import { ProposalFormPanel } from '../components/proposals/ProposalFormPanel'
import { ProposalGuides } from '../components/proposals/ProposalGuides'
import { ProposalDetailsModal, ReviewProposalModal } from '../components/proposals/ProposalModals'
import { ProposalPreview } from '../components/proposals/ProposalPreview'
import { useProposalForm } from '../components/proposals/useProposalForm'
import { SectionTabs, type CatalogueSection } from '../components/ui/SectionTabs'
import {
  Banner,
  Metrics,
  Note,
  Panel,
  RowAction,
  Table,
  TableCell,
  TableRow,
  Tag,
} from '../components/ui/SupplierUI'
import { dateLabel, formatCount, match } from '../services/presentation'
import {
  proposalName,
  proposalPrice,
  proposalReference,
  proposalSku,
} from '../services/proposalRules'
import type { Portal, Proposal, SupplierLowStockOpportunity } from '../types/portal'
import { LiveOffers } from './LiveOffers'

export function LiveProposals({
  portal,
  search,
  opportunity,
}: {
  portal: Portal
  search: string
  opportunity?: SupplierLowStockOpportunity | null
}) {
  const [section, setSection] = useState<CatalogueSection>('proposals')
  const [reviewing, setReviewing] = useState(false)
  const [selected, setSelected] = useState<Proposal>()
  const form = useProposalForm(portal, opportunity)
  const { profile, proposals } = portal.data
  const countByStatus = (status: string) =>
    formatCount(proposals.filter((proposal) => proposal.status === status).length)
  const rows = proposals.filter((proposal) =>
    match(
      search,
      proposalReference(proposal),
      proposalName(proposal),
      proposalSku(proposal),
      proposal.status,
    ),
  )

  if (section === 'offers')
    return <LiveOffers portal={portal} search={search} onSectionChange={setSection} />

  return (
    <div className="srm-page srm-proposals">
      <SectionTabs selected={section} onChange={setSection} />
      <div className="srm-floating-badge">{profile.company || profile.name}</div>
      <Banner
        icon="idea"
        title="New product proposals go directly to the Purchasing Manager for review."
        subtitle="Include clear product specifications, LKR price, available quantity and warehouse delivery terms."
      />
      <Metrics
        items={[
          {
            label: 'SUBMITTED PROPOSALS',
            value: formatCount(proposals.filter((p) => p.status !== 'Draft').length),
            detail: 'Sent to Purchasing Manager',
            icon: 'file',
            tone: 'blue',
          },
          {
            label: 'PENDING REVIEW',
            value: countByStatus('Pending review'),
            detail: 'Awaiting buyer decision',
            icon: 'clock',
            tone: 'orange',
          },
          {
            label: 'APPROVED',
            value: countByStatus('Approved'),
            detail: 'Accepted by Purchasing Manager',
            icon: 'check',
            tone: 'green',
          },
          {
            label: 'DRAFTS',
            value: countByStatus('Draft'),
            detail: 'Saved proposal concepts',
            icon: 'clipboard',
            tone: 'teal',
          },
        ]}
      />
      {form.notice && <Note>{form.notice}</Note>}
      {form.editing && (
        <button type="button" className="srm-btn-soft" onClick={() => form.open()}>
          Cancel editing {proposalReference(form.editing)}
        </button>
      )}
      <div className="srm-proposal-grid">
        <ProposalFormPanel portal={portal} form={form} onReview={() => setReviewing(true)} />
        <div className="srm-proposal-side">
          <ProposalPreview portal={portal} form={form} />
          <ProposalGuides deliveryTip="All deliveries go to the designated warehouse" />
        </div>
      </div>
      <Panel
        title="My Proposals"
        subtitle="Open a draft or a requested revision to continue editing."
      >
        <Table
          className="srm-table-proposals"
          columns={['PROPOSAL', 'PRODUCT', 'UNIT PRICE', 'UPDATED', 'STATUS', 'ACTION']}
        >
          {rows.map((proposal) => (
            <TableRow
              key={proposal.id}
              items={[
                proposalReference(proposal),
                <TableCell primary={proposalName(proposal)} secondary={proposalSku(proposal)} />,
                proposalPrice(proposal),
                dateLabel(proposal.updatedAt),
                <Tag>{proposal.status}</Tag>,
                <RowAction onClick={() => setSelected(proposal)}>Details</RowAction>,
              ]}
            />
          ))}
          {!rows.length && <p className="sp-live-empty">No matching proposals.</p>}
        </Table>
      </Panel>
      {reviewing && (
        <ReviewProposalModal portal={portal} form={form} onClose={() => setReviewing(false)} />
      )}
      {selected && (
        <ProposalDetailsModal
          portal={portal}
          proposal={selected}
          onEdit={() => {
            form.open(selected)
            setSelected(undefined)
            document.querySelector('.srm-proposal-form')?.scrollIntoView()
          }}
          onClose={() => setSelected(undefined)}
        />
      )}
    </div>
  )
}
