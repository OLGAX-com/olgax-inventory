import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehouseStaffMember } from '../data/warehouseDemo'

export function StaffPage({ onNavigateToChat }: { onNavigateToChat?: (chatId: string) => void }) {
  const { staff, startNewChat } = useWarehouse()

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('All')
  const [selectedStaff, setSelectedStaff] = useState<WarehouseStaffMember | null>(null)

  const roles = [
    'All',
    'Inventory Auditor',
    'Quality Checker',
    'Forklift Operator',
    'Inbound Receiver',
    'Dispatch Coordinator',
  ]

  const filtered = useMemo(() => {
    return staff.filter((s) => {
      const matchSearch =
        search === '' ||
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.zone.toLowerCase().includes(search.toLowerCase()) ||
        s.phone.includes(search)
      const matchRole = roleFilter === 'All' || s.role === roleFilter
      return matchSearch && matchRole
    })
  }, [staff, search, roleFilter])

  const handleMessage = (member: WarehouseStaffMember) => {
    const id = startNewChat(member.name, `@${member.name.toLowerCase().replace(/\s+/g, '.')}`, member.role)
    if (onNavigateToChat) onNavigateToChat(id)
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Staff Roster & Shifts</h2>
          <p>Duty assignments, active shift workers and zone leads at Central Warehouse (30 Members).</p>
        </div>
      </div>

      {/* KPI row */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <span className="wm-metric-title">TOTAL WAREHOUSE STAFF</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">30</span>
          </div>
          <span className="wm-metric-foot">Permanent operations personnel</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <span className="wm-metric-title">ON DUTY TODAY</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">18</span>
          </div>
          <span className="wm-metric-foot">Active biometric attendance logged</span>
        </div>

        <div className="wm-metric-card wm-metric-card--blue">
          <span className="wm-metric-title">DAY SHIFT WORKERS</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">22</span>
          </div>
          <span className="wm-metric-foot">07:00 AM – 16:00 PM allocation</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <span className="wm-metric-title">NIGHT COLD-CHAIN SHIFT</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">08</span>
          </div>
          <span className="wm-metric-foot">Deep-freeze and reefer maintenance</span>
        </div>
      </div>

      {/* Filter bar */}
      <div className="wm-filter-card">
        <div className="wm-search-wrap">
          <WarehouseIcon name="search" size={16} className="wm-search-icon" />
          <input
            type="text"
            placeholder="Search staff members by name, assigned zone or contact number…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="wm-input wm-input--search"
          />
        </div>

        <div className="wm-category-tabs">
          {roles.map((r) => (
            <button
              key={r}
              type="button"
              className={`wm-cat-tab ${roleFilter === r ? 'active' : ''}`}
              onClick={() => setRoleFilter(r)}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Grid */}
      <div className="wm-staff-grid">
        {filtered.map((member) => (
          <div key={member.id} className="wm-staff-card">
            <div className="wm-staff-card-top">
              <div className="wm-avatar-circle">
                {member.name
                  .split(' ')
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')}
              </div>
              <div className="wm-staff-card-meta">
                <strong>{member.name}</strong>
                <small>{member.role}</small>
                <span
                  className={`wm-status-pill ${
                    member.status === 'On Duty'
                      ? 'wm-status-pill--active'
                      : member.status === 'Break'
                      ? 'wm-status-pill--warning'
                      : 'wm-status-pill--error'
                  }`}
                >
                  {member.status}
                </span>
              </div>
            </div>

            <div className="wm-staff-card-body">
              <div className="wm-staff-row">
                <span>Assigned Zone:</span>
                <strong>{member.zone}</strong>
              </div>
              <div className="wm-staff-row">
                <span>Shift Schedule:</span>
                <strong>{member.shift}</strong>
              </div>
              <div className="wm-staff-row">
                <span>Contact Phone:</span>
                <strong>{member.phone}</strong>
              </div>
              <div className="wm-staff-row">
                <span>Tasks Completed:</span>
                <strong>{member.completedTasks} tasks today</strong>
              </div>
            </div>

            <div className="wm-staff-card-foot">
              <button
                type="button"
                className="wm-btn wm-btn--outline wm-btn--xs"
                onClick={() => setSelectedStaff(member)}
              >
                Profile Info
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary wm-btn--xs"
                onClick={() => handleMessage(member)}
              >
                Send Message →
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Staff Info Modal */}
      {selectedStaff && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedStaff(null)}
        >
          <div className="wm-modal-card wm-modal-card--sm" role="dialog" aria-label="Staff Profile">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setSelectedStaff(null)}
              aria-label="Close"
            >
              ×
            </button>
            <div className="wm-modal-icon-badge">👷</div>
            <h2>{selectedStaff.name}</h2>
            <p className="wm-modal-sub">
              {selectedStaff.role} · {selectedStaff.id}
            </p>

            <div className="wm-callout-box">
              <div className="wm-callout-row">
                <span>Facility:</span>
                <strong>Central Warehouse (WH_001)</strong>
              </div>
              <div className="wm-callout-row">
                <span>Assigned Zone:</span>
                <strong>{selectedStaff.zone}</strong>
              </div>
              <div className="wm-callout-row">
                <span>Shift Schedule:</span>
                <strong>{selectedStaff.shift}</strong>
              </div>
              <div className="wm-callout-row">
                <span>Status:</span>
                <strong>{selectedStaff.status}</strong>
              </div>
              <div className="wm-callout-row">
                <span>Phone:</span>
                <strong>{selectedStaff.phone}</strong>
              </div>
              <div className="wm-callout-row">
                <span>Email:</span>
                <strong>{selectedStaff.email}</strong>
              </div>
            </div>

            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                onClick={() => {
                  const m = selectedStaff
                  setSelectedStaff(null)
                  handleMessage(m)
                }}
              >
                Open Private Chat →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
