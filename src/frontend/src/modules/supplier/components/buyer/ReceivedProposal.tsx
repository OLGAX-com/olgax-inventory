import { dateLabel } from '../../services/presentation'
import { proposalName } from '../../services/proposalRules'
import { supplierLimits } from '../../services/supplierLimits'
import type { Proposal } from '../../types/portal'
import { OfferDetails } from '../proposals/OfferDetails'

export const PENDING_REVIEW = 'Pending review'
const decisions = ['Approved', 'Revision asked', 'Rejected']

export function ReceivedProposal({
  proposal,
  supplier,
  busy,
  onDecide,
}: {
  proposal: Proposal
  supplier: string
  busy: boolean
  onDecide: (decision: object) => void
}) {
  return (
    <details>
      <summary>
        {proposalName(proposal)} · @{supplier} · {proposal.status} · {dateLabel(proposal.updatedAt)}
      </summary>
      {proposal.lines?.length ? (
        <CatalogueLines proposal={proposal} />
      ) : (
        <OfferDetails offer={proposal.details} />
      )}
      {proposal.status === PENDING_REVIEW && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const values = new FormData(event.currentTarget)
            onDecide({
              version: proposal.version,
              status: values.get('decision'),
              note: values.get('note'),
            })
          }}
        >
          <label>
            Decision
            <select required name="decision" defaultValue="">
              <option value="">Select decision</option>
              {decisions.map((decision) => (
                <option key={decision}>{decision}</option>
              ))}
            </select>
          </label>
          <label>
            Feedback
            <input name="note" maxLength={supplierLimits.noteLength} />
          </label>
          <button disabled={busy} type="submit">
            Send decision
          </button>
        </form>
      )}
    </details>
  )
}

function CatalogueLines({ proposal }: { proposal: Proposal }) {
  return (
    <section aria-label="Catalogue proposal lines">
      <h3>Catalogue proposal lines</h3>
      {proposal.lines?.map((line) => (
        <article key={line.productSkuId}>
          <strong>
            {line.product} · {line.sku}
          </strong>
          {line.variantId && <p className="p01-muted">Variant reference: {line.variantId}</p>}
          <p>
            {line.unit} · Proposed order quantity: {line.proposedOrderQuantity} · Unit price: LKR{' '}
            {line.unitPrice.toFixed(2)}
          </p>
          <p>
            Minimum order quantity: {line.minimumOrderQuantity} · Available stock:{' '}
            {line.availableQuantity ?? 'Not supplied'}
          </p>
        </article>
      ))}
      {proposal.details.message && <p>{proposal.details.message}</p>}
    </section>
  )
}
