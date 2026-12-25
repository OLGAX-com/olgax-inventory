import type { PurchasingRoute, QueueFilter } from '../types/domain'
import { useState } from 'react'
import { useCompactLayout } from '../hooks/useCompactLayout'
import type { DashboardData } from '../types/types'
import { getDashboardCounts } from '../utils/dashboard'

export function PurchasingWorkQueue({
  data,
  navigate,
}: {
  data: DashboardData
  navigate?: (route: PurchasingRoute) => void
}) {
  const compact = useCompactLayout()
  const [expanded, setExpanded] = useState(false)
  const counts = getDashboardCounts(data)
  return (
    <aside className="p01-panel p01-queue" aria-label="Purchasing work queue">
      <h2>Purchasing work queue</h2>
      <p className="p01-muted">Review items requiring action.</p>
      <details
        open={!compact || expanded}
        onToggle={(event) => {
          if (compact) setExpanded(event.currentTarget.open)
        }}
      >
        <summary>View read-only queue</summary>
        <ul>
          {(
            [
              [
                'Awaiting PO approval',
                counts.awaitingReview,
                'Review roles and permissions',
                'review',
              ],
              ['Supplier replies', counts.supplierReplies, 'Check response and changes', 'replies'],
              [
                'Low-stock candidates',
                counts.lowStock,
                'Compare warehouse availability',
                undefined,
              ],
              ['Receipts to review', counts.receipts, 'Warehouse confirmation needed', 'receipts'],
            ] satisfies [string, number, string, QueueFilter | undefined][]
          ).map(([label, count, note, queue]) => (
            <li key={label}>
              <h3>{label}</h3>
              <p>
                <strong>{String(count).padStart(2, '0')}</strong> · {note}
              </p>
              {navigate && (
                <button
                  onClick={() => navigate(queue ? { screen: 'P08', queue } : { screen: 'P02' })}
                >
                  Review {label}
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>
      <button
        className="p01-primary"
        disabled={!navigate}
        onClick={() => navigate?.({ screen: 'P04' })}
      >
        Create purchase order
      </button>
    </aside>
  )
}
