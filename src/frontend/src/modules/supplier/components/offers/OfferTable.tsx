import { formatLocalDateTime } from '../../../../utils/dateTime'
import type { offerPages } from '../../services/offerRules'
import { offerCurrentDisplayStatus } from '../../services/workflowPresentation'
import type { SupplierOffer } from '../../types/portal'
import { RowAction, Table, TableCell, TableRow, Tag } from '../ui/SupplierUI'

const statusTone = { Active: 'green', Expired: 'orange', Withdrawn: 'red' } as const

export function OfferTable({
  offers,
  onEdit,
  onHistory,
  onWithdraw,
}: {
  offers: SupplierOffer[]
  onEdit: (offer: SupplierOffer) => void
  onHistory: (offer: SupplierOffer) => void
  onWithdraw: (offer: SupplierOffer) => void
}) {
  return (
    <Table
      className="srm-table-offers"
      columns={[
        'SKU / PRODUCT',
        'UNIT PRICE',
        'AVAILABLE QUANTITY',
        'VALID UNTIL',
        'STATUS',
        'ACTIONS',
      ]}
    >
      {offers.map((offer) => {
        const status = offerCurrentDisplayStatus(offer.status, offer.isExpired)
        return (
          <TableRow
            key={offer.id}
            items={[
              <TableCell
                primary={`${offer.sku} · ${offer.productName}`}
                secondary={offer.unitName}
              />,
              `${offer.currencyCode} ${offer.unitPrice.toFixed(2)}`,
              offer.availableQuantity == null
                ? 'Not stated'
                : `${offer.availableQuantity} ${offer.unitCode}`,
              offer.validUntilUtc ? formatLocalDateTime(offer.validUntilUtc) : 'No expiry',
              <Tag tone={statusTone[status]}>{status}</Tag>,
              <div className="srm-offer-actions">
                <RowAction onClick={() => onEdit(offer)}>Edit</RowAction>
                <RowAction onClick={() => onHistory(offer)}>History</RowAction>
                {offer.status === 'Active' && (
                  <RowAction onClick={() => onWithdraw(offer)}>Withdraw</RowAction>
                )}
              </div>,
            ]}
          />
        )
      })}
    </Table>
  )
}

export function OfferPagination({
  pages: { page, totalPages },
  onChange,
}: {
  pages: ReturnType<typeof offerPages>
  onChange: (page: number) => void
}) {
  return (
    <nav className="srm-offer-pagination" aria-label="Product offer pages">
      <button
        type="button"
        className="srm-btn-soft"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Previous
      </button>
      <span>
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        className="srm-btn-soft"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Next
      </button>
    </nav>
  )
}
