import type { PurchasingQuotation, PurchasingRoute } from '../types/domain'
import { utcLabel } from '../utils/workspace'

export function QuotationHistoryTable({
  quotations,
  selectedId,
  onSelect,
  navigate,
}: {
  quotations: PurchasingQuotation[]
  selectedId: string
  onSelect: (quotationId: string) => void
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <div className="p-table-wrap">
      <table className="p-table">
        <caption className="p01-sr-only">
          Saved quotation records available for history inspection
        </caption>
        <thead>
          <tr>
            <th scope="col">Quotation</th>
            <th scope="col">Supplier snapshot</th>
            <th scope="col">Saved</th>
            <th scope="col">Current revision</th>
            <th scope="col">Lines</th>
            <th scope="col">History</th>
            <th scope="col">Comparison</th>
          </tr>
        </thead>
        <tbody>
          {quotations.map((quotation) => (
            <tr key={quotation.id}>
              <th scope="row">{quotation.reference}</th>
              <td>{quotation.supplierNameSnapshot}</td>
              <td>{utcLabel(quotation.updatedAtUtc)}</td>
              <td>{quotation.revision}</td>
              <td>{quotation.lines.length}</td>
              <td>
                <button
                  type="button"
                  aria-pressed={selectedId === quotation.id}
                  onClick={() => onSelect(quotation.id)}
                >
                  View revisions
                </button>
              </td>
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
                  Open quotation
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
