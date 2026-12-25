import type { BranchRequest, PickingTask } from '../../types/warehouseTypes'

export type DispatchRow = {
  ref: string
  branch: string
  code: string
  items: string
  qty: string
  date: string
  linked: string
  status: string
}

/** Sample dispatches shown in Demo mode. */
export const demoDispatches: DispatchRow[] = [
  {
    ref: 'DSP-1042',
    branch: 'BR-012 / Negombo',
    code: 'BR-012',
    items: 'Keeri Samba Rice 5kg, Rich Life Milk 1L',
    qty: '100 units, ...',
    date: '20 Oct 2026',
    linked: 'BRQ-1042',
    status: 'Dispatched',
  },
  {
    ref: 'DSP-1041',
    branch: 'BR-010 / Kandy',
    code: 'BR-010',
    items: 'White Sugar 1kg, Zesta Tea 200g',
    qty: '95 units · 60 units',
    date: '20 Oct 2026',
    linked: 'BRQ-1041',
    status: 'In Transit',
  },
  {
    ref: 'DSP-1040',
    branch: 'BR-007 / Galle',
    code: 'BR-007',
    items: 'Wheat Flour 1kg, Eggs 10pk',
    qty: '90 units, ...',
    date: '19 Oct 2026',
    linked: 'BRQ-1040',
    status: 'Delivered',
  },
]

/** A dispatched request uses its packing slip number when the picking list has one. */
export function listDispatches(
  requests: BranchRequest[],
  pickingTasks: PickingTask[],
): DispatchRow[] {
  return requests
    .filter((request) => request.status === 'Dispatched')
    .map((request) => {
      const finishedTask = pickingTasks.find(
        (task) =>
          task.requestId === request.id &&
          (task.status === 'Completed' || task.status === 'Ready for Dispatch'),
      )
      return {
        ref: finishedTask?.packingSlipId || request.id,
        branch: `${request.branchCode} / ${request.branchName}`,
        code: request.branchCode,
        items: request.items.map((item) => item.name).join(', '),
        qty: `${request.totalUnits} units`,
        date: request.requestedDate,
        linked: request.id,
        status: request.status,
      }
    })
}
