import { Panel } from '../components/WorkspaceUI'
import type { PurchasingData, PurchasingRoute } from '../types/domain'
import { supplierName } from '../utils/workspace'

/** The buyer's own saved drafts. The API returns only drafts of the signed-in user. */
export function SavedDrafts({
  data,
  navigate,
  canCreateNew,
}: {
  data: PurchasingData
  navigate: (route: PurchasingRoute) => void
  canCreateNew: boolean
}) {
  return (
    <Panel
      title="Saved draft orders"
      subtitle="Your Drafts are loaded from the Purchasing API and scoped to your account."
    >
      <div className="p-draft-list">
        {data.orders.length === 0 ? (
          <p>No saved Drafts yet.</p>
        ) : (
          data.orders.map((order) => (
            <article key={order.id}>
              <div>
                <strong>{order.reference}</strong>
                <span>
                  {order.supplierId ? supplierName(data, order.supplierId) : 'Supplier unavailable'}{' '}
                  · {order.lines.length} line(s)
                </span>
              </div>
              <button type="button" onClick={() => navigate({ screen: 'P04', orderId: order.id })}>
                Edit draft
              </button>
            </article>
          ))
        )}
        {canCreateNew && (
          <button type="button" onClick={() => navigate({ screen: 'P04' })}>
            Create a new draft
          </button>
        )}
      </div>
    </Panel>
  )
}
