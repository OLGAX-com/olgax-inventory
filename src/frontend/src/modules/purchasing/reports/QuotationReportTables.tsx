import { Panel } from '../components/WorkspaceUI'
import type { PurchasingQuotation, PurchasingRoute } from '../types/domain'
import {
  getCompatibleQuotationGroups,
  getQuotationActivityReport,
  groupQuotationsBySupplier,
  sumDecimalStrings,
} from '../utils/quotationActivity'
import { dateLabel } from '../utils/workspace'

/** `ready` is false while the quotations load, so the page does not say that there are none. */
export function QuotationActivityTable({
  quotations,
  ready,
  navigate,
}: {
  quotations: PurchasingQuotation[]
  ready: boolean
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <Panel
      title="Saved quotation activity"
      subtitle="Counts, lines, and quantities come from the quotation API. Unit-price comparisons are grouped only for the same product reference, unit, and currency; no winner is selected."
    >
      {ready && quotations.length === 0 && (
        <p className="p01-empty" role="status">
          No saved quotations match these filters.
        </p>
      )}
      {ready && quotations.length > 0 && (
        <div className="p-table-wrap">
          <table className="p-table">
            <caption className="p01-sr-only">Saved supplier quotation activity</caption>
            <thead>
              <tr>
                <th scope="col">Quotation</th>
                <th scope="col">Supplier snapshot</th>
                <th scope="col">Date</th>
                <th scope="col">Products</th>
                <th scope="col">Lines</th>
                <th scope="col">Quantity</th>
                <th scope="col">Currency</th>
                <th scope="col">Open</th>
              </tr>
            </thead>
            <tbody>
              {quotations.map((quotation) => (
                <tr key={quotation.id}>
                  <th scope="row">
                    {quotation.reference}
                    <small className="p-quote-secondary">
                      {quotation.externalQuotationReference || 'No external reference'}
                    </small>
                  </th>
                  <td>{quotation.supplierNameSnapshot}</td>
                  <td>{dateLabel(quotation.quotationDate)}</td>
                  <td>{new Set(quotation.lines.map((line) => line.productExternalId)).size}</td>
                  <td>{quotation.lines.length}</td>
                  <td>{sumDecimalStrings(quotation.lines.map((line) => line.quotedQuantity))}</td>
                  <td>{quotation.currencyCode}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() =>
                        navigate({
                          screen: 'P06',
                          quotationId: quotation.id,
                          supplierId: quotation.supplierExternalId,
                        })
                      }
                    >
                      View comparison
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

/** Puts quoted prices side by side only when product, unit and currency are the same. */
export function ComparablePricesTable({ quotations }: { quotations: PurchasingQuotation[] }) {
  const compatibleGroups = getCompatibleQuotationGroups(quotations)
  return (
    <Panel
      title="Comparable quoted unit prices"
      subtitle="Rows appear only when quotations share an exact product reference, normalized unit, and currency. Values remain supplier-provided quotations."
    >
      {compatibleGroups.length === 0 ? (
        <p className="p01-empty" role="status">
          No compatible quotation pairs are present in this filtered report.
        </p>
      ) : (
        <div className="p-table-wrap">
          <table className="p-table">
            <caption className="p01-sr-only">Compatible quotation unit-price groups</caption>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Unit</th>
                <th scope="col">Currency</th>
                <th scope="col">Supplier snapshot</th>
                <th scope="col">Quote reference</th>
                <th scope="col">Quoted unit price</th>
              </tr>
            </thead>
            <tbody>
              {compatibleGroups.flatMap((group) =>
                group.offers.map(({ quotation, line }) => (
                  <tr key={`${quotation.id}-${line.lineNumber}`}>
                    <th scope="row">
                      {group.productNameSnapshot}
                      <small className="p-quote-secondary">{group.productCodeSnapshot}</small>
                    </th>
                    <td>{group.unitSnapshot}</td>
                    <td>{group.currencyCode}</td>
                    <td>{quotation.supplierNameSnapshot}</td>
                    <td>{quotation.reference}</td>
                    <td>{line.unitPrice}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

export function QuotationsBySupplierTable({ quotations }: { quotations: PurchasingQuotation[] }) {
  const quotationsBySupplier = groupQuotationsBySupplier(quotations)
  return (
    <Panel
      title="Quotation activity by supplier"
      subtitle="Supplier snapshots are labels recorded with the quotation. Counts and quantities do not rate supplier performance."
    >
      {quotationsBySupplier.length === 0 ? (
        <p className="p01-empty" role="status">
          No supplier quotation activity matches these filters.
        </p>
      ) : (
        <div className="p-table-wrap">
          <table className="p-table">
            <caption className="p01-sr-only">
              Quotation activity by saved supplier reference
            </caption>
            <thead>
              <tr>
                <th scope="col">Supplier snapshot</th>
                <th scope="col">Supplier reference</th>
                <th scope="col">Quotations</th>
                <th scope="col">Products</th>
                <th scope="col">Lines</th>
                <th scope="col">Quoted quantity</th>
              </tr>
            </thead>
            <tbody>
              {quotationsBySupplier.map((group) => {
                const summary = getQuotationActivityReport(group.quotations)
                return (
                  <tr key={group.id}>
                    <th scope="row">{group.name}</th>
                    <td>{group.id}</td>
                    <td>{summary.quotationCount}</td>
                    <td>{summary.productCount}</td>
                    <td>{summary.lineCount}</td>
                    <td>{summary.quantity}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
