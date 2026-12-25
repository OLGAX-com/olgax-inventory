import type { SupplierLowStockOpportunity } from '../types/portal'

export function LowStockOpportunityCard({
  opportunity,
  onPrepare,
}: {
  opportunity: SupplierLowStockOpportunity
  onPrepare: (opportunity: SupplierLowStockOpportunity) => void
}) {
  return (
    <article className="sp-low-stock-opportunity">
      <div>
        <strong>
          {opportunity.productName} · {opportunity.sku}
        </strong>
        <small>
          {opportunity.requiredQuantity} {opportunity.unitName} requested · {opportunity.reference}
        </small>
      </div>
      <button type="button" className="sp-view-all" onClick={() => onPrepare(opportunity)}>
        Prepare proposal
      </button>
    </article>
  )
}
