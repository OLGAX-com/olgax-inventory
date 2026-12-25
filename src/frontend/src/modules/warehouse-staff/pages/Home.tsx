import { useState } from 'react'
import { PortalIcon } from '../../shared/navigation/PortalIcon'
import {
  WarehouseStaffTitle,
  WarehouseStaffMetrics,
  WarehouseStaffPanel,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import {
  useWarehouseStaff,
  type WarehouseStaffPage,
  type WarehouseTask,
} from '../data/warehouseStaffStore'
import { PickingPanel } from '../components/StaffOperations'

export function Home({ navigate }: { navigate: (p: WarehouseStaffPage) => void }) {
  const {
    profile,
    username,
    tasks,
    activities,
    toggleTask,
    isRealMode,
    realSummary,
    products,
    exceptions,
  } = useWarehouseStaff()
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
        <WarehouseStaffPanel
          title={isRealMode ? 'Shift tasks' : 'My warehouse tasks'}
          description={
            isRealMode ? 'Shared warehouse duties' : 'Assigned work for your current shift'
          }
          extra={
            <button
              type="button"
              className="ws-pill ws-pill--blue ws-pending-tasks"
              onClick={() => navigate('scan')}
            >
              {tasks.filter((t) => t.status !== 'Completed').length} Pending
            </button>
          }
        >
          <div className="ws-task-list">
            {!tasks.length && <p>No shift tasks to display.</p>}
            {tasks.map((task) => (
              <button
                type="button"
                className="ws-task-item"
                key={task.id}
                onClick={() => setSelectedTask(task)}
                title="Click to view task details or toggle status"
              >
                <div className="ws-task-info">
                  <span
                    className="ws-task-dot"
                    style={{
                      backgroundColor:
                        task.tone === 'blue'
                          ? 'var(--ws-primary)'
                          : task.tone === 'amber'
                            ? 'var(--ws-amber)'
                            : task.tone === 'red'
                              ? 'var(--ws-red)'
                              : 'var(--ws-green)',
                    }}
                  />
                  <div className="ws-task-text">
                    <strong>{task.title}</strong>
                    <small>{task.detail}</small>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    className={`ws-pill ${
                      task.status === 'Completed'
                        ? 'ws-pill--green'
                        : task.status === 'In Progress'
                          ? 'ws-pill--blue'
                          : 'ws-pill--amber'
                    }`}
                  >
                    {task.status}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </WarehouseStaffPanel>

        <WarehouseStaffPanel title="Quick actions" description="Common warehouse operations">
          <div className="ws-action-list">
            <button type="button" className="ws-action-btn" onClick={() => navigate('scan')}>
              <div
                className="ws-action-icon-wrap"
                style={{ background: 'var(--ws-tint)', color: 'var(--ws-primary)' }}
              >
                <PortalIcon name="scan" />
              </div>
              <div className="ws-action-text">
                <strong>Scan Product</strong>
                <small>Scan inbound or stored product</small>
              </div>
              <span className="ws-action-arrow">›</span>
            </button>

            <button type="button" className="ws-action-btn" onClick={() => navigate('exceptions')}>
              <div
                className="ws-action-icon-wrap"
                style={{ background: 'var(--ws-red-light)', color: 'var(--ws-red)' }}
              >
                <PortalIcon name="exceptions" />
              </div>
              <div className="ws-action-text">
                <strong>Report an Exception</strong>
                <small>Flag damage, expiry or missing stock</small>
              </div>
              <span className="ws-action-arrow">›</span>
            </button>

            <button type="button" className="ws-action-btn" onClick={() => navigate('sop')}>
              <div
                className="ws-action-icon-wrap"
                style={{ background: 'var(--ws-tint)', color: 'var(--ws-primary)' }}
              >
                <PortalIcon name="requests" />
              </div>
              <div className="ws-action-text">
                <strong>SOP Audits & Checklists</strong>
                <small>Review scorecards and submit evidence</small>
              </div>
              <span className="ws-action-arrow">›</span>
            </button>

            <button type="button" className="ws-action-btn" onClick={() => navigate('locations')}>
              <div
                className="ws-action-icon-wrap"
                style={{ background: 'var(--ws-tint)', color: 'var(--ws-primary)' }}
              >
                <PortalIcon name="inventory" />
              </div>
              <div className="ws-action-text">
                <strong>View My Tasks</strong>
                <small>Check pending relocation tasks</small>
              </div>
              <span className="ws-action-arrow">›</span>
            </button>
          </div>
        </WarehouseStaffPanel>
      </div>

      <WarehouseStaffPanel
        title="Recent warehouse activity"
        description={
          isRealMode
            ? 'Live scans, movements and exception records'
            : 'Latest sample scans, movements and exception records'
        }
      >
        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>PRODUCT / REFERENCE</th>
                <th>ACTIVITY</th>
                <th>{isRealMode ? 'RECORDED AT' : 'QUANTITY'}</th>
                <th>LOCATION</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {!activities.length && (
                <tr>
                  <td colSpan={5}>No activity recorded.</td>
                </tr>
              )}
              {activities.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>
                      {a.product} · {a.sku}
                    </strong>
                  </td>
                  <td>{a.action}</td>
                  <td>{isRealMode ? a.time : a.qty + ' units'}</td>
                  <td>{a.location}</td>
                  <td>
                    <span
                      className={`ws-pill ${
                        a.status === 'Verified' || a.status === 'Scanned' || a.status === 'Put Away'
                          ? 'ws-pill--green'
                          : a.status === 'Flagged'
                            ? 'ws-pill--red'
                            : 'ws-pill--blue'
                      }`}
                    >
                      {a.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </WarehouseStaffPanel>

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
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Task Reference</span>
                <strong>{selectedTask.reference || selectedTask.id}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Location / Area</span>
                <strong>{selectedTask.detail}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Current Status</span>
                <strong>{selectedTask.status}</strong>
              </div>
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
