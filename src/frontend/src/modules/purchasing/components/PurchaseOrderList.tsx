import { useState } from 'react'
import type { DashboardData, PurchaseOrderSummary, Theme } from '../types/types'
import { formatLkr } from '../utils/dashboard'
import { FigmaIcon } from './FigmaIcon'
import { useCompactLayout } from '../hooks/useCompactLayout'

export function PurchaseOrderList({
  orders,
  data,
  theme,
  onOpen,
}: {
  orders: PurchaseOrderSummary[]
  data: DashboardData
  theme: Theme
  onOpen?: (id: string) => void
}) {
  const pageSize = useCompactLayout() ? 2 : 4
  const [page, setPage] = useState(0)
  const lastPage = Math.max(0, Math.ceil(orders.length / pageSize) - 1)
  const current = Math.min(page, lastPage)
  const visible = orders.slice(current * pageSize, current * pageSize + pageSize)
  return (
    <>
      <ul className="p01-order-list">
        {visible.map((order) => (
          <li key={order.id} className="p01-order">
            <span className="p01-file-tile">
              <FigmaIcon name="file" theme={theme} mobile />
            </span>
            <div className="p01-order-copy">
              <h3>
                {onOpen ? (
                  <button className="p-order-link" onClick={() => onOpen(order.id)}>
                    {order.reference}
                  </button>
                ) : (
                  order.reference
                )}{' '}
                - {data.suppliers.find((supplier) => supplier.id === order.supplierId)?.name}
              </h3>
              <p>{order.note}</p>
              <p className="p01-order-amount">
                {order.warehouse} - {formatLkr(order.totalLkr)}
              </p>
            </div>
            <span
              className={`p01-status p01-status-${order.status.toLowerCase().replaceAll(' ', '-')}`}
            >
              {order.status}
            </span>
          </li>
        ))}
      </ul>
      {orders.length === 0 ? (
        <div className="p01-empty" role="status">
          No purchase orders match these filters.
        </div>
      ) : (
        <nav className="p01-pagination" aria-label="Order pagination">
          <span aria-live="polite">
            {current * pageSize + 1}-{Math.min(current * pageSize + pageSize, orders.length)} of{' '}
            {orders.length} orders
          </span>
          <button disabled={current === 0} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <button disabled={current >= lastPage} onClick={() => setPage(current + 1)}>
            Next
          </button>
        </nav>
      )}
    </>
  )
}
