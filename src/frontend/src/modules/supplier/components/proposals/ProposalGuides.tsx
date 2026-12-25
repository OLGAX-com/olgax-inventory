import { PageIcon } from '../ui/PageIcon'
import { Panel, StepList } from '../ui/SupplierUI'

const reviewSteps = [
  ['Supplier submits product proposal', 'Product, price and delivery information'],
  ['Purchasing Manager reviews', 'Checks budget, product and suitability'],
  ['Approve, request revision or reject', 'Decision is recorded by the buyer'],
  ['Supplier receives decision', 'Check proposal status and any feedback'],
] as const

/** Explains the review process and gives tips. The delivery tip differs between Demo and Real. */
export function ProposalGuides({ deliveryTip }: { deliveryTip: string }) {
  return (
    <>
      <Panel title="Proposal Review Workflow" subtitle="After supplier submits a new product offer">
        <StepList steps={[...reviewSteps]} />
      </Panel>
      <Panel title="Before You Submit">
        <div className="srm-tips">
          ✓ Include correct pricing in Sri Lankan Rupees
          <br />✓ Enter MOQ and available stock clearly
          <br />✓ {deliveryTip}
        </div>
      </Panel>
    </>
  )
}

export function ProposalFormActions({
  onSaveDraft,
  onPreview,
}: {
  onSaveDraft: () => void
  onPreview: () => void
}) {
  return (
    <div className="srm-form-actions">
      <button className="srm-btn-soft" type="button" onClick={onSaveDraft}>
        Save Draft
      </button>
      <button className="srm-btn-soft" type="button" onClick={onPreview}>
        Preview Proposal
      </button>
      <button className="srm-btn-primary" type="submit">
        Submit to Purchasing Manager <PageIcon name="arrow" size={15} />
      </button>
    </div>
  )
}
