import type { InventoryItem } from '../../services/branchViews'

export function InventoryTable({
  label,
  items,
  statusFilter,
  onStatusClick,
  onItemClick,
  onClearFilters,
}: {
  label: string
  items: InventoryItem[]
  statusFilter: string
  onStatusClick: (status: InventoryItem['status']) => void
  /** The product name is a button only when details can be opened. */
  onItemClick?: (sku: string) => void
  onClearFilters: () => void
}) {
  return (
    <div className="bm-inventory-table-scroll">
      <div className="bm-inventory-table" role="table" aria-label={label}>
        <div className="bm-inventory-columns" role="row">
          <span role="columnheader">Item / Category</span>
          <span role="columnheader">SKU</span>
          <span role="columnheader">Stock status</span>
          <span role="columnheader">Branch stock</span>
          <span role="columnheader">Notes</span>
        </div>
        {items.map((item) => (
          <div className="bm-inventory-row" role="row" key={item.sku}>
            <span role="cell" className="bm-inventory-product">
              {onItemClick ? (
                <button className="bm-item-link" onClick={() => onItemClick(item.sku)}>
                  {item.name}
                </button>
              ) : (
                <strong>{item.name}</strong>
              )}
              <small>{item.category}</small>
            </span>
            <span role="cell" className="bm-inventory-sku">
              {item.sku}
            </span>
            <span role="cell">
              <button
                type="button"
                title={`Filter by ${item.status}`}
                onClick={() => onStatusClick(item.status)}
                aria-pressed={statusFilter === item.status}
                className={`bm-inventory-status bm-inventory-status--${item.status.toLowerCase().replaceAll(' ', '-')}`}
              >
                {item.status}
              </button>
            </span>
            <span role="cell" className={item.quantity === 0 ? 'bm-inventory-zero' : ''}>
              {item.quantity} units
            </span>
            <span
              role="cell"
              className={
                item.status === 'Available'
                  ? 'bm-inventory-note-empty'
                  : 'bm-inventory-note-warning'
              }
            >
              {item.notes}
            </span>
          </div>
        ))}
        {!items.length && (
          <div className="bm-inventory-no-results" role="row">
            <span role="cell">
              No matching inventory items.{' '}
              <button type="button" onClick={onClearFilters}>
                Clear filters
              </button>
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
