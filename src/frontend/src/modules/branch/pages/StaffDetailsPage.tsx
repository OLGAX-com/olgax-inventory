import { useMemo, useState } from 'react'
import { staffMembers } from '../data/portalData'
import { PageFrame, Panel, StatCard } from './Shared'
export function StaffDetailsPage() {
  const [selected, setSelected] = useState(staffMembers[0].id),
    [query, setQuery] = useState(''),
    [role, setRole] = useState('All job roles'),
    [status, setStatus] = useState('Active')
  const roles = [...new Set(staffMembers.map((s) => s.role))]
  const visible = useMemo(
    () =>
      staffMembers.filter(
        (x) =>
          `${x.name} ${x.id} ${x.role}`.toLowerCase().includes(query.toLowerCase()) &&
          (role === 'All job roles' || role === x.role) &&
          (status === 'All' || x.status === status),
      ),
    [query, role, status],
  )
  const staff = staffMembers.find((x) => x.id === selected) ?? staffMembers[0]
  return (
    <PageFrame
      title="Staff Details"
      subtitle="View your branch team, employment details and staff contact information."
      tag="Moratuwa Branch · BR_001"
    >
      <div className="bp-stats bp-stats--four">
        <StatCard label="TOTAL STAFF" value="12" caption="Active team members" />
        <StatCard label="FULL TIME" value="9" caption="Permanent employees" />
        <StatCard label="PART TIME" value="3" caption="Flexible shift staff" />
        <StatCard label="ON DUTY TODAY" value="8" caption="Scheduled in branch" />
      </div>
      <div className="bp-staff-layout">
        <Panel title="Branch staff directory" subtitle="Find employees and review their profiles.">
          <div className="bp-toolbar">
            <input
              placeholder="Search by name, role or staff ID..."
              aria-label="Search staff"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select aria-label="Job role" value={role} onChange={(e) => setRole(e.target.value)}>
              <option>All job roles</option>
              {roles.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Staff status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option>Active</option>
              <option>All</option>
            </select>
          </div>
          <div className="bp-staff-head">
            <span>STAFF MEMBER</span>
            <span>JOB ROLE</span>
            <span>STATUS</span>
          </div>
          <div className="bp-staff-list">
            {visible.map((s) => (
              <button
                key={s.id}
                className={`bp-staff-row ${staff.id === s.id ? 'is-selected' : ''}`}
                onClick={() => setSelected(s.id)}
              >
                <span className="bp-avatar">{s.initials}</span>
                <span>
                  <b>{s.name}</b>
                  <small>
                    {s.id} · {s.type}
                  </small>
                </span>
                <span>{s.role}</span>
                <span className="bp-status bp-status--approved">Active</span>
              </button>
            ))}
            {visible.length === 0 && <p>No staff match your search.</p>}
          </div>
          <p className="bp-muted">
            Showing all {visible.length} staff members · Sample employee records
          </p>
        </Panel>
        <Panel
          title="Employee profile"
          action={<span className="bp-status bp-status--approved">Active</span>}
        >
          <div className="bp-employee-hero">
            <span className="bp-avatar bp-avatar-large">{staff.initials}</span>
            <h3>{staff.name}</h3>
            <small>
              {staff.role} · {staff.id}
            </small>
          </div>
          <h4 className="bp-section-eyebrow">PERSONAL INFORMATION</h4>
          {[
            ['Full name', staff.name],
            ['Age', staff.age],
            ['NIC / National ID', staff.nic],
            ['Home address', staff.address],
          ].map(([k, v]) => (
            <div className="bp-detail" key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
          <h4 className="bp-section-eyebrow">CONTACT INFORMATION</h4>
          {[
            ['Phone', staff.phone],
            ['Email', staff.email],
          ].map(([k, v]) => (
            <div className="bp-detail" key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
          <h4 className="bp-section-eyebrow">EMPLOYMENT INFORMATION</h4>
          {[
            ['Job role', staff.role],
            ['Employment type', staff.type],
            ['Joined on', staff.joined],
            ['Experience', staff.experience],
            ['Monthly salary', staff.salary],
            ['Branch', 'Moratuwa · BR_001'],
          ].map(([k, v]) => (
            <div className="bp-detail" key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </Panel>
      </div>
      <p className="bp-info">
        ▣ Staff information is confidential. Only authorized branch managers should view salary and
        personal contact details. The records shown here are sample data.
      </p>
    </PageFrame>
  )
}
