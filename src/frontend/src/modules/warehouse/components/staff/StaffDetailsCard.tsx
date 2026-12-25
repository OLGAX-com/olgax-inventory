import type { WarehouseStaffMember } from '../../types/warehouseTypes'

export function StaffDetailsCard({
  activeMember,
  handleMessage,
}: {
  activeMember: WarehouseStaffMember
  handleMessage: (member: WarehouseStaffMember) => void
}) {
  return (
    <section className="wm-card">
      <div className="wm-card-head" style={{ alignItems: 'center' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Employee Profile</h3>
        <span className="wm-td-muted">Read-only details</span>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            className="wm-avatar-circle"
            style={{ width: '48px', height: '48px', fontSize: '15px' }}
          >
            {activeMember.name
              .split(' ')
              .map((w) => w[0])
              .slice(0, 2)
              .join('')}
          </div>
          <div>
            <strong style={{ fontSize: '16px' }}>{activeMember.name}</strong>
            <small className="wm-d-block wm-td-muted">
              {activeMember.id} · {activeMember.role}
            </small>
          </div>
        </div>
        <span className="wm-status-pill wm-status-pill--approved">
          <span className="wm-status-dot" />
          {activeMember.status}
        </span>
      </div>

      <div style={{ borderTop: '1px solid var(--wm-border)', paddingTop: '12px' }}>
        <strong className="wm-d-block" style={{ fontSize: '12.5px', marginBottom: '10px' }}>
          Personal Information
        </strong>
        <div className="wm-form-grid-2">
          <div>
            <small className="wm-td-muted">Full Name</small>
            <strong className="wm-d-block">{activeMember.name}</strong>
          </div>
          <div>
            <small className="wm-td-muted">Staff ID</small>
            <strong className="wm-d-block">{activeMember.id}</strong>
          </div>
          <div>
            <small className="wm-td-muted">Email</small>
            <strong className="wm-d-block">{activeMember.email}</strong>
          </div>
          <div>
            <small className="wm-td-muted">Phone</small>
            <strong className="wm-d-block">{activeMember.phone}</strong>
          </div>
        </div>
      </div>

      <div style={{ borderTop: '1px solid var(--wm-border)', paddingTop: '12px' }}>
        <strong className="wm-d-block" style={{ fontSize: '12.5px', marginBottom: '10px' }}>
          Employment Details
        </strong>
        <div className="wm-form-grid-2">
          <div>
            <small className="wm-td-muted">Operational Role</small>
            <strong className="wm-d-block">{activeMember.role}</strong>
          </div>
          <div>
            <small className="wm-td-muted">Shift Schedule</small>
            <strong className="wm-d-block">{activeMember.shift}</strong>
          </div>
          <div>
            <small className="wm-td-muted">Assigned Zone</small>
            <strong className="wm-d-block">{activeMember.zone}</strong>
          </div>
          <div>
            <small className="wm-td-muted">Tasks Completed</small>
            <strong className="wm-d-block">{activeMember.completedTasks} today</strong>
          </div>
        </div>
      </div>

      <div
        className="wm-notice-strip wm-notice-strip--blue"
        style={{ flexDirection: 'column', alignItems: 'flex-start' }}
      >
        <strong>📍 Storage Assignment</strong>
        <span>{activeMember.zone} · Central Warehouse WH_001</span>
      </div>

      <button
        type="button"
        className="wm-btn wm-btn--primary"
        onClick={() => handleMessage(activeMember)}
      >
        Send Private Message →
      </button>
    </section>
  )
}
