import type { PurchasingQuotation, PurchasingQuotationLine } from '../types/domain'
import { validityLabel } from '../utils/quotationForm'
import { dateLabel } from '../utils/workspace'

/** One product line together with the quotation that contains it. */
export type QuotationRow = { quotation: PurchasingQuotation; line: PurchasingQuotationLine }

export function QuotationTable({
  rows,
  compared,
  editDisabled,
  onCompare,
  onOpen,
  onEdit,
}: {
  rows: QuotationRow[]
  /** IDs of the quotations that are ticked for comparison. */
  compared: string[]
  editDisabled: boolean
  onCompare: (quotationId: string, selected: boolean) => void
  onOpen: (quotation: PurchasingQuotation) => void
  onEdit: (quotation: PurchasingQuotation) => void
}) {
  return (
    <div className="p-table-wrap">
      <table className="p-table">
        <caption className="p01-sr-only">
          Saved supplier quotation product lines and comparison values
        </caption>
        <thead>
          <tr>
            <th scope="col">Compare</th>
            <th scope="col">Product</th>
            <th scope="col">Supplier snapshot</th>
            <th scope="col">Quote reference</th>
            <th scope="col">Quoted unit price</th>
            <th scope="col">Quoted quantity</th>
            <th scope="col">Availability</th>
            <th scope="col">Validity</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ quotation, line }) => (
            <tr key={`${quotation.id}-${line.lineNumber}`}>
              <td>
                <input
                  type="checkbox"
                  aria-label={`Compare ${line.productNameSnapshot} from ${quotation.supplierNameSnapshot}`}
                  checked={compared.includes(quotation.id)}
                  onChange={(event) => onCompare(quotation.id, event.target.checked)}
                />
              </td>
              <th scope="row">
                {line.productNameSnapshot}
                <small className="p-quote-secondary">
                  {line.productCodeSnapshot} · {line.unitSnapshot}
                </small>
              </th>
              <td>
                {quotation.supplierNameSnapshot}
                <small className="p-quote-secondary">
                  External ID: {quotation.supplierExternalId}
                </small>
              </td>
              <td>
                {quotation.externalQuotationReference || quotation.reference}
                <small className="p-quote-secondary">
                  Dated {dateLabel(quotation.quotationDate)}
                </small>
              </td>
              <td>
                {quotation.currencyCode} {line.unitPrice}
                <small className="p-quote-secondary">per {line.unitSnapshot}</small>
              </td>
              <td>
                {line.quotedQuantity} {line.unitSnapshot}
              </td>
              <td>
                {line.availableQuantity === null
                  ? 'Not stated'
                  : `${line.availableQuantity} ${line.unitSnapshot}`}
              </td>
              <td>{validityLabel(quotation.validFrom, quotation.validUntil)}</td>
              <td>
                <div className="p-quote-row-actions">
                  <button type="button" onClick={() => onOpen(quotation)}>
                    Details
                  </button>
                  <button type="button" disabled={editDisabled} onClick={() => onEdit(quotation)}>
                    Edit
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function SelectedQuotationTable({ rows }: { rows: QuotationRow[] }) {
  return (
    <div className="p-table-wrap">
      <table className="p-table">
        <caption className="p01-sr-only">Selected supplier quotation values</caption>
        <thead>
          <tr>
            <th scope="col">Product</th>
            <th scope="col">Supplier</th>
            <th scope="col">Price / unit</th>
            <th scope="col">Available</th>
            <th scope="col">Valid until</th>
            <th scope="col">Currency / unit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ quotation, line }) => (
            <tr key={`${quotation.id}-${line.lineNumber}`}>
              <th scope="row">{line.productNameSnapshot}</th>
              <td>{quotation.supplierNameSnapshot}</td>
              <td>{line.unitPrice}</td>
              <td>{line.availableQuantity ?? 'Not stated'}</td>
              <td>{quotation.validUntil ? dateLabel(quotation.validUntil) : 'Not stated'}</td>
              <td>
                {quotation.currencyCode} / {line.unitSnapshot}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
