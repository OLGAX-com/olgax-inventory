import type { InventoryItem } from '../../services/branchViews'
import { stockLabels } from '../../services/inventory'

const tones = { Available: 'green', 'Low stock': 'amber', 'Out of stock': 'red' }

export function InventoryTable({
  label,
  items,
  statusFilter,
  onStatusClick,
  onItemClick,
}: {
  label: string
  items: InventoryItem[]
  statusFilter: string
  onStatusClick: (status: InventoryItem['status']) => void
  onItemClick: (sku: string) => void
}) {
  return (
    <div className="bmi-scroll" role="region" aria-label="Scrollable inventory" tabIndex={0}>
      <table aria-label={label}>
        <thead>
          <tr>
            {[
              'Product / Category',
              'SKU',
              'Available Stock',
              'Reorder Level',
              'Stock Status',
              'Actions',
            ].map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.sku}>
              <td>
                <button type="button" className="bmi-product" onClick={() => onItemClick(item.sku)}>
                  {item.name}
                </button>
                <small>{item.category}</small>
              </td>
              <td>{item.sku}</td>
              <td>
                <strong data-tone={tones[item.status]}>
                  {item.quantity} {item.quantity === 1 ? 'unit' : 'units'}
                </strong>
              </td>
              <td>{item.threshold}</td>
              <td>
                <button
                  type="button"
                  className="bmi-status"
                  aria-pressed={statusFilter === item.status}
                  aria-label={'Filter by ' + stockLabels[item.status]}
                  onClick={() => onStatusClick(item.status)}
                >
                  <span className="bmi-badge" data-tone={tones[item.status]}>
                    {stockLabels[item.status]}
                  </span>
                </button>
              </td>
              <td>
                <button
                  type="button"
                  className="bmi-eye"
                  aria-label={'View details for ' + item.name}
                  title="View details"
                  onClick={() => onItemClick(item.sku)}
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    aria-hidden="true"
                  >
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
