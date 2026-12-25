import { RecordList } from '../components/WorkspaceUI'
import type { PurchasingRoute } from '../types/domain'
import type { OrderFilters } from '../types/types'
import { emptyFilters } from '../utils/dashboard'
import type { DashboardRow } from '../utils/realDashboard'

export function DashboardOrders({
  rows,
  hasOrders,
  supplierNames,
  filters,
  onFiltersChange,
  navigate,
}: {
  rows: DashboardRow[]
  hasOrders: boolean
  supplierNames: Map<string, string>
  filters: OrderFilters
  onFiltersChange: (filters: OrderFilters) => void
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <section className="p01-panel p01-orders" aria-label="Purchase orders">
      <h2>Purchase orders</h2>
      <p className="p01-muted">Recent order activity and current statuses.</p>
      <RecordList
        key={JSON.stringify(filters)}
        records={rows}
        empty={
          hasOrders
            ? 'No purchase orders match these filters.'
            : 'No purchase orders available yet.'
        }
        render={(row) => (
          <button
            className="p01-order"
            onClick={() =>
              navigate(
                row.issued
                  ? { screen: 'P11', deliveryId: row.id }
                  : { screen: 'P05', orderId: row.id },
              )
            }
          >
            <strong>
              {row.reference} · {supplierNames.get(row.supplierId)}
            </strong>
            <small>{row.note}</small>
            <span
              className={'p01-status p01-status-' + row.status.toLowerCase().replaceAll(' ', '-')}
            >
              {row.status}
            </span>
          </button>
        )}
      />
      {Object.values(filters).some(Boolean) && (
        <button className="p01-clear" onClick={() => onFiltersChange(emptyFilters)}>
          Clear filters
        </button>
      )}
      <aside className="p01-responsibility">
        <h3>Purchasing responsibility</h3>
        <p>
          Purchasing issues approved orders and reviews supplier responses. Warehouse staff record
          received stock. Approval and closure actions depend on assigned permissions.
        </p>
      </aside>
    </section>
  )
}
