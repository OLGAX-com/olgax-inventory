import { matchesSearch } from '../../../utils/search'
import { useMemo, useState } from 'react'
import { useSupplyRequestForm } from '../components/adjustments/useSupplyRequestForm'
import { MetricCard } from '../components/MetricCard'
import { PageBreadcrumb } from '../components/PageBreadcrumb'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { NewAdjustmentModal, WarehouseConfirmModal } from '../components/WarehousePopups'
import { useWarehouse } from '../data/warehouseStore'
import type { PageNotice, StockAdjustment } from '../types/warehouseTypes'
import { datedFileName, downloadWarehouseCsv } from '../utils/warehouseExport'
import { SupplyRequestTable } from '../components/adjustments/SupplyRequestTable'
import { SupplyRequestForm } from '../components/adjustments/SupplyRequestForm'
import { AdjustmentReviewCard } from '../components/adjustments/AdjustmentReviewCard'
import { AdjustmentTable } from '../components/adjustments/AdjustmentTable'

export function AdjustmentsPage() {
  const {
    products,
    adjustments,
    approveStockAdjustment,
    rejectStockAdjustment,
    supplyAdjustments,
    createSupplyAdjustment,
    isRealMode,
  } = useWarehouse()

  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('All')
  const [selectedAdjId, setSelectedAdjId] = useState<string>(adjustments[0]?.id || '')
  const [rejectReason, setRejectReason] = useState('')
  const [newModalOpen, setNewModalOpen] = useState(false)
  const [confirmNotice, setConfirmNotice] = useState<PageNotice | null>(null)

  const filtered = useMemo(() => {
    return adjustments.filter((a) => {
      const matchSearch = matchesSearch(search, [a.id, a.product, a.sku])
      const matchStatus = filterStatus === 'All' || a.status === filterStatus
      return matchSearch && matchStatus
    })
  }, [adjustments, search, filterStatus])

  const selectedAdj: StockAdjustment | undefined =
    filtered.find((a) => a.id === selectedAdjId) || filtered[0]

  const pendingCount = adjustments.filter((a) => a.status === 'Pending Review').length
  const approvedCount = adjustments.filter((a) => a.status === 'Approved').length
  const rejectedCount = adjustments.filter((a) => a.status === 'Rejected').length

  const handleApprove = async (adj: StockAdjustment) => {
    if ((await approveStockAdjustment(adj.id)) === false) return
    setConfirmNotice({
      title: 'Stock Adjustment Approved',
      desc: `Inventory ledger updated for ${adj.product} (${adj.recordedQty} → ${adj.countedQty} units).`,
    })
  }

  const handleReject = async (adj: StockAdjustment) => {
    if ((await rejectStockAdjustment(adj.id)) === false) return
    setRejectReason('')
    setConfirmNotice({
      title: 'Adjustment Rejected',
      desc: `Count adjustment ${adj.id} was rejected without altering live balance.`,
    })
  }

  const supply = useSupplyRequestForm({
    products,
    isRealMode,
    supplyAdjustments,
    createSupplyAdjustment,
    setConfirmNotice,
  })

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <PageBreadcrumb />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Stock Adjustments</h2>
          <p>
            Review physical stock discrepancies, approve corrections to recorded stock, and route
            supply quantity changes to Purchasing Manager.
          </p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => setNewModalOpen(true)}
          >
            <WarehouseIcon name="plus" size={16} />
            <span>Record Adjustment</span>
          </button>
        </div>
      </div>

      <div className="wm-metrics-grid">
        <MetricCard
          tone="blue"
          title="Pending Stock Corrections"
          value={String(isRealMode ? pendingCount : pendingCount + 6).padStart(2, '0')}
          foot="Awaiting manager approval"
          image="/figma-assets/warehouse/kpi-pending-req.svg"
        />

        <MetricCard
          tone="green"
          title="Approved Corrections"
          value={String(isRealMode ? approvedCount : approvedCount + 10).padStart(2, '0')}
          foot="Recorded stock updated"
          icon="box"
        />

        <MetricCard
          tone="amber"
          title="Rejected Corrections"
          value={String(isRealMode ? rejectedCount : rejectedCount + 2).padStart(2, '0')}
          foot="Recorded stock unchanged"
          icon="exceptions"
        />

        <MetricCard
          tone="red"
          title="Supply Adjustment Requests"
          value={
            isRealMode
              ? supplyAdjustments.filter((row) => row.status === 'Pending Review').length
              : '05'
          }
          foot="Pending Purchasing Manager review"
          image="/figma-assets/warehouse/kpi-out-stock.svg"
        />
      </div>

      {/* Card 1: Stock Correction Requests + Inline Review Panel */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stock Correction Requests</h3>
            <p>
              Review physical stock discrepancies and approve changes to recorded warehouse
              quantities.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                datedFileName('warehouse-adjustments'),
                [
                  'ID',
                  'SKU',
                  'Product',
                  'Location',
                  'Recorded Qty',
                  'Counted Qty',
                  'Variance',
                  'Reason',
                  'Reported By',
                  'Date',
                  'Status',
                ],
                filtered.map((a) => [
                  a.id,
                  a.sku,
                  a.product,
                  a.location,
                  a.recordedQty,
                  a.countedQty,
                  a.variance,
                  a.reason,
                  a.reportedBy,
                  a.date,
                  a.status,
                ]),
              )
              setConfirmNotice({
                title: 'Corrections Exported',
                desc: 'Stock correction ledger exported to CSV.',
              })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="wm-filter-grid">
          <div className="wm-filter-field">
            <label>Search requests</label>
            <div className="wm-search-wrap">
              <WarehouseIcon name="search" size={15} className="wm-search-icon" />
              <input
                type="text"
                placeholder="Search request ID, product or SKU…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Request Type</label>
            <select className="wm-select" defaultValue="All">
              <option value="All">All requests</option>
              <option value="Warehouse Stock Adjustment">Warehouse Stock Adjustment</option>
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Status</label>
            <select
              className="wm-select"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
            >
              <option value="All">All statuses</option>
              <option value="Pending Review">Pending Approval</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        <AdjustmentTable
          filtered={filtered}
          selectedAdj={selectedAdj}
          setSelectedAdjId={setSelectedAdjId}
        />

        {selectedAdj && (
          <AdjustmentReviewCard
            selectedAdj={selectedAdj}
            handleApprove={handleApprove}
            handleReject={handleReject}
            rejectReason={rejectReason}
            setRejectReason={setRejectReason}
          />
        )}
      </section>

      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Regular Supply Adjustments</h3>
            <p>
              Request changes to future recurring supply quantities and route them to Purchasing
              Manager.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                datedFileName('warehouse-supply-adjustments'),
                ['ID', 'Product', 'Current Qty', 'Requested Qty', 'Status'],
                supply.requests.map((s) => [s.id, s.product, s.current, s.requested, s.status]),
              )
              setConfirmNotice({
                title: 'Supply Requests Exported',
                desc: 'Recurring supply adjustments exported.',
              })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
        </div>

        <SupplyRequestForm supply={supply} />

        <SupplyRequestTable supply={supply} />
      </section>

      {newModalOpen && <NewAdjustmentModal onClose={() => setNewModalOpen(false)} />}

      {confirmNotice && (
        <WarehouseConfirmModal
          title={confirmNotice.title}
          description={confirmNotice.desc}
          badgeText="Completed"
          backLabel="Done"
          onClose={() => setConfirmNotice(null)}
        />
      )}
    </div>
  )
}
