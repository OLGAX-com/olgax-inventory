import { matchesSearch } from '../../../../utils/search.ts'
import type { PickingTask } from '../../types/warehouseTypes'

export type PickingStage = 'picking' | 'dispatch' | 'completed'
export type ScanMessage = { tone: 'green' | 'red'; text: string }

/** Every task that is not ready for dispatch or completed is still being picked or packed. */
export function pickingStage(task: PickingTask): PickingStage {
  if (task.status === 'Ready for Dispatch') return 'dispatch'
  return task.status === 'Completed' ? 'completed' : 'picking'
}

export function filterPickingTasks(
  tasks: PickingTask[],
  filters: { tab: PickingStage; department: string; status: string; search: string },
): PickingTask[] {
  // "Zone C" is enough, because Demo products use shorter zone names than the filter list.
  const zone = filters.department.split('·')[0].trim()
  return tasks.filter(
    (task) =>
      pickingStage(task) === filters.tab &&
      (filters.department === 'All' || task.department.startsWith(zone)) &&
      (filters.status === 'All' || task.status === filters.status) &&
      matchesSearch(filters.search, [
        task.id,
        task.requestId,
        task.branchName,
        task.productName,
        task.sku,
        task.barcode,
        task.batchNumber,
        task.assignedStaff,
      ]),
  )
}

/** Expired stock must never be picked, so the date is checked before the barcode. */
export function checkScannedBarcode(task: PickingTask, code: string, now: Date): ScanMessage {
  const today = now.toISOString().slice(0, 10)
  if (task.expiryDate && task.expiryDate < today) {
    return {
      tone: 'red',
      text: `CRITICAL FEFO VIOLATION: Batch ${task.batchNumber} has expired on ${task.expiryDate}! Do not pick.`,
    }
  }
  return code === task.barcode
    ? {
        tone: 'green',
        text: `Barcode verified: ${code} · Batch ${task.batchNumber || 'not recorded'}.`,
      }
    : { tone: 'red', text: `Barcode mismatch: Expected ${task.barcode}, scanned ${code}.` }
}

export function isValidPickedQuantity(quantity: number, task: PickingTask): boolean {
  return Number.isInteger(quantity) && quantity > 0 && quantity <= task.remainingQty
}

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000

/**
 * Keeps Approved Requests and Completed Requests visible for 2 days (48h) before
 * rolling off the active operational tables while remaining permanently in History.
 */
export function isWithinLastTwoDays(isoTimestamp?: string, nowMs = Date.now()): boolean {
  if (!isoTimestamp || !isoTimestamp.trim()) return true
  const parsed = Date.parse(isoTimestamp)
  if (Number.isNaN(parsed)) return true
  return nowMs - parsed <= TWO_DAYS_MS
}
