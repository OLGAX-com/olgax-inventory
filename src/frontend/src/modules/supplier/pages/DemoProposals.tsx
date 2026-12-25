import { useState } from 'react'
import {
  DemoDetailsModal,
  DemoDraftModal,
  DemoReviewModal,
  DemoSubmittedModal,
} from '../components/proposals/DemoProposalModals'
import { DeliveryAndMessage, NewProductFields } from '../components/proposals/NewProductFields'
import { ProposalFormActions, ProposalGuides } from '../components/proposals/ProposalGuides'
import { PageIcon } from '../components/ui/PageIcon'
import {
  Banner,
  Metrics,
  Panel,
  RowAction,
  Table,
  TableCell,
  TableRow,
  Tag,
} from '../components/ui/SupplierUI'
import { proposalTone, sampleProduct, sampleProposals } from '../data/demo/proposals'
import { match } from '../services/presentation'
import { canSubmitProposal, offerPrice } from '../services/proposalRules'
import type { Offer } from '../types/portal'

type OpenModal = 'review' | 'submitted' | 'draft' | 'details' | null

/** Demo version of the Proposals page. Nothing is sent or saved. */
export function DemoProposals({ search = '' }: { search?: string }) {
  const [offer, setOffer] = useState<Offer>(sampleProduct)
  const [modal, setModal] = useState<OpenModal>(null)
  const [selected, setSelected] = useState(sampleProposals[0])
  const change = (key: keyof Offer, value: string) =>
    setOffer((current) => ({ ...current, [key]: value }))
  const closeModal = () => setModal(null)
  const beginReview = () => {
    if (canSubmitProposal('new-product', offer, [])) setModal('review')
    else window.alert('Complete required product, description, price and minimum-order fields.')
  }
  return (
    <div className="srm-page srm-proposals">
      <div className="srm-floating-badge">LankaTrade Distributors</div>
      <Banner
        icon="idea"
        title="New product proposals go directly to the Purchasing Manager for review."
        subtitle="Include clear product specifications, LKR price, available quantity and warehouse delivery terms."
      />
      <Metrics
        items={[
          {
            label: 'SUBMITTED PROPOSALS',
            value: '07',
            detail: 'Sent to Purchasing Manager',
            icon: 'file',
            tone: 'blue',
          },
          {
            label: 'PENDING REVIEW',
            value: '03',
            detail: 'Awaiting buyer decision',
            icon: 'clock',
            tone: 'orange',
          },
          {
            label: 'APPROVED',
            value: '02',
            detail: 'Accepted by Purchasing Manager',
            icon: 'check',
            tone: 'green',
          },
          {
            label: 'DRAFTS',
            value: '02',
            detail: 'Saved proposal concepts',
            icon: 'clipboard',
            tone: 'teal',
          },
        ]}
      />
      <div className="srm-proposal-grid">
        <Panel
          title="Create New Product Proposal"
          subtitle="Offer your new product with pricing and technical information."
          badge={<Tag>DRAFT PREVIEW</Tag>}
          className="srm-proposal-form"
        >
          <form
            onSubmit={(event) => {
              event.preventDefault()
              beginReview()
            }}
          >
            <div className="srm-form-divider">PRODUCT INFORMATION</div>
            <NewProductFields offer={offer} onChange={change} />
            <DeliveryAndMessage
              destination="AUREVIX Central Warehouse (warehouse only)"
              message={offer.message}
              onMessageChange={(value) => change('message', value)}
            />
            <ProposalFormActions onSaveDraft={() => setModal('draft')} onPreview={beginReview} />
          </form>
        </Panel>
        <div className="srm-proposal-side">
          <SampleProductPreview offer={offer} />
          <ProposalGuides deliveryTip="All deliveries go to Central Warehouse" />
        </div>
      </div>
      <Panel
        title="Recent Product Proposals"
        subtitle="Monitor product suggestions submitted for Purchasing Manager review."
        badge={<Tag>SAMPLE RECORDS</Tag>}
        className="srm-history-card"
      >
        <Table
          className="srm-table-proposals"
          columns={['PROPOSAL ID', 'PRODUCT', 'PROPOSED PRICE', 'SUBMITTED', 'STATUS', 'ACTION']}
        >
          {sampleProposals
            .filter((proposal) => match(search, proposal.id, proposal.name, proposal.status))
            .map((proposal) => (
              <TableRow
                key={proposal.id}
                items={[
                  <TableCell primary={proposal.id} secondary="New product offer" />,
                  <TableCell primary={proposal.name} secondary={proposal.sku} />,
                  proposal.price,
                  proposal.date,
                  <Tag tone={proposalTone(proposal.status)}>{proposal.status}</Tag>,
                  <RowAction
                    onClick={() => {
                      setSelected(proposal)
                      setModal('details')
                    }}
                  >
                    Details
                  </RowAction>,
                ]}
              />
            ))}
        </Table>
        <p className="srm-table-foot">
          Purchasing Manager approvals and requested revisions appear here when backend
          notifications are connected.
        </p>
      </Panel>
      <div className="srm-bottom-tip">
        <PageIcon name="check" />{' '}
        <div>
          <strong>Supplier proposes · Purchasing Manager decides</strong>
          <small>
            All product and price values are illustrative Figma data. Actual submissions require an
            approved API and database.
          </small>
        </div>
      </div>
      {modal === 'review' && (
        <DemoReviewModal
          offer={offer}
          onClose={closeModal}
          onSubmit={() => setModal('submitted')}
        />
      )}
      {modal === 'submitted' && <DemoSubmittedModal offer={offer} onClose={closeModal} />}
      {modal === 'draft' && <DemoDraftModal offer={offer} onClose={closeModal} />}
      {modal === 'details' && <DemoDetailsModal proposal={selected} onClose={closeModal} />}
    </div>
  )
}

function SampleProductPreview({ offer }: { offer: Offer }) {
  return (
    <Panel title="Product Preview" subtitle="How the Purchasing Manager sees your offer">
      <div className="srm-product-showcase">
        <div className="srm-tea-pack">
          <span>LankaTrade</span>
          <img width="30" height="30" src="/figma-assets/supplier-tea-leaf.svg" alt="" />
          <strong>GREEN TEA</strong>
          <small>100 g</small>
        </div>
      </div>
      <Tag tone="teal">{offer.category.toUpperCase()}</Tag>
      <h3>{offer.name}</h3>
      <small>
        SKU: {offer.sku} · Pack ({offer.unit})
      </small>
      <strong className="srm-product-price">{offerPrice(offer)}</strong>
      <small>per pack · MOQ: {offer.moq} packs</small>
      <div className="srm-preview-footer">
        Supplier · LankaTrade Distributors
        <br />
        Recipient · Purchasing Manager
      </div>
    </Panel>
  )
}
