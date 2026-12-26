import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { WarehousePaginationBar } from '../components/WarehousePaginationBar'
import {
  useWarehouse,
  type WarehousePage,
  type WarehouseStaffMember,
  type StaffDutySchedule,
} from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
const SHIFT_HOUR_PRESETS = [
  '08:00 AM - 05:00 PM',
  '06:00 AM - 02:00 PM',
  '02:00 PM - 10:00 PM',
  '08:00 PM - 05:00 AM',
]
const DUTY_PRESETS = [
  'Order Picking & Packing',
  'Inbound Stock Receiving & Scanning',
  'Zone & Shelf Inventory Oversight',
  'FEFO Expiry & Cold-Chain Verification',
  'Cycle Count & Stock Audit',
  'Damaged & Exception Inspection',
  'Stock Relocation & Putaway',
  'Dispatch Bay Staging',
]

function normalizeKey(value?: string): string {
  return (value ?? '').trim().replace(/^@/, '').toLowerCase()
}

/**
 * Warehouse Manager Staff Directory and assignment workspace for managing personnel profiles,
 * work schedules, and assigned duties across warehouse operations.
 */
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
    isRealMode,
    zones: warehouseZones,
    profile,
    staffDutySchedules = [],
    staffCounts,
    saveStaffDutySchedule,
  } = useWarehouse()

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('All')
  const [zoneFilter, setZoneFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedStaff, setSelectedStaff] = useState<WarehouseStaffMember>(staff[0])
  const [hierarchyModalOpen, setHierarchyModalOpen] = useState(false)

  const [dutyStaffFilter, setDutyStaffFilter] = useState('All')
  const [dutySearch, setDutySearch] = useState('')
  const [dutyPage, setDutyPage] = useState(1)
  const [dutyRowsPerPage, setDutyRowsPerPage] = useState(4)
  const [dutyEditorOpen, setDutyEditorOpen] = useState(false)
  const [dutyTargetUsername, setDutyTargetUsername] = useState('')
  const [draftWorkingHours, setDraftWorkingHours] = useState('08:00 AM - 05:00 PM')
  const [draftWorkingDays, setDraftWorkingDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
  const [draftDuties, setDraftDuties] = useState<string[]>([])
  const [newDutyText, setNewDutyText] = useState('')
  const [savingSchedule, setSavingSchedule] = useState(false)
  const [scheduleError, setScheduleError] = useState('')
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null)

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
  const warehouseManagerCount = staffCounts ? staffCounts.warehouseManagers : 1
  const warehouseStaffCount = staffCounts ? staffCounts.warehouseStaff : staff.length
  const totalStaffCount = staffCounts ? staffCounts.totalStaff : warehouseManagerCount + warehouseStaffCount
  const formatCount = (value: number) => String(Math.max(0, value)).padStart(2, '0')

  const resolvedDutySchedules = useMemo<StaffDutySchedule[]>(() => {
    if (staffDutySchedules.length > 0) return staffDutySchedules
    return staff.map((member) => ({
      staffId: member.id,
      username: normalizeKey(member.username || member.id),
      name: member.name,
      role: member.role,
      workingHours: member.shift === 'Night Shift' ? '08:00 PM - 05:00 AM' : '08:00 AM - 05:00 PM',
      workDaysPerWeek: 5,
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      assignedDuties: ['Zone & Shelf Inventory Oversight', 'Inbound Stock Receiving & Scanning'],
      liveDuties: [],
      updatedBy: 'System',
      updatedAtUtc: null,
      version: 0,
    }))
  }, [staffDutySchedules, staff])

  const filteredDutySchedules = useMemo(() => {
    const query = dutySearch.trim().toLowerCase()
    return resolvedDutySchedules.filter((row) => {
      const matchMember =
        dutyStaffFilter === 'All' ||
        normalizeKey(row.username) === normalizeKey(dutyStaffFilter) ||
        row.staffId === dutyStaffFilter
      const matchQuery =
        query === '' ||
        row.staffId.toLowerCase().includes(query) ||
        row.name.toLowerCase().includes(query) ||
        row.username.toLowerCase().includes(query) ||
        row.workingHours.toLowerCase().includes(query) ||
        row.assignedDuties.some((d) => d.toLowerCase().includes(query)) ||
        row.liveDuties.some((d) => d.summary.toLowerCase().includes(query) || d.sourcePage.toLowerCase().includes(query))
      return matchMember && matchQuery
    })
  }, [resolvedDutySchedules, dutyStaffFilter, dutySearch])

  const paginatedDutySchedules = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(filteredDutySchedules.length / dutyRowsPerPage))
    const safePage = Math.min(dutyPage, totalPages)
    const start = (safePage - 1) * dutyRowsPerPage
    return filteredDutySchedules.slice(start, start + dutyRowsPerPage)
  }, [filteredDutySchedules, dutyPage, dutyRowsPerPage])

  const loadDraftFromSchedule = (row: StaffDutySchedule) => {
    setDutyTargetUsername(row.username)
    setDraftWorkingHours(row.workingHours || '08:00 AM - 05:00 PM')
    setDraftWorkingDays(row.workingDays.length > 0 ? [...row.workingDays] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
    setDraftDuties([...row.assignedDuties])
    setNewDutyText('')
    setScheduleError('')
  }

  const openDutyEditor = (row?: StaffDutySchedule) => {
    const target =
      row ||
      (dutyStaffFilter !== 'All'
        ? resolvedDutySchedules.find((item) => normalizeKey(item.username) === normalizeKey(dutyStaffFilter))
        : undefined) ||
      resolvedDutySchedules[0]
    if (!target) return
    loadDraftFromSchedule(target)
    setDutyEditorOpen(true)
  }

  const activeDraftSchedule = resolvedDutySchedules.find(
    (item) => normalizeKey(item.username) === normalizeKey(dutyTargetUsername)
  )

  const toggleDraftDay = (day: string) => {
    setDraftWorkingDays((prev) => {
      const nextSet = new Set(prev)
      if (nextSet.has(day)) nextSet.delete(day)
      else nextSet.add(day)
      return WEEK_DAYS.filter((d) => nextSet.has(d))
    })
  }

  const addDraftDuty = (value: string) => {
    const clean = value.trim()
    if (!clean) return
    setDraftDuties((prev) =>
      prev.some((d) => d.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]
    )
    setNewDutyText('')
  }

  const syncLiveDutiesIntoDraft = () => {
    if (!activeDraftSchedule) return
    setDraftDuties((prev) => {
      const next = [...prev]
      for (const live of activeDraftSchedule.liveDuties) {
        const label = `${live.sourcePage}: ${live.summary}`
        if (!next.some((d) => d.toLowerCase() === label.toLowerCase())) {
          next.push(label.slice(0, 160))
        }
      }
      return next.slice(0, 20)
    })
  }

  const handleMessage = (member: WarehouseStaffMember) => {
    if (isRealMode) {
      onNavigateToChat?.(member.username || member.name)
      return
    }
    const id = startNewChat(member.name, `@${member.name.toLowerCase().replace(/\s+/g, '.')}`, member.role)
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
        <span className="wm-breadcrumb-right">{isRealMode ? 'Warehouse operations' : 'Colombo, Sri Lanka'}</span>
      </div>

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Staff Details</h2>
          <p>Monitor warehouse personnel, job roles, storage assignments and operational activities.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => setHierarchyModalOpen(true)}
          >
            View Staff Hierarchy
          </button>
        </div>
      </div>

      {/* 3 Personnel Summary KPI Cards */}
      <div className="wm-metrics-grid wm-metrics-grid--3">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Total Staff</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue"><WarehouseIcon name="staff" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{formatCount(totalStaffCount)}</span></div>
          <span className="wm-metric-foot">Total warehouse managers &amp; staff</span>
        </div>

        <div className="wm-metric-card wm-metric-card--purple">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Warehouse Managers</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--purple"><WarehouseIcon name="user" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{formatCount(warehouseManagerCount)}</span></div>
          <span className="wm-metric-foot">Central warehouse management</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Warehouse Staff</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green"><WarehouseIcon name="box" size={22} /></span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{formatCount(warehouseStaffCount)}</span></div>
          <span className="wm-metric-foot">Assigned warehouse staff members</span>
        </div>
      </div>

      {/* Sub-navigation bar */}
      <div className="wm-status-strip" style={{ fontSize: '12px' }}>
        <div style={{ display: 'flex', gap: '18px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="wm-text-primary" style={{ fontWeight: 700 }}>Directory & Profile</span>
          <button
            type="button"
            className="wm-link-btn"
            onClick={() => onNavigate?.('history')}
          >
            Activity History ↗
          </button>
          <button
            type="button"
            className="wm-link-btn"
            onClick={() => onNavigate?.('reports')}
          >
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
              <select className="wm-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                {roles.map((r) => (
                  <option key={r} value={r}>{r === 'All' ? 'All job roles' : r}</option>
                ))}
              </select>
            </div>
            <div className="wm-filter-field">
              <label>Assigned Storage Zone</label>
              <select className="wm-select" value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)}>
                {zones.map((z) => (
                  <option key={z} value={z}>{z === 'All' ? 'All zones' : z}</option>
                ))}
              </select>
            </div>
            <div className="wm-filter-field">
              <label>Account Status</label>
              <select className="wm-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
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
                {isRealMode && filtered.length === 0 && <tr><td className="wm-empty-cell" colSpan={4}>No staff members match this view.</td></tr>}
                {filtered.map((member) => {
                  const initials = member.name.split(' ').map((w) => w[0]).slice(0, 2).join('')
                  const isSel = activeMember?.id === member.id
                  return (
                    <tr
                      key={member.id}
                      className={isSel ? 'wm-row--selected wm-cursor-pointer' : 'wm-cursor-pointer'}
                      onClick={() => setSelectedStaff(member)}
                    >
                      <td>
                        <div className="wm-card-head-actions">
                          <div className="wm-avatar-circle wm-avatar--sm">
                            {initials}
                          </div>
                          <div>
                            <strong className={isSel ? 'wm-text-primary' : ''}>{member.name}</strong>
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
            <div className="wm-card-head wm-card-head--center">
              <h3 className="wm-card-title">Employee Profile</h3>
              <span className="wm-td-muted">Read-only details</span>
            </div>

            <div className="wm-flex-between-wrap">
              <div className="wm-card-head-actions--wide">
                <div className="wm-avatar-circle wm-avatar--md">
                  {activeMember.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                </div>
                <div>
                  <strong className="wm-name-lg">{activeMember.name}</strong>
                  <small className="wm-d-block wm-td-muted">{activeMember.id} · {activeMember.role}</small>
                </div>
              </div>
              <span
                className={`wm-status-pill ${
                  activeMember.status === 'On Duty'
                    ? 'wm-status-pill--approved'
                    : activeMember.status === 'Break'
                    ? 'wm-status-pill--pending'
                    : 'wm-status-pill--error'
                }`}
              >
                <span className="wm-status-dot" />
                {activeMember.status}
              </span>
            </div>

            <div className="wm-border-top-section">
              <strong className="wm-d-block wm-section-subhead">Personal Information</strong>
              <div className="wm-form-grid-2">
                <div><small className="wm-td-muted">Full Name</small><strong className="wm-d-block">{activeMember.name}</strong></div>
                <div><small className="wm-td-muted">Staff ID</small><strong className="wm-d-block">{activeMember.id}</strong></div>
                <div><small className="wm-td-muted">Email</small><strong className="wm-d-block">{activeMember.email || '—'}</strong></div>
                <div><small className="wm-td-muted">Phone</small><strong className="wm-d-block">{activeMember.phone || '—'}</strong></div>
              </div>
            </div>

            <div className="wm-border-top-section">
              <strong className="wm-d-block wm-section-subhead">Employment Details</strong>
              <div className="wm-form-grid-2">
                <div><small className="wm-td-muted">Operational Role</small><strong className="wm-d-block">{activeMember.role}</strong></div>
                <div><small className="wm-td-muted">Shift Schedule</small><strong className="wm-d-block">{activeMember.shift}</strong></div>
                <div><small className="wm-td-muted">Assigned Zone</small><strong className="wm-d-block">{activeMember.zone}</strong></div>
                <div><small className="wm-td-muted">Tasks Completed</small><strong className="wm-d-block">{activeMember.completedTasks} today</strong></div>
              </div>
            </div>

            <div className="wm-notice-strip wm-notice-strip--blue wm-notice-col-left">
              <strong>📍 Storage Assignment</strong>
              <span>
                {activeMember.zone.includes('WH_001')
                  ? activeMember.zone
                  : `${activeMember.zone} · Central Warehouse WH_001`}
              </span>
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

      {/* Staff Duty Assignments & Work Schedule Table */}
      <section className="wm-card" aria-label="Staff Duty Assignments and Work Schedule">
        <div className="wm-card-head wm-card-head--center">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Staff Duty Assignments &amp; Work Schedule</h3>
            <p style={{ margin: '4px 0 0' }}>
              Review active duties detected from warehouse operations, manage weekly working hours and work days, and assign or update staff responsibilities.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--sm"
            disabled={resolvedDutySchedules.length === 0}
            onClick={() => openDutyEditor()}
          >
            Assign / Edit Duties
          </button>
        </div>

        <div className="wm-filter-grid wm-filter-grid--2">
          <div className="wm-filter-field">
            <label htmlFor="wm-duty-search">Search Staff ID, Name or Duty</label>
            <div className="wm-search-wrap">
              <WarehouseIcon name="search" size={14} className="wm-search-icon" />
              <input
                id="wm-duty-search"
                type="text"
                placeholder="Search by Staff ID, name, working hours, or assigned duty..."
                value={dutySearch}
                onChange={(e) => {
                  setDutySearch(e.target.value)
                  setDutyPage(1)
                }}
              />
            </div>
          </div>
          <div className="wm-filter-field">
            <label htmlFor="wm-duty-staff-select">Filter by Staff Member</label>
            <select
              id="wm-duty-staff-select"
              className="wm-select"
              value={dutyStaffFilter}
              onChange={(e) => {
                setDutyStaffFilter(e.target.value)
                setDutyPage(1)
              }}
            >
              <option value="All">All Staff Members ({resolvedDutySchedules.length})</option>
              {resolvedDutySchedules.map((row) => (
                <option key={row.username} value={row.username}>
                  {row.name} ({row.staffId})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Staff ID</th>
                <th>Staff Member Name</th>
                <th>Working Hours</th>
                <th>Working Days (Week)</th>
                <th>Assigned Duties &amp; Live Operations</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedDutySchedules.length === 0 && (
                <tr>
                  <td className="wm-empty-cell" colSpan={6}>
                    No staff duty schedules match the selected filter.
                  </td>
                </tr>
              )}
              {paginatedDutySchedules.map((row) => (
                <tr key={row.username}>
                  <td>
                    <strong>{row.staffId}</strong>
                  </td>
                  <td>
                    <div className="wm-card-head-actions">
                      <div className="wm-avatar-circle wm-avatar--sm">
                        {row.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                      </div>
                      <div>
                        <strong>{row.name}</strong>
                        <small className="wm-d-block wm-td-muted">@{row.username} · {row.role}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <strong>{row.workingHours}</strong>
                    <small className="wm-d-block wm-td-muted">Daily shift schedule</small>
                  </td>
                  <td>
                    <strong>{row.workDaysPerWeek} {row.workDaysPerWeek === 1 ? 'day' : 'days'} / week</strong>
                    <div className="wm-duty-day-row wm-mt-4">
                      {row.workingDays.map((day) => (
                        <span key={day} className="wm-duty-tag">
                          {day}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <div className="wm-duty-list">
                      {row.assignedDuties.map((duty) => (
                        <span key={duty} className="wm-duty-tag">
                          {duty}
                        </span>
                      ))}
                      {row.liveDuties.map((live, idx) => (
                        <span key={`${live.sourcePage}-${idx}`} className="wm-duty-tag wm-duty-tag--live">
                          <span className="wm-duty-source-badge">{live.sourcePage}</span>
                          <span>{live.summary}</span>
                        </span>
                      ))}
                      {row.assignedDuties.length === 0 && row.liveDuties.length === 0 && (
                        <span className="wm-td-muted">No duties assigned yet</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--sm"
                      onClick={() => openDutyEditor(row)}
                    >
                      Edit Duties
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <WarehousePaginationBar
          total={filteredDutySchedules.length}
          page={dutyPage}
          rowsPerPage={dutyRowsPerPage}
          label="staff schedules"
          onPageChange={setDutyPage}
          onRowsPerPageChange={(next) => {
            setDutyRowsPerPage(next)
            setDutyPage(1)
          }}
        />
      </section>

      {hierarchyModalOpen && (
        <WarehouseConfirmModal
          title="Central Warehouse Staff Hierarchy"
          description={
            isRealMode
              ? `${formatCount(warehouseManagerCount)} Warehouse Manager(s) (${profile.displayName || 'Warehouse Manager'}) → ${formatCount(warehouseStaffCount)} Warehouse Staff across ${warehouseZones.length} active warehouse zones.`
              : '01 Warehouse Manager (Sahiru Sheyan) → 01 Assistant Manager → 05 Zone Supervisors → 23 Operational Staff across 10 zones.'
          }
          badgeText={isRealMode ? `${formatCount(totalStaffCount)} Total Personnel` : '30 Active Personnel'}
          backLabel="Close"
          onClose={() => setHierarchyModalOpen(false)}
        />
      )}

      {dutyEditorOpen && activeDraftSchedule && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setDutyEditorOpen(false)}
        >
          <div className="wm-modal-card wm-modal-card--lg wm-modal-card--left">
            <button type="button" className="wm-modal-close" onClick={() => setDutyEditorOpen(false)}>×</button>
            <h2 style={{ marginBottom: 4 }}>Edit Staff Duties &amp; Work Schedule</h2>
            <p className="wm-td-muted" style={{ marginTop: 0, fontSize: '12.5px' }}>
              Configure working hours, weekly work days, and assigned warehouse duties for this staff member.
            </p>

            <form
              className="wm-form-vertical"
              onSubmit={(e) => {
                e.preventDefault()
                if (!draftWorkingHours.trim()) {
                  setScheduleError('Working hours are required.')
                  return
                }
                if (draftWorkingDays.length === 0) {
                  setScheduleError('Select at least 1 working day per week.')
                  return
                }
                if (!saveStaffDutySchedule) {
                  setScheduleError('Duty schedule saving is unavailable in this mode.')
                  return
                }
                setScheduleError('')
                setSavingSchedule(true)
                void saveStaffDutySchedule(activeDraftSchedule.username, {
                  workingHours: draftWorkingHours.trim(),
                  workDaysPerWeek: draftWorkingDays.length,
                  workingDays: draftWorkingDays,
                  assignedDuties: draftDuties,
                })
                  .then(() => {
                    const updatedName = activeDraftSchedule.name
                    const updatedHours = draftWorkingHours.trim()
                    const updatedDaysCount = draftWorkingDays.length
                    const updatedDutiesCount = draftDuties.length
                    setDutyEditorOpen(false)
                    setScheduleNotice(
                      `Saved work schedule (${updatedHours}, ${updatedDaysCount} days/week) and ${updatedDutiesCount} assigned ${updatedDutiesCount === 1 ? 'duty' : 'duties'} for ${updatedName}.`
                    )
                  })
                  .catch((err: unknown) => {
                    setScheduleError(err instanceof Error ? err.message : 'Unable to save staff duty schedule.')
                  })
                  .finally(() => setSavingSchedule(false))
              }}
            >
              <div className="wm-form-grid-2">
                <div className="wm-field">
                  <label htmlFor="wm-edit-duty-staff">Staff Member</label>
                  <select
                    id="wm-edit-duty-staff"
                    className="wm-select"
                    value={activeDraftSchedule.username}
                    onChange={(e) => {
                      const next = resolvedDutySchedules.find((s) => s.username === e.target.value)
                      if (next) loadDraftFromSchedule(next)
                    }}
                  >
                    {resolvedDutySchedules.map((row) => (
                      <option key={row.username} value={row.username}>
                        {row.name} ({row.staffId})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="wm-field">
                  <label htmlFor="wm-edit-working-hours">Working Hours</label>
                  <input
                    id="wm-edit-working-hours"
                    className="wm-input"
                    value={draftWorkingHours}
                    onChange={(e) => setDraftWorkingHours(e.target.value)}
                    placeholder="e.g. 08:00 AM - 05:00 PM"
                    required
                  />
                </div>
              </div>

              <div className="wm-duty-day-row">
                {SHIFT_HOUR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`wm-duty-day-chip ${draftWorkingHours === preset ? 'wm-duty-day-chip--active' : ''}`}
                    onClick={() => setDraftWorkingHours(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="wm-border-top-section">
                <div className="wm-flex-between-wrap wm-mb-12">
                  <div>
                    <strong className="wm-section-subhead" style={{ marginBottom: 2 }}>
                      Working Days per Week ({draftWorkingDays.length} {draftWorkingDays.length === 1 ? 'day' : 'days'} / week)
                    </strong>
                    <small className="wm-d-block wm-td-muted">Select scheduled work days within a week.</small>
                  </div>
                  <div className="wm-duty-day-row">
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={() => setDraftWorkingDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])}
                    >
                      Mon–Fri (5d)
                    </button>
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={() => setDraftWorkingDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])}
                    >
                      Mon–Sat (6d)
                    </button>
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={() => setDraftWorkingDays([...WEEK_DAYS])}
                    >
                      All 7 Days
                    </button>
                  </div>
                </div>
                <div className="wm-duty-day-row">
                  {WEEK_DAYS.map((day) => {
                    const active = draftWorkingDays.includes(day)
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={active}
                        className={`wm-duty-day-chip ${active ? 'wm-duty-day-chip--active' : ''}`}
                        onClick={() => toggleDraftDay(day)}
                      >
                        {day}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="wm-border-top-section">
                <div className="wm-flex-between-wrap wm-mb-12">
                  <div>
                    <strong className="wm-section-subhead" style={{ marginBottom: 2 }}>
                      Assigned Duties ({draftDuties.length})
                    </strong>
                    <small className="wm-d-block wm-td-muted">
                      Edit, remove, or add duties assigned to {activeDraftSchedule.name}.
                    </small>
                  </div>
                  {activeDraftSchedule.liveDuties.length > 0 && (
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={syncLiveDutiesIntoDraft}
                    >
                      + Sync Live Page Tasks
                    </button>
                  )}
                </div>

                <div className="wm-duty-list wm-mb-12">
                  {draftDuties.length === 0 && (
                    <span className="wm-td-muted" style={{ fontSize: '12px' }}>
                      No custom assigned duties yet. Add one below or click a quick preset.
                    </span>
                  )}
                  {draftDuties.map((duty, idx) => (
                    <div key={idx} className="wm-duty-edit-row">
                      <input
                        aria-label={`Assigned duty ${idx + 1}`}
                        className="wm-input"
                        value={duty}
                        onChange={(e) => {
                          const value = e.target.value
                          setDraftDuties((prev) => prev.map((item, i) => (i === idx ? value : item)))
                        }}
                      />
                      <button
                        type="button"
                        className="wm-btn wm-btn--outline wm-btn--sm"
                        onClick={() => setDraftDuties((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>

                <div className="wm-duty-edit-row wm-mb-12">
                  <input
                    className="wm-input"
                    value={newDutyText}
                    onChange={(e) => setNewDutyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addDraftDuty(newDutyText)
                      }
                    }}
                    placeholder="Type a new duty (e.g. Zone A Chiller Temp Audit)..."
                  />
                  <button
                    type="button"
                    className="wm-btn wm-btn--outline wm-btn--sm"
                    onClick={() => addDraftDuty(newDutyText)}
                  >
                    + Add Duty
                  </button>
                </div>

                <div className="wm-duty-day-row">
                  {DUTY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`wm-duty-day-chip ${
                        draftDuties.some((d) => d.toLowerCase() === preset.toLowerCase()) ? 'wm-duty-day-chip--active' : ''
                      }`}
                      onClick={() => addDraftDuty(preset)}
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>

              {activeDraftSchedule.liveDuties.length > 0 && (
                <div className="wm-notice-strip wm-notice-strip--blue wm-notice-col-left">
                  <strong>Active Operational Tasks Across Warehouse Pages</strong>
                  <div className="wm-duty-list wm-mt-4">
                    {activeDraftSchedule.liveDuties.map((live, idx) => (
                      <span key={`${live.sourcePage}-ref-${idx}`} className="wm-fs-11">
                        • <strong>{live.sourcePage}:</strong> {live.summary} ({live.status})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {scheduleError && (
                <p className="wm-text-red wm-form-error-sm" role="alert">
                  {scheduleError}
                </p>
              )}

              <div className="wm-modal-btn-row">
                <button type="button" className="wm-btn wm-btn--outline" onClick={() => setDutyEditorOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="wm-btn wm-btn--primary" disabled={savingSchedule}>
                  {savingSchedule ? 'Saving...' : 'Save Duty Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {scheduleNotice && (
        <WarehouseConfirmModal
          title="Duty Schedule Saved"
          description={scheduleNotice}
          badgeText="Saved"
          backLabel="Done"
          onClose={() => setScheduleNotice(null)}
        />
      )}
    </div>
  )
}
