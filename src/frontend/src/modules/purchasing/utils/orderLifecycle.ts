import { orderStatuses, type OrderStatus } from '../types/types.ts'

export type LifecycleStage = 'Completed' | 'Current' | 'Upcoming' | 'Not recorded'

/** An earlier stage is completed only when the order history recorded it. */
export function lifecycleStage(
  order: { status: OrderStatus; history: { title: string }[] },
  status: OrderStatus,
): LifecycleStage {
  if (order.status === status) return 'Current'
  if (orderStatuses.indexOf(status) > orderStatuses.indexOf(order.status)) return 'Upcoming'
  return order.history.some((event) => event.title === status) ? 'Completed' : 'Not recorded'
}
