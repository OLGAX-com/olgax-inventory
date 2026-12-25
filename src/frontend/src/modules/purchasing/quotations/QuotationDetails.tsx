import { DefinitionList, Information, Panel } from '../components/WorkspaceUI'
import type { PurchasingData, PurchasingQuotation, PurchasingRoute } from '../types/domain'
import { validityLabel } from '../utils/quotationForm'
import { dateLabel } from '../utils/workspace'

/** Products that match the catalog by ID, code and unit. Other lines cannot start a draft order. */
function findCatalogMatches(quotation: PurchasingQuotation, data: PurchasingData) {
  if (!data.suppliers.some((item) => item.id === quotation.supplierExternalId)) return []
  return quotation.lines.flatMap((line) => {
    const product = data.products.find(
      (item) =>
        item.id === line.productExternalId &&
        item.sku === line.productCodeSnapshot &&
        item.unit === line.unitSnapshot,
    )
    return product ? [{ line, product }] : []
  })
}

/** Saved drafts for the same supplier that contain at least one quoted product. */
function findRelatedDrafts(quotation: PurchasingQuotation, data: PurchasingData) {
  const quotedProducts = new Set(quotation.lines.map((line) => line.productExternalId))
  return data.orders.filter(
    (order) =>
      order.supplierId === quotation.supplierExternalId &&
      order.lines.some((line) => quotedProducts.has(line.productId)),
  )
}

export function QuotationDetails({
  quotation,
  data,
  navigate,
  editDisabled,
  onEdit,
  onOpenHistory,
}: {
  quotation: PurchasingQuotation
  data: PurchasingData
  navigate: (route: PurchasingRoute) => void
  editDisabled: boolean
  onEdit: () => void
  onOpenHistory: () => void
}) {
  const matchingProducts = findCatalogMatches(quotation, data)
  const relatedDrafts = findRelatedDrafts(quotation, data)
  return (
    <Panel
      title={`Quotation details - ${quotation.reference}`}
      subtitle="A record of values entered from an external document; not verified through a Supplier API."
    >
      <DefinitionList
        items={[
          [
            'Supplier snapshot',
            `${quotation.supplierNameSnapshot} (${quotation.supplierExternalId})`,
          ],
          ['External quote reference', quotation.externalQuotationReference || 'Not provided'],
          ['Quotation date', dateLabel(quotation.quotationDate)],
          ['Validity', validityLabel(quotation.validFrom, quotation.validUntil)],
          ['Currency', quotation.currencyCode],
          ['Saved record revision', quotation.revision],
          ['Notes', quotation.notes || 'No notes recorded'],
        ]}
      />
      {matchingProducts.map(({ line, product }) => (
        <button
          key={line.lineNumber}
          type="button"
          onClick={() =>
            navigate({
              screen: 'P04',
              supplierId: quotation.supplierExternalId,
              productId: product.id,
            })
          }
        >
          Prepare draft for {product.sku}
        </button>
      ))}
      <div className="p-inline-actions">
        <button type="button" onClick={onOpenHistory}>
          View record history
        </button>
        <button type="button" disabled={editDisabled} onClick={onEdit}>
          Edit quotation record
        </button>
      </div>
      <Information title="Purchase-order links">
        <p>
          Your saved drafts for this supplier that include a quoted product are listed here. A draft
          can be prepared when the quoted supplier and product match registered records.
        </p>
        {relatedDrafts.map((order) => (
          <p key={order.id}>
            <button
              type="button"
              className="p-order-link"
              onClick={() => navigate({ screen: 'P05', orderId: order.id })}
            >
              {order.reference} · {order.supplierId}
            </button>
          </p>
        ))}
      </Information>
    </Panel>
  )
}
