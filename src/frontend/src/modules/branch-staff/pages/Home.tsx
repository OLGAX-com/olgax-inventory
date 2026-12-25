import { useStaff } from '../data/staffStore'
import type { StaffActivity, StaffTask, StaffPage } from '../types/staffTypes'
import { StaffTitle, StaffMetrics, StaffPanel, StaffPill } from '../components/StaffChrome'
export function Home({ navigate }: { navigate: (p: StaffPage) => void }) {
  const { tasks, activities, changeTask } = useStaff()
  return <StaffHomeView {...{ tasks, activities, changeTask, navigate }} />
}
export function StaffHomeView({
  tasks,
  activities,
  changeTask,
  navigate,
  live,
}: {
  tasks: StaffTask[]
  activities: StaffActivity[]
  changeTask: (id: string) => void
  navigate: (p: StaffPage) => void
  live?: { name: string; branch: string; scans: number; updates: number; issues: number }
}) {
  return (
    <>
      <StaffTitle
        eyebrow="home"
        title={live ? 'Welcome, ' + live.name : 'Good morning, Nimal!'}
        description="Here is your branch work overview for today."
      >
        {live && <span className="bs-branch-chip">{live.branch}</span>}
      </StaffTitle>
      <div className="bs-priority">
        <div>
          <small>TODAY'S PRIORITY</small>
          <strong>Complete stock scans and review items that need attention.</strong>
        </div>
        <button className="bs-primary" onClick={() => navigate('scan')}>
          Start Scanning →
        </button>
      </div>
      <StaffMetrics
        cards={[
          {
            title: 'ITEMS SCANNED',
            value: String(live?.scans ?? 48),
            detail: "Today's processed items",
          },
          {
            title: 'STOCK UPDATES',
            value: String(live?.updates ?? 16),
            detail: 'Inventory adjustments',
          },
          {
            title: 'TASKS PENDING',
            value: String(
              tasks.filter((t) => t.status !== 'Completed').length + (live ? 0 : 2),
            ).padStart(2, '0'),
            detail: 'Assigned branch tasks',
          },
          {
            title: 'ISSUES REPORTED',
            value: live ? String(live.issues) : '03',
            detail: 'Damage / expiry reports',
          },
        ]}
      />
      <div className="bs-grid bs-home-cols">
        <StaffPanel title="My assigned tasks" description="Your priority actions for today">
          <div className="bs-list">
            {live && !tasks.length && <p>No assigned tasks.</p>}
            {tasks.map((t) => (
              <button
                type="button"
                className="bs-task"
                key={t.id}
                disabled={!!live && t.status === 'Completed'}
                onClick={() =>
                  live
                    ? changeTask(t.id)
                    : t.status !== 'Completed'
                      ? navigate(t.id === 't1' ? 'scan' : 'exceptions')
                      : changeTask(t.id)
                }
              >
                <span className={`bs-task-dot bs-${t.tone}`} />
                <span>
                  <strong>{t.title}</strong>
                  {live && t.status === 'Pending' && <small>Mark completed</small>}
                  <small>{t.detail}</small>
                </span>
                <StaffPill status={t.status} />
              </button>
            ))}
          </div>
        </StaffPanel>
        <StaffPanel title="Quick actions" description="Common staff operations">
          <div className="bs-action-list">
            {[
              ['Scan Product', 'Scan barcode or QR code', 'scan', '▣'],
              ['Update Stock', 'Record quantity changes', 'scan', '◇'],
              ['Report Damage', 'Log damaged products', 'exceptions', '!'],
              ['Report Expiry', 'Flag expired products', 'exceptions', '⌛'],
            ].map(([name, desc, page, icon]) => (
              <button type="button" key={name} onClick={() => navigate(page as StaffPage)}>
                <i>{icon}</i>
                <span>
                  <strong>{name}</strong>
                  <small>{desc}</small>
                </span>
                <b>›</b>
              </button>
            ))}
          </div>
        </StaffPanel>
      </div>
      <StaffPanel
        title="Recent stock activity"
        description="Latest operations recorded in your branch"
      >
        <div className="bs-table-scroll">
          <table className="bs-table">
            <thead>
              <tr>
                <th>PRODUCT / SKU</th>
                <th>ACTIVITY</th>
                <th>QUANTITY</th>
                <th>TIME</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {live && !activities.length && (
                <tr>
                  <td colSpan={5}>No stock activity yet.</td>
                </tr>
              )}
              {activities.slice(0, 6).map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>
                      {a.product} · {a.sku}
                    </strong>
                  </td>
                  <td>{a.action}</td>
                  <td>{a.qty} units</td>
                  <td>{a.time}</td>
                  <td>
                    <StaffPill status={a.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </StaffPanel>
      <div className="bs-info">
        BRANCH STAFF ACCESS{' '}
        <p>
          Scan products, update stock, view requests and report damaged or expired items. Manager
          approvals are restricted.
        </p>
      </div>
    </>
  )
}
