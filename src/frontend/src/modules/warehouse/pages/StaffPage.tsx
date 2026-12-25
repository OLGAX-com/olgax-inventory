import { useStaffTaskForm } from '../components/staff/useStaffTaskForm'
import { matchesSearch } from '../../../utils/search'
import { MetricCard } from '../components/MetricCard'
import { PageBreadcrumb } from '../components/PageBreadcrumb'
import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse } from '../data/warehouseStore'
import type { WarehousePage, WarehouseStaffMember } from '../types/warehouseTypes'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { StaffTaskModal } from '../components/staff/StaffTaskModal'
import { StaffDetailsCard } from '../components/staff/StaffDetailsCard'
import { StaffTable } from '../components/staff/StaffTable'
import { StaffFilters } from '../components/staff/StaffFilters'

export function StaffPage({
  onNavigateToChat,
  onNavigate,
}: {
  onNavigateToChat?: (chatId: string) => void
  onNavigate?: (p: WarehousePage) => void
}) {
  const { staff, startNewChat, isRealMode, zones: warehouseZones, profile } = useWarehouse()

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('All')
  const [zoneFilter, setZoneFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedStaff, setSelectedStaff] = useState<WarehouseStaffMember>(staff[0])
  const [hierarchyModalOpen, setHierarchyModalOpen] = useState(false)
  const [taskNotice, setTaskNotice] = useState<string | null>(null)
  const taskForm = useStaffTaskForm((title) =>
    setTaskNotice(`Shift task "${title}" assigned to Warehouse Staff.`),
  )

  const roles = useMemo(() => ['All', ...Array.from(new Set(staff.map((s) => s.role)))], [staff])
  const zones = useMemo(() => ['All', ...Array.from(new Set(staff.map((s) => s.zone)))], [staff])

  const filtered = useMemo(() => {
    return staff.filter((s) => {
      const matchSearch = matchesSearch(search, [s.name, s.id, s.role])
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

      <PageBreadcrumb />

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
            onClick={taskForm.open}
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

      <div className="wm-metrics-grid">
        <MetricCard
          tone="blue"
          title="Total Staff"
          value={isRealMode ? staff.length : 30}
          foot="Total warehouse personnel"
          icon="staff"
        />

        <MetricCard
          tone="purple"
          title="Assistant Manager"
          value={isRealMode ? staff.filter((s) => /assistant manager/i.test(s.role)).length : '01'}
          foot="Warehouse operations support"
          icon="user"
        />

        <MetricCard
          tone="green"
          title="Zone Supervisors"
          value={isRealMode ? staff.filter((s) => /supervisor/i.test(s.role)).length : '05'}
          foot={<>Supervising {isRealMode ? warehouseZones.length : 10} storage zones</>}
          icon="staff"
        />

        <MetricCard
          tone="amber"
          title="Operational Staff"
          value={
            isRealMode
              ? String(staff.filter((s) => s.status === 'On Duty').length).padStart(2, '0')
              : '23'
          }
          foot={isRealMode ? 'On-duty warehouse staff' : 'Warehouse operational employees'}
          icon="box"
        />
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

          <StaffFilters
            roleFilter={roleFilter}
            setRoleFilter={setRoleFilter}
            roles={roles}
            zoneFilter={zoneFilter}
            setZoneFilter={setZoneFilter}
            zones={zones}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
          />

          <StaffTable
            filtered={filtered}
            activeMember={activeMember}
            setSelectedStaff={setSelectedStaff}
          />
        </section>

        {/* Right: Employee Profile Panel */}
        {activeMember && (
          <StaffDetailsCard activeMember={activeMember} handleMessage={handleMessage} />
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

      {taskForm.isOpen && <StaffTaskModal taskForm={taskForm} />}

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
