import { useState } from 'react'
import { useWarehouse } from '../data/warehouseStore'
import type { PickingTask } from '../types/warehouseTypes'
import type { PickingStage } from './fulfillment/pickingRules'
import { filterPickingTasks, pickingStage } from './fulfillment/pickingRules'
import { useAssignStaffForm } from './fulfillment/useAssignStaffForm'
import { useBarcodeScan } from './fulfillment/useBarcodeScan'
import { useDiscrepancyForm } from './fulfillment/useDiscrepancyForm'
import { WarehouseIcon } from './WarehouseIcons'
import { PackingSlipModal } from './fulfillment/PackingSlipModal'
import { AssignStaffModal } from './fulfillment/AssignStaffModal'
import { DiscrepancyModal } from './fulfillment/DiscrepancyModal'
import { BarcodeScanModal } from './fulfillment/BarcodeScanModal'
import { CompletedTab } from './fulfillment/CompletedTab'
import { DispatchTab } from './fulfillment/DispatchTab'
import { PickingTab } from './fulfillment/PickingTab'
import { ApprovedRequestsTab } from './fulfillment/ApprovedRequestsTab'
import { IncomingRequestsTab } from './fulfillment/IncomingRequestsTab'
import { FulfillmentTabs } from './fulfillment/FulfillmentTabs'

export function RequestFulfillmentManagement() {
  const {
    requests,
    isRealMode,
    assignableStaff = [],
    pickingTasks,
    assignPickingStaff,
    confirmPickedQty,
    reportPickingDiscrepancy,
  } = useWarehouse()

  const [activeTab, setActiveTab] = useState<
    'incoming' | 'approved' | 'picking' | 'dispatch' | 'completed'
  >('picking')

  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')

  const [packingSlipTask, setPackingSlipTask] = useState<PickingTask | null>(null)
  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null)

  const incomingRequests = requests.filter((request) => request.status === 'Pending')
  const approvedRequests = requests.filter((request) => request.status === 'Approved')
  const incomingCount = incomingRequests.length
  const approvedCount = approvedRequests.length
  const countStage = (stage: PickingStage) =>
    pickingTasks.filter((task) => pickingStage(task) === stage).length
  const activePickingCount = countStage('picking')
  const readyDispatchCount = countStage('dispatch')
  const completedCount = countStage('completed')

  const departments = isRealMode
    ? ['All', ...new Set(pickingTasks.map((t) => t.department).filter(Boolean))]
    : [
        'All',
        'Zone A · Fruits & Vegetables',
        'Zone B · Meat & Seafood',
        'Zone C · Grocery & Dry Products',
        'Zone D · Dairy & Chilled Products',
        'Zone E · Frozen Products',
        'Zone F · Bakery & Prepared Food',
        'Zone G · Beverages',
        'Zone H · Personal Care & Health',
        'Zone I · Household Products',
        'Zone J · Other Products',
      ]

  const filteredTasks =
    activeTab === 'incoming' || activeTab === 'approved'
      ? []
      : filterPickingTasks(pickingTasks, {
          tab: activeTab,
          department: departmentFilter,
          status: statusFilter,
          search: searchQuery,
        })

  const scan = useBarcodeScan({ isRealMode, confirmPickedQty, setActionSuccessNotice })

  const discrepancy = useDiscrepancyForm({ reportPickingDiscrepancy, setActionSuccessNotice })

  const assign = useAssignStaffForm({ assignPickingStaff, setActionSuccessNotice })

  return (
    <section className="wm-card wm-fulfillment-section">
      {/* Section Head */}
      <div className="wm-card-head">
        <div>
          <div className="wm-fulfillment-badge-title">
            <WarehouseIcon name="truck" size={18} />
            <h3 style={{ fontSize: '17px', fontWeight: 700, margin: 0 }}>
              Request Fulfillment Management
            </h3>
            <span className="wm-badge-pill">Picking & Packing</span>
          </div>
          <p style={{ marginTop: '4px' }}>
            Non-destructive extension for end-to-end stock reservation, staff assignment, FIFO/FEFO
            barcode scanning, verification, packing slips, and dispatch staging.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <FulfillmentTabs
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        incomingCount={incomingCount}
        approvedCount={approvedCount}
        activePickingCount={activePickingCount}
        readyDispatchCount={readyDispatchCount}
        completedCount={completedCount}
      />

      {/* Action Notification Toast */}
      {actionSuccessNotice && (
        <div className="wm-fulfillment-notice wm-fade-in">
          <span>✓ {actionSuccessNotice}</span>
          <button
            type="button"
            className="wm-notice-close"
            onClick={() => setActionSuccessNotice(null)}
          >
            ×
          </button>
        </div>
      )}

      {/* TAB 1: Incoming Requests */}
      {activeTab === 'incoming' && (
        <IncomingRequestsTab
          incomingRequests={incomingRequests}
          setActionSuccessNotice={setActionSuccessNotice}
        />
      )}

      {/* TAB 2: Approved Requests */}
      {activeTab === 'approved' && (
        <ApprovedRequestsTab
          approvedRequests={approvedRequests}
          setSearchQuery={setSearchQuery}
          setActiveTab={setActiveTab}
          setActionSuccessNotice={setActionSuccessNotice}
        />
      )}

      {/* TAB 3: Picking & Packing (Core Interactive Workspace) */}
      {activeTab === 'picking' && (
        <PickingTab
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          departmentFilter={departmentFilter}
          setDepartmentFilter={setDepartmentFilter}
          departments={departments}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          filteredTasks={filteredTasks}
          assign={assign}
          scan={scan}
          discrepancy={discrepancy}
          setActionSuccessNotice={setActionSuccessNotice}
          setPackingSlipTask={setPackingSlipTask}
        />
      )}

      {/* TAB 4: Ready for Dispatch */}
      {activeTab === 'dispatch' && (
        <DispatchTab
          filteredTasks={filteredTasks}
          setPackingSlipTask={setPackingSlipTask}
          setActionSuccessNotice={setActionSuccessNotice}
        />
      )}

      {/* TAB 5: Completed Requests */}
      {activeTab === 'completed' && (
        <CompletedTab filteredTasks={filteredTasks} setPackingSlipTask={setPackingSlipTask} />
      )}

      {/* MODAL 1: Barcode Scanner Modal with FIFO/FEFO Rules */}
      {scan.task && <BarcodeScanModal scan={scan} />}

      {/* MODAL 2: Report Discrepancy Modal */}
      {discrepancy.task && <DiscrepancyModal discrepancy={discrepancy} />}

      {/* MODAL 3: Assign Staff Modal */}
      {assign.task && <AssignStaffModal assign={assign} assignableStaff={assignableStaff} />}

      {/* MODAL 4: Packing Slip Modal */}
      {packingSlipTask && (
        <PackingSlipModal
          setPackingSlipTask={setPackingSlipTask}
          packingSlipTask={packingSlipTask}
        />
      )}
    </section>
  )
}
