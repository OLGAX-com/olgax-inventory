import type { Dispatch, SetStateAction } from 'react'
import type { PickingTask } from '../../types/warehouseTypes'
import { PickingFilters } from './PickingFilters'
import { PickingTaskRow } from './PickingTaskRow'
import { useAssignStaffForm } from './useAssignStaffForm'
import { useBarcodeScan } from './useBarcodeScan'
import { useDiscrepancyForm } from './useDiscrepancyForm'

export function PickingTab({
  searchQuery,
  setSearchQuery,
  departmentFilter,
  setDepartmentFilter,
  departments,
  statusFilter,
  setStatusFilter,
  filteredTasks,
  assign,
  scan,
  discrepancy,
  setActionSuccessNotice,
  setPackingSlipTask,
}: {
  searchQuery: string
  setSearchQuery: Dispatch<SetStateAction<string>>
  departmentFilter: string
  setDepartmentFilter: Dispatch<SetStateAction<string>>
  departments: string[]
  statusFilter: string
  setStatusFilter: Dispatch<SetStateAction<string>>
  filteredTasks: PickingTask[]
  assign: ReturnType<typeof useAssignStaffForm>
  scan: ReturnType<typeof useBarcodeScan>
  discrepancy: ReturnType<typeof useDiscrepancyForm>
  setActionSuccessNotice: Dispatch<SetStateAction<string | null>>
  setPackingSlipTask: Dispatch<SetStateAction<PickingTask | null>>
}) {
  return (
    <div className="wm-fulfillment-content wm-fade-in">
      {/* Filters Bar */}
      <PickingFilters
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        departmentFilter={departmentFilter}
        setDepartmentFilter={setDepartmentFilter}
        departments={departments}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
      />

      {/* Table */}
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Picking List ID / Req</th>
              <th>Destination Branch</th>
              <th>Product, SKU & Barcode</th>
              <th>Batch / Expiry / FEFO</th>
              <th>Storage Location</th>
              <th>Assigned Staff</th>
              <th>Qty (Apprv / Picked / Rem)</th>
              <th>Progress</th>
              <th>Status</th>
              <th>Fulfillment Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={10} className="wm-empty-cell">
                  No picking tasks match the selected criteria.
                </td>
              </tr>
            ) : (
              filteredTasks.map((task) => (
                <PickingTaskRow
                  key={task.id}
                  task={task}
                  assign={assign}
                  scan={scan}
                  discrepancy={discrepancy}
                  setActionSuccessNotice={setActionSuccessNotice}
                  setPackingSlipTask={setPackingSlipTask}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
