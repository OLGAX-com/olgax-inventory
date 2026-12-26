import type { PurchasingRoute } from '../types/domain'
import { countLabel, type getWorkspaceCounts } from '../utils/realDashboard'

export function WorkQueue({
  counts,
  lowStock,
  pendingReplenishments,
  regularSchedulesCount,
  navigate,
}: {
  counts: ReturnType<typeof getWorkspaceCounts>
  lowStock?: number
  pendingReplenishments?: number
  regularSchedulesCount?: number
  navigate: (route: PurchasingRoute) => void
}) {
  const queue = [
    {
      label: 'Supplier proposals',
      value: counts.pendingProposals,
      note: 'Awaiting purchasing review',
      screen: 'P07',
    },
    {
      label: 'Supplier replies',
      value: counts.supplierReplies,
      note: 'Check responses and changes',
      screen: 'P11',
    },
    {
      label: 'Low-stock candidates',
      value: lowStock,
      note: 'Compare warehouse availability',
      screen: 'P02',
    },
    ...(pendingReplenishments !== undefined
      ? [
          {
            label: 'Warehouse replenishments',
            value: pendingReplenishments,
            note: 'Requests submitted by warehouse',
            screen: 'P02',
          } as const,
        ]
      : []),
    ...(regularSchedulesCount !== undefined
      ? [
          {
            label: 'Regular purchasing schedules',
            value: regularSchedulesCount,
            note: 'Recurring warehouse deliveries',
            screen: 'P02',
          } as const,
        ]
      : []),
    {
      label: 'Pending receipts',
      value: counts.pendingReceipts,
      note: 'Warehouse confirmation needed',
      screen: 'P11',
    },
  ] as const
  return (
    <aside className="p01-panel p01-queue" aria-label="Purchasing work queue">
      <h2>Purchasing work queue</h2>
      <p className="p01-muted">Review items requiring action.</p>
      <ul>
        {queue.map((item) => (
          <li key={item.label}>
            <button onClick={() => navigate({ screen: item.screen })}>{item.label}</button>
            <p>
              {countLabel(item.value)} · {item.note}
            </p>
          </li>
        ))}
      </ul>
      <button className="p01-primary" onClick={() => navigate({ screen: 'P04' })}>
        Create purchase order
      </button>
    </aside>
  )
}
