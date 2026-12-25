import { proposalReference, type ProposalType } from '../../services/proposalRules'
import type { Portal } from '../../types/portal'
import { Panel, Tag } from '../ui/SupplierUI'
import { CatalogueLineFields } from './CatalogueLineFields'
import { DeliveryAndMessage, NewProductFields } from './NewProductFields'
import { ProposalFormActions } from './ProposalGuides'
import type { ProposalForm } from './useProposalForm'

export function ProposalFormPanel({
  portal,
  form,
  onReview,
}: {
  portal: Portal
  form: ProposalForm
  onReview: () => void
}) {
  const { draft, editing } = form
  const { contacts } = portal.data
  return (
    <Panel
      title={editing ? 'Edit ' + proposalReference(editing) : 'Create New Product Proposal'}
      subtitle="Offer your new product with pricing and technical information."
      badge={<Tag>DRAFT PREVIEW</Tag>}
      className="srm-proposal-form"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onReview()
        }}
      >
        <div className="srm-form-divider">PRODUCT INFORMATION</div>
        <label className="srm-field srm-field-wide">
          <span>PROPOSAL TYPE</span>
          <select
            value={draft.type}
            onChange={(event) => form.changeType(event.target.value as ProposalType)}
          >
            <option value="new-product">New product not in the catalogue</option>
            <option value="catalogue">Existing catalogue products</option>
          </select>
        </label>
        {draft.type === 'new-product' ? (
          <NewProductFields offer={draft.offer} onChange={form.changeOffer} />
        ) : (
          <CatalogueLineFields portal={portal} form={form} />
        )}
        <DeliveryAndMessage
          destination="Receiving warehouse specified on the order"
          message={draft.offer.message}
          onMessageChange={(value) => form.changeOffer('message', value)}
        />
        <label className="srm-field srm-field-wide">
          <span>PURCHASING MANAGER</span>
          <select value={draft.buyerId} onChange={(event) => form.changeBuyer(event.target.value)}>
            <option value="">
              {contacts.length
                ? 'Select a recipient before submitting'
                : 'No active Purchasing Manager. You can save a draft.'}
            </option>
            {contacts.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.name} (@{contact.username})
              </option>
            ))}
          </select>
        </label>
        {portal.error && <p role="alert">{portal.error}</p>}
        <ProposalFormActions onSaveDraft={() => void form.save(false)} onPreview={onReview} />
      </form>
    </Panel>
  )
}
