import { useState } from 'react'
import { DetailRow } from '../components/DetailRow'
import { MovementTable } from '../components/locations/MovementTable'
import { ProductLocator } from '../components/locations/ProductLocator'
import { RelocationTasks } from '../components/locations/RelocationTasks'
import { ZoneOverview } from '../components/locations/ZoneOverview'
import { WarehouseStaffTitle, WarehouseStaffMetrics } from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { RelocationTask } from '../types/warehouseStaffTypes'

export function Locations() {
  const {
    products,
    relocationTasks,
    confirmRelocation,
    isRealMode,
    realSummary,
    zones,
    refreshStaffWarehouse,
  } = useWarehouseStaff()
  // The task as it was before the move, because confirming changes its status to Completed.
  const [confirmedMove, setConfirmedMove] = useState<RelocationTask | null>(null)

  const openMoves = relocationTasks.filter((task) => task.status !== 'Completed')
  const occupied = realSummary?.occupiedShelves ?? 0
  const total = realSummary?.totalShelves ?? 0
  const capacity = total > 0 ? Math.round((occupied / total) * 100) : 0
  const capacityText = !isRealMode
    ? '75% warehouse capacity'
    : total > 0
      ? `${capacity}% warehouse capacity`
      : 'No shelves recorded'

  async function confirmMove(task: RelocationTask) {
    if ((await confirmRelocation(task.id)) !== false) setConfirmedMove(task)
  }

  return (
    <>
      <WarehouseStaffTitle
        eyebrow="LOCATIONS"
        title="Warehouse Storage Locations"
        description="Search products to locate their assigned zone, aisle and bin, and complete manager relocation tasks."
      />

      {isRealMode && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
          <button
            type="button"
            className="ws-btn-secondary"
            style={{ fontSize: '12px', padding: '6px 12px' }}
            onClick={() => void refreshStaffWarehouse()}
          >
            ↻ Sync Live Locations
          </button>
        </div>
      )}

      <WarehouseStaffMetrics
        cards={[
          {
            title: 'PRODUCTS TRACKED',
            value: isRealMode
              ? String(realSummary?.totalUnits ?? products.reduce((s, p) => s + p.stock, 0))
              : '248',
            caption: 'Units currently in warehouse',
            accentColor: '#2563eb',
          },
          {
            title: 'STORAGE ZONES',
            value: isRealMode
              ? String(realSummary?.activeZones ?? zones.length).padStart(2, '0')
              : '04',
            caption: isRealMode ? 'Active warehouse zones' : 'A, B, C, Q Active',
            accentColor: '#15803d',
          },
          {
            title: 'PENDING MOVES',
            value: String(openMoves.length).padStart(2, '0'),
            caption: 'Relocation instructions',
            accentColor: '#a76813',
          },
          {
            title: 'OCCUPIED BINS',
            value: isRealMode ? `${occupied} / ${total}` : '18 / 24',
            caption: capacityText,
            accentColor: '#2563eb',
          },
        ]}
      />

      <ProductLocator />
      <RelocationTasks onConfirm={confirmMove} />
      <ZoneOverview />
      <MovementTable />

      <div className="ws-info-box">
        <span>◈</span>
        <p>
          MANAGER NOTIFICATION: Completed moves update the bin record and notify the Warehouse
          Manager automatically.
        </p>
      </div>

      {confirmedMove && (
        <MoveConfirmation task={confirmedMove} onClose={() => setConfirmedMove(null)} />
      )}
    </>
  )
}

function MoveConfirmation({ task, onClose }: { task: RelocationTask; onClose: () => void }) {
  const isPutaway = task.status === 'Putaway assigned'
  return (
    <WarehouseConfirmModal
      title={isPutaway ? 'Putaway confirmed!' : 'Location move confirmed!'}
      badgeText={isPutaway ? 'PUTAWAY CONFIRMED' : 'MOVE CONFIRMED'}
      description="The physical stock move has been confirmed. The Warehouse Manager can review the movement record."
      summaryTitle={isPutaway ? 'PUTAWAY SUMMARY' : 'LOCATION MOVE SUMMARY'}
      summaryBadge="Confirmed"
      details={
        <>
          <DetailRow label="Product">
            {task.product} · {task.sku}
          </DetailRow>
          <DetailRow label="Moved Quantity">{task.qty} units</DetailRow>
          <DetailRow label="Movement Reference">{task.id}</DetailRow>
          <DetailRow label="Destination Verified">{task.destLocation}</DetailRow>
        </>
      }
      backLabel="Back to Locations"
      onClose={onClose}
    />
  )
}
