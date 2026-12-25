import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehousePage, type WarehouseStaffMember } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

export function StaffPage({
  onNavigateToChat,
  onNavigate,
}: {
  onNavigateToChat?: (chatId: string) => void
  onNavigate?: (p: WarehousePage) => void
}) {
  const {
    staff,
    startNewChat,
    createStaffTask,
    isRealMode,
    zones: warehouseZones,
    profile,
  } = useWarehouse()

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('All')
  const [zoneFilter, setZoneFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedStaff, setSelectedStaff] = useState<WarehouseStaffMember>(staff[0])
  const [hierarchyModalOpen, setHierarchyModalOpen] = useState(false)
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDetail, setTaskDetail] = useState('')
  const [taskTone, setTaskTone] = useState<'blue' | 'amber' | 'green' | 'red'>('blue')
  const [savingTask, setSavingTask] = useState(false)
  const [taskError, setTaskError] = useState('')
  const [taskNotice, setTaskNotice] = useState<string | null>(null)

  const roles = useMemo(() => ['All', ...Array.from(new Set(staff.map((s) => s.role)))], [staff])
  const zones = useMemo(() => ['All', ...Array.from(new Set(staff.map((s) => s.zone)))], [staff])

  const filtered = useMemo(() => {
    return staff.filter((s) => {
      const matchSearch =
        search === '' ||
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.id.toLowerCase().includes(search.toLowerCase()) ||
        s.role.toLowerCase().includes(search.toLowerCase())
      const matchRole = roleFilter === 'All' || s.role === roleFilter
      const matchZone = zoneFilter === 'All' || s.zone === zoneFilter
      const matchStatus = statusFilter === 'All' || s.status === statusFilter
      return matchSearch && matchRole && matchZone && matchStatus
    })
  }, [staff, search, roleFilter, zoneFilter, statusFilter])

  const activeMember = filtered.find((m) => m.id === selectedStaff?.id) || filtered[0]

  const handleMessage = (member: WarehouseStaffMember) => {
    if (isRealMode) {
      onNavigateToChat?.(member.username || member.name)
      return
    }
    const id = startNewChat(
      member.name,
      `@${member.name.toLowerCase().replace(/\s+/g, '.')}`,
      member.role,
    )
    if (onNavigateToChat) onNavigateToChat(id)
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-breadcrumb-bar">
        <span className="wm-breadcrumb-left">
          <WarehouseIcon name="inventory" size={14} />
          AUREVIX Central Warehouse
        </span>
        <span className="wm-breadcrumb-right">
          {isRealMode ? 'Warehouse operations' : 'Colombo, Sri Lanka'}
        </span>
      </div>

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Staff Details</h2>
          <p>
            Monitor warehouse personnel, job roles, storage assignments and operational activities.
          </p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--sm"
            onClick={() => {
              setTaskError('')
              setTaskModalOpen(true)
            }}
          >
            Assign Shift Task
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => setHierarchyModalOpen(true)}
          >
            View Staff Hierarchy
          </button>
        </div>
      </div>

      {/* 4 KPI Cards (Figma 999:4491) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Total Staff</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="staff" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">{isRealMode ? staff.length : 30}</span>
          </div>
          <span className="wm-metric-foot">Total warehouse personnel</span>
        </div>

        <div className="wm-metric-card wm-metric-card--purple">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Assistant Manager</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--purple">
              <WarehouseIcon name="user" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? staff.filter((s) => /assistant manager/i.test(s.role)).length : '01'}
            </span>
          </div>
          <span className="wm-metric-foot">Warehouse operations support</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Zone Supervisors</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="staff" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? staff.filter((s) => /supervisor/i.test(s.role)).length : '05'}
            </span>
          </div>
          <span className="wm-metric-foot">
            Supervising {isRealMode ? warehouseZones.length : 10} storage zones
          </span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Operational Staff</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="box" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode
                ? String(staff.filter((s) => s.status === 'On Duty').length).padStart(2, '0')
                : '23'}
            </span>
          </div>
          <span className="wm-metric-foot">
            {isRealMode ? 'On-duty warehouse staff' : 'Warehouse operational employees'}
          </span>
        </div>
      </div>

      {/* Sub-navigation bar */}
      <div className="wm-status-strip" style={{ fontSize: '12px' }}>
        <div style={{ display: 'flex', gap: '18px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="wm-text-primary" style={{ fontWeight: 700 }}>
            Directory & Profile
          </span>
          <button type="button" className="wm-link-btn" onClick={() => onNavigate?.('history')}>
            Activity History ↗
          </button>
          <button type="button" className="wm-link-btn" onClick={() => onNavigate?.('reports')}>
            Staff Reports ↗
          </button>
        </div>
        <span className="wm-td-muted">One Central Warehouse · Serving six branches</span>
      </div>

      {/* Two-column Staff Directory + Employee Profile (Figma 999:4491) */}
      <div className="wm-staff-split">
        <section className="wm-card">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Warehouse Staff Directory</h3>
            <p>Search and view employees working in the Central Warehouse.</p>
          </div>

          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={14} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search by name, Staff ID or job role"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="wm-filter-grid">
            <div className="wm-filter-field">
              <label>Job Role</label>
              <select
                className="wm-select"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {r === 'All' ? 'All job roles' : r}
                  </option>
                ))}
              </select>
            </div>
            <div className="wm-filter-field">
              <label>Assigned Storage Zone</label>
              <select
                className="wm-select"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
              >
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z === 'All' ? 'All zones' : z}
                  </option>
                ))}
              </select>
            </div>
            <div className="wm-filter-field">
              <label>Account Status</label>
              <select
                className="wm-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All statuses</option>
                <option value="On Duty">On Duty</option>
                <option value="Break">Break</option>
                <option value="Off Duty">Off Duty</option>
              </select>
            </div>
          </div>

          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Staff Member / ID</th>
                  <th>Job Role</th>
                  <th>Assigned Zone</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {isRealMode && filtered.length === 0 && (
                  <tr>
                    <td className="wm-empty-cell" colSpan={4}>
                      No staff members match this view.
                    </td>
                  </tr>
                )}
                {filtered.map((member) => {
                  const initials = member.name
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')
                  const isSel = activeMember?.id === member.id
                  return (
                    <tr
                      key={member.id}
                      className={isSel ? 'wm-row--selected' : ''}
                      onClick={() => setSelectedStaff(member)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div
                            className="wm-avatar-circle"
                            style={{ width: '32px', height: '32px', fontSize: '11px' }}
                          >
                            {initials}
                          </div>
                          <div>
                            <strong className={isSel ? 'wm-text-primary' : ''}>
                              {member.name}
                            </strong>
                            <small className="wm-d-block wm-td-muted">{member.id}</small>
                          </div>
                        </div>
                      </td>
                      <td>{member.role}</td>
                      <td className="wm-td-muted">{member.zone}</td>
                      <td>
                        <span
                          className={`wm-status-pill ${
                            member.status === 'On Duty'
                              ? 'wm-status-pill--approved'
                              : member.status === 'Break'
                                ? 'wm-status-pill--pending'
                                : 'wm-status-pill--error'
                          }`}
                        >
                          <span className="wm-status-dot" />
                          {member.status}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Employee Profile Panel */}
        {activeMember && (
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
        )}
      </div>

      {hierarchyModalOpen && (
        <WarehouseConfirmModal
          title="Central Warehouse Staff Hierarchy"
          description={
            isRealMode
              ? `1 Warehouse Manager (${profile.displayName || 'Warehouse Manager'}) → ${staff.filter((s) => s.status === 'On Duty').length} On-Duty Staff (${staff.length} total assigned personnel across ${warehouseZones.length} active warehouse zones).`
              : '1 Warehouse Manager (Sahiru Sheyan) → 1 Assistant Manager → 5 Zone Supervisors → 23 Operational Staff across 10 zones.'
          }
          badgeText={isRealMode ? `${staff.length} Active Personnel` : '30 Active Personnel'}
          backLabel="Close"
          onClose={() => setHierarchyModalOpen(false)}
        />
      )}

      {taskModalOpen && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setTaskModalOpen(false)}
        >
          <div className="wm-modal-card">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setTaskModalOpen(false)}
            >
              ×
            </button>
            <h2>Assign Shift Task</h2>
            <form
              className="wm-form-vertical"
              onSubmit={(e) => {
                e.preventDefault()
                if (!taskTitle.trim() || !taskDetail.trim()) {
                  setTaskError('Task title and details are required.')
                  return
                }
                setTaskError('')
                setSavingTask(true)
                void createStaffTask({
                  title: taskTitle.trim(),
                  detail: taskDetail.trim(),
                  tone: taskTone,
                })
                  .then(() => {
                    const createdTitle = taskTitle.trim()
                    setTaskModalOpen(false)
                    setTaskTitle('')
                    setTaskDetail('')
                    setTaskNotice(`Shift task "${createdTitle}" assigned to Warehouse Staff.`)
                  })
                  .catch((err: unknown) => {
                    setTaskError(
                      err instanceof Error ? err.message : 'Unable to assign shift task.',
                    )
                  })
                  .finally(() => setSavingTask(false))
              }}
            >
              <div className="wm-field">
                <label>Task Title</label>
                <input
                  className="wm-input"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  required
                />
              </div>
              <div className="wm-field">
                <label>Priority</label>
                <select
                  className="wm-select"
                  value={taskTone}
                  onChange={(e) =>
                    setTaskTone(e.target.value as 'blue' | 'amber' | 'green' | 'red')
                  }
                >
                  <option value="blue">Standard</option>
                  <option value="amber">Priority</option>
                  <option value="red">Urgent</option>
                  <option value="green">Routine</option>
                </select>
              </div>
              <div className="wm-field">
                <label>Task Details</label>
                <textarea
                  rows={3}
                  className="wm-textarea"
                  value={taskDetail}
                  onChange={(e) => setTaskDetail(e.target.value)}
                  required
                />
              </div>
              {taskError && (
                <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
                  {taskError}
                </p>
              )}
              <div className="wm-modal-btn-row">
                <button
                  type="button"
                  className="wm-btn wm-btn--outline"
                  onClick={() => setTaskModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="wm-btn wm-btn--primary" disabled={savingTask}>
                  {savingTask ? 'Assigning...' : 'Assign Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {taskNotice && (
        <WarehouseConfirmModal
          title="Shift Task Assigned"
          description={taskNotice}
          badgeText="Assigned"
          backLabel="Done"
          onClose={() => setTaskNotice(null)}
        />
      )}
    </div>
  )
}
