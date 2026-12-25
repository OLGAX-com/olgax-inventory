import { GoodsReceiptModal } from '../components/requests/GoodsReceiptModal'
import { RejectRequestModal } from '../components/requests/RejectRequestModal'
import { ReplenishmentModal } from '../components/requests/ReplenishmentModal'
import { RequestDetailsModal } from '../components/requests/RequestDetailsModal'
import { useMemo, useState } from 'react'
import { PageBreadcrumb } from '../components/PageBreadcrumb'
import { RequestFulfillmentManagement } from '../components/RequestFulfillmentManagement'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { BranchRequestsTable } from '../components/requests/BranchRequestsTable'
import { DispatchesTable } from '../components/requests/DispatchesTable'
import { GoodsReceiptsSection } from '../components/requests/GoodsReceiptsSection'
import { ReplenishmentTable } from '../components/requests/ReplenishmentTable'
import { RequestMetrics } from '../components/requests/RequestMetrics'
import { demoDispatches, listDispatches } from '../components/requests/dispatches'
import { useGoodsReceiptForm } from '../components/requests/useGoodsReceiptForm'
import { useReplenishmentForm } from '../components/requests/useReplenishmentForm'
import { useWarehouse } from '../data/warehouseStore'
import type { BranchRequest, PageNotice } from '../types/warehouseTypes'

export function RequestsPage() {
  const { requests, pickingTasks, approveBranchRequest, rejectBranchRequest, isRealMode } =
    useWarehouse()

  const [selectedRequest, setSelectedRequest] = useState<BranchRequest | null>(null)
  const [rejectingRequest, setRejectingRequest] = useState<BranchRequest | null>(null)
  const [confirmationNotice, setConfirmationNotice] = useState<PageNotice | null>(null)
  const replenishment = useReplenishmentForm(setConfirmationNotice)
  const receipt = useGoodsReceiptForm(setConfirmationNotice)

  const dispatches = useMemo(
    () => (isRealMode ? listDispatches(requests, pickingTasks) : demoDispatches),
    [isRealMode, requests, pickingTasks],
  )

  const handleApprove = async (request: BranchRequest) => {
    if ((await approveBranchRequest(request.id)) === false) return
    setSelectedRequest(null)
    setConfirmationNotice({
      title: 'Branch Replenishment Approved',
      desc: `Approved ${request.totalUnits} units for ${request.branchName} (${request.id}). Review the picking list.`,
    })
  }

  const handleReject = async (request: BranchRequest, reason: string) => {
    if ((await rejectBranchRequest(request.id, reason)) === false) return
    setRejectingRequest(null)
    setConfirmationNotice({
      title: 'Requisition Rejected',
      desc: `Marked ${request.id} as rejected: ${reason}`,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <PageBreadcrumb />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Requests</h2>
          <p>
            Review branch requests, manage replenishment with Purchasing Manager, and track stock
            received and dispatched across branches.
          </p>
        </div>
      </div>

      <RequestMetrics dispatchCount={dispatches.length} />

      <BranchRequestsTable onReview={setSelectedRequest} notify={setConfirmationNotice} />

      <ReplenishmentTable onCreate={replenishment.open} notify={setConfirmationNotice} />

      <GoodsReceiptsSection onRecord={receipt.openEmpty} onReceiveOrder={receipt.openForOrder} />

      <DispatchesTable dispatches={dispatches} />

      <RequestFulfillmentManagement />

      {selectedRequest && (
        <RequestDetailsModal
          request={selectedRequest}
          onClose={() => setSelectedRequest(null)}
          onApprove={() => void handleApprove(selectedRequest)}
          onReject={() => {
            setSelectedRequest(null)
            setRejectingRequest(selectedRequest)
          }}
        />
      )}
      {rejectingRequest && (
        <RejectRequestModal
          request={rejectingRequest}
          onClose={() => setRejectingRequest(null)}
          onConfirm={(reason) => void handleReject(rejectingRequest, reason)}
        />
      )}
      {replenishment.isOpen && <ReplenishmentModal form={replenishment} />}
      {receipt.isOpen && <GoodsReceiptModal form={receipt} />}

      {confirmationNotice && (
        <WarehouseConfirmModal
          title={confirmationNotice.title}
          description={confirmationNotice.desc}
          badgeText="Updated"
          backLabel="Done"
          onClose={() => setConfirmationNotice(null)}
        />
      )}
    </div>
  )
}
