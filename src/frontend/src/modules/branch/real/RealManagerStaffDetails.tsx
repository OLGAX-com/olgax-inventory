import { useState } from 'react'
import { EmployeeProfile, StaffDirectory } from '../components/staff/StaffDirectory'
import { useStaffFilter } from '../components/staff/useStaffFilter'
import { PageFrame, Panel, StatCard } from '../components/ui/BranchUI'
import { noteLimit } from '../services/branchRules'
import { initialsOf, staffMembersOf } from '../services/branchViews'
import type { SaveBranchRecord, Workspace } from './branchApi'

type Member = Workspace['members'][number]
const missing = 'Unavailable'

export function RealManagerStaffDetails({
  data,
  save,
  actor,
}: {
  data: Workspace
  actor: string
  save: SaveBranchRecord
}) {
  const [selectedId, setSelectedId] = useState(data.members[0]?.id ?? '')
  const filter = useStaffFilter(
    data.members.map((member) => ({
      ...member,
      initials: initialsOf(member.name),
      caption: member.username,
    })),
  )
  // The profile follows the list: a member that the filter hides is not shown on the right side.
  const selectedRow = filter.visible.find((member) => member.id === selectedId) ?? filter.visible[0]
  const selected = data.members.find((member) => member.id === selectedRow?.id)
  const managers = data.members.filter((member) => member.roles.includes('BranchManager'))
  const openTasks = data.entries.filter(
    (entry) => entry.kind === 'Task' && entry.status !== 'Completed',
  )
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
          value={String(managers.length)}
          caption="Role from Identity"
        />
        <StatCard
          label="BRANCH STAFF"
          value={String(staffMembersOf(data).length)}
          caption="Role from Identity"
        />
        <StatCard
          label="OPEN TASKS"
          value={String(openTasks.length)}
          caption="Assigned branch work"
        />
      </div>
      <div className="bp-staff-layout">
        <StaffDirectory
          subtitle="Find active users assigned to this branch."
          searchHint="Search by name, username or role..."
          filter={filter}
          selectedId={selected?.id ?? ''}
          onSelect={setSelectedId}
          empty="No active members match this search."
        />
        {selected ? (
          <EmployeeProfile
            name={selected.name}
            initials={initialsOf(selected.name)}
            caption={`${selected.roles.join(', ')} · ${selected.username}`}
            sections={profileSections(selected, `${data.member.name} · ${data.member.code}`)}
          />
        ) : (
          <Panel title="Employee profile">
            <p>Select a branch member to view their directory record.</p>
          </Panel>
        )}
      </div>
      {selected && (
        // The key clears a half-written task when another member is selected.
        <AssignedTasks key={selected.id} data={data} member={selected} actor={actor} save={save} />
      )}
      <p className="bp-info">
        Staff information is confidential. This view displays only active branch membership and
        Identity role data. Personal contacts, salary, schedule, and employment history are not
        present in the authorized API contract.
      </p>
    </PageFrame>
  )
}

/** The branch API does not return personal or salary data of other members. */
const profileSections = (member: Member, branch: string) => [
  {
    title: 'PERSONAL INFORMATION',
    details: [
      ['Full name', member.name],
      ['Age', missing],
      ['National identity number', missing],
      ['Home address', missing],
    ] as [string, string][],
  },
  {
    title: 'CONTACT INFORMATION',
    details: [
      ['Phone', missing],
      ['Email', missing],
    ] as [string, string][],
  },
  {
    title: 'EMPLOYMENT INFORMATION',
    details: [
      ['Job role', member.roles.join(', ')],
      ['Employment type', missing],
      ['Joined on', missing],
      ['Experience', missing],
      ['Monthly salary', missing],
      ['Branch', branch],
    ] as [string, string][],
  },
]

function AssignedTasks({
  data,
  member,
  actor,
  save,
}: {
  data: Workspace
  member: Member
  actor: string
  save: SaveBranchRecord
}) {
  const [task, setTask] = useState('')
  const tasks = data.entries.filter(
    (entry) => entry.kind === 'Task' && entry.recipientId === member.id,
  )
  const canAssign = member.id !== actor && member.roles.includes('BranchStaff')
  return (
    <Panel title="Assigned tasks" subtitle={member.name}>
      {tasks.map((entry) => (
        <div className="bm-activity-row" key={entry.id}>
          <span>{entry.note}</span>
          <b>{entry.status}</b>
        </div>
      ))}
      {!tasks.length && <p>No assigned tasks.</p>}
      {canAssign && (
        <form
          className="bm-operation-form"
          onSubmit={async (event) => {
            event.preventDefault()
            if (!task.trim()) return
            const saved = await save('entries', 'POST', {
              kind: 'Task',
              recipientId: member.id,
              note: task.trim(),
              quantity: 0,
              skuId: null,
            })
            if (saved) setTask('')
          }}
        >
          <label>
            Task for {member.name}
            <input
              required
              maxLength={noteLimit}
              value={task}
              onChange={(event) => setTask(event.target.value)}
            />
          </label>
          <button className="bp-primary" disabled={!task.trim()}>
            Assign task
          </button>
        </form>
      )}
    </Panel>
  )
}
