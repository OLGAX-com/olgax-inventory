import { useMemo, useState } from 'react'
import { PageFrame, Panel, StatCard } from '../pages/Shared'
import type { Workspace } from './branchApi'
export function RealManagerStaffDetails({
  data,
  save,
  actor,
}: {
  data: Workspace
  actor: string
  save: (path: string, method: string, body: unknown) => Promise<boolean>
}) {
  const [task, setTask] = useState('')
  const [selectedId, setSelectedId] = useState(data.members[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('All job roles')
  const [status, setStatus] = useState('Active')
  const roles = [...new Set(data.members.flatMap((member) => member.roles))]
  const visible = useMemo(
    () =>
      data.members.filter(
        (member) =>
          `${member.name} ${member.username} ${member.roles.join(' ')}`
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          (role === 'All job roles' || member.roles.includes(role)),
      ),
    [data.members, query, role],
  )
  const selected = visible.find((member) => member.id === selectedId) ?? visible[0]
  const managerCount = data.members.filter((member) =>
    member.roles.includes('BranchManager'),
  ).length
  const staffCount = data.members.filter((member) => member.roles.includes('BranchStaff')).length
  return (
    <PageFrame
      workspace={data}
      title="Staff Details"
      subtitle="View active branch team memberships and authorized account details."
      tag={data.member.name}
    >
      <div className="bp-stats bp-stats--four">
        <StatCard
          label="TOTAL MEMBERS"
          value={String(data.members.length)}
          caption="Active branch memberships"
        />
        <StatCard
          label="BRANCH MANAGERS"
          value={String(managerCount)}
          caption="Role from Identity"
        />
        <StatCard label="BRANCH STAFF" value={String(staffCount)} caption="Role from Identity" />
        <StatCard
          label="OPEN TASKS"
          value={String(
            data.entries.filter((entry) => entry.kind === 'Task' && entry.status !== 'Completed')
              .length,
          )}
          caption="Assigned branch work"
        />
      </div>
      <div className="bp-staff-layout">
        <Panel title="Branch staff directory" subtitle="Find active users assigned to this branch.">
          <div className="bp-toolbar">
            <input
              placeholder="Search by name, username or role..."
              aria-label="Search staff"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <select
              aria-label="Job role"
              value={role}
              onChange={(event) => setRole(event.target.value)}
            >
              <option>All job roles</option>
              {roles.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              aria-label="Staff status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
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
            {visible.map((member) => (
              <button
                key={member.id}
                className={`bp-staff-row ${selected?.id === member.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setSelectedId(member.id)
                  setTask('')
                }}
              >
                <span className="bp-avatar">
                  {member.name
                    .split(' ')
                    .map((word) => word[0])
                    .slice(0, 2)
                    .join('')}
                </span>
                <span>
                  <b>{member.name}</b>
                  <small>{member.username}</small>
                </span>
                <span>{member.roles.join(', ')}</span>
                <span className="bp-status bp-status--approved">Active</span>
              </button>
            ))}
          </div>
          {!visible.length && <p>No active members match this search.</p>}
        </Panel>
        <Panel
          title="Employee profile"
          action={selected && <span className="bp-status bp-status--approved">Active</span>}
        >
          {selected ? (
            <>
              <div className="bp-employee-hero">
                <span className="bp-avatar bp-avatar-large">
                  {selected.name
                    .split(' ')
                    .map((word) => word[0])
                    .slice(0, 2)
                    .join('')}
                </span>
                <h3>{selected.name}</h3>
                <small>
                  {selected.roles.join(', ')} · {selected.username}
                </small>
              </div>
              <h4 className="bp-section-eyebrow">PERSONAL INFORMATION</h4>
              {[
                ['Full name', selected.name],
                ['Age', 'Unavailable'],
                ['National identity number', 'Unavailable'],
                ['Home address', 'Unavailable'],
              ].map(([label, value]) => (
                <div className="bp-detail" key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
              <h4 className="bp-section-eyebrow">CONTACT INFORMATION</h4>
              {[
                ['Phone', 'Unavailable'],
                ['Email', 'Unavailable'],
              ].map(([label, value]) => (
                <div className="bp-detail" key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
              <h4 className="bp-section-eyebrow">EMPLOYMENT INFORMATION</h4>
              {[
                ['Job role', selected.roles.join(', ')],
                ['Employment type', 'Unavailable'],
                ['Joined on', 'Unavailable'],
                ['Experience', 'Unavailable'],
                ['Monthly salary', 'Unavailable'],
                ['Branch', `${data.member.name} · ${data.member.code}`],
              ].map(([label, value]) => (
                <div className="bp-detail" key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
            </>
          ) : (
            <p>Select a branch member to view their directory record.</p>
          )}
        </Panel>
      </div>
      {selected && (
        <Panel title="Assigned tasks" subtitle={selected.name}>
          {data.entries
            .filter((entry) => entry.kind === 'Task' && entry.recipientId === selected.id)
            .map((entry) => (
              <div className="bm-activity-row" key={entry.id}>
                <span>{entry.note}</span>
                <b>{entry.status}</b>
              </div>
            ))}
          {!data.entries.some(
            (entry) => entry.kind === 'Task' && entry.recipientId === selected.id,
          ) && <p>No assigned tasks.</p>}
          {selected.id !== actor && selected.roles.includes('BranchStaff') && (
            <form
              className="bm-operation-form"
              onSubmit={async (e) => {
                e.preventDefault()
                if (
                  task.trim() &&
                  (await save('entries', 'POST', {
                    kind: 'Task',
                    recipientId: selected.id,
                    note: task.trim(),
                    quantity: 0,
                    skuId: null,
                  }))
                )
                  setTask('')
              }}
            >
              <label>
                Task for {selected.name}
                <input
                  required
                  maxLength={1000}
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                />
              </label>
              <button className="bp-primary" disabled={!task.trim()}>
                Assign task
              </button>
            </form>
          )}
        </Panel>
      )}
      <p className="bp-info">
        Staff information is confidential. This view displays only active branch membership and
        Identity role data. Personal contacts, salary, schedule, and employment history are not
        present in the authorized API contract.
      </p>
    </PageFrame>
  )
}
