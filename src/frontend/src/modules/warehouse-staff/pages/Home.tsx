import { useState } from 'react'
import { PortalIcon } from '../../shared/navigation/PortalIcon'
import { WarehouseStaffTitle, WarehouseStaffMetrics } from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { WarehouseStaffPage, WarehouseTask } from '../types/warehouseStaffTypes'
import { DetailRow } from '../components/DetailRow'
import { QuickActions } from '../components/home/QuickActions'
import { RecentActivity } from '../components/home/RecentActivity'
import { ShiftTasks } from '../components/home/ShiftTasks'
import { PickingPanel } from '../components/operations/PickingPanel'

export function Home({ navigate }: { navigate: (p: WarehouseStaffPage) => void }) {
  const { profile, username, tasks, toggleTask, isRealMode, realSummary, products, exceptions } =
    useWarehouseStaff()
  const [selectedTask, setSelectedTask] = useState<WarehouseTask | null>(null)

  const completedCount = tasks.filter((t) => t.status === 'Completed').length

  const scanAction = (
    <button type="button" className="ws-btn-primary" onClick={() => navigate('scan')}>
      <PortalIcon name="scan" size={18} /> Scan Product
    </button>
  )

  return (
    <>
      <WarehouseStaffTitle
        eyebrow="HOME"
        title={
          isRealMode
            ? 'Welcome, ' + (profile.displayName || username)
            : `Good morning, ${profile.firstName}!`
        }
        description="Your warehouse tasks and stock-handling priorities for today."
      >
        {isRealMode ? scanAction : null}
      </WarehouseStaffTitle>

      {!isRealMode && (
        <div className="ws-priority-banner">
          <div>
            <span className="ws-priority-eyebrow">TODAY’S WAREHOUSE PRIORITY</span>
            <strong>
              Finish inbound scans and put away received stock before the next dispatch.
            </strong>
          </div>
          {scanAction}
        </div>
      )}

      <WarehouseStaffMetrics
        cards={[
          {
            title: isRealMode ? 'TRACKED PRODUCTS' : 'PRODUCTS SCANNED',
            value: isRealMode ? String(realSummary?.totalSkus ?? products.length) : '128',
            caption: isRealMode ? 'Warehouse SKUs' : 'Recorded during this shift',
            accentColor: '#2563eb',
          },
          {
            title: 'PENDING PUTAWAY',
            value: isRealMode
              ? String(products.filter((p) => p.status === 'Awaiting Putaway').length).padStart(
                  2,
                  '0',
                )
              : '12',
            caption: isRealMode ? 'Products awaiting placement' : 'Units awaiting bin placement',
            accentColor: '#a76813',
          },
          {
            title: 'OPEN EXCEPTIONS',
            value: isRealMode
              ? String(exceptions.filter((e) => e.status !== 'Resolved').length).padStart(2, '0')
              : '04',
            caption: 'Damage or expiry checks',
            accentColor: '#bd4850',
          },
          {
            title: 'TASKS COMPLETED',
            value: isRealMode
              ? String(completedCount)
              : String(completedCount + 8).padStart(2, '0'),
            caption: isRealMode ? 'Shared shift tasks completed' : 'Warehouse duties finished',
            accentColor: '#15803d',
          },
        ]}
      />

      {isRealMode && <PickingPanel />}
      <div className="ws-grid-2-1">
        <ShiftTasks onSelect={setSelectedTask} onScan={() => navigate('scan')} />
        <QuickActions navigate={navigate} />
      </div>
      <RecentActivity />

      <div className="ws-info-box">
        <span>◈</span>
        <div>
          <strong style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Warehouse Staff Access
          </strong>
          <p>
            Scan and record stock, put away items, report exceptions and use private chat. Stock
            approvals remain with authorized roles.
          </p>
        </div>
      </div>

      {selectedTask && (
        <WarehouseConfirmModal
          title={selectedTask.title}
          badgeText="TASK DETAILS"
          description={
            isRealMode
              ? 'Shared warehouse duty'
              : 'Assigned warehouse operational task for ' + profile.facility + '.'
          }
          summaryTitle="TASK SPECIFICATION"
          summaryBadge={selectedTask.status}
          details={
            <>
              <DetailRow label="Task Reference">
                {selectedTask.reference || selectedTask.id}
              </DetailRow>
              <DetailRow label="Location / Area">{selectedTask.detail}</DetailRow>
              <DetailRow label="Current Status">{selectedTask.status}</DetailRow>
              <div style={{ marginTop: '10px' }}>
                <button
                  type="button"
                  className="ws-btn-secondary ws-btn-wide"
                  onClick={async () => {
                    if ((await toggleTask(selectedTask.id)) !== false) setSelectedTask(null)
                  }}
                >
                  {selectedTask.status === 'Completed'
                    ? 'Reopen Task (Mark In Progress)'
                    : '✓ Mark as Completed'}
                </button>
              </div>
            </>
          }
          backLabel="Back to Home"
          onClose={() => setSelectedTask(null)}
          tone={selectedTask.status === 'Completed' ? 'green' : 'blue'}
        />
      )}
    </>
  )
}
