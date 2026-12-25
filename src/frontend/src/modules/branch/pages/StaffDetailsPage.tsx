import { useState } from 'react'
import { EmployeeProfile, StaffDirectory } from '../components/staff/StaffDirectory'
import { useStaffFilter } from '../components/staff/useStaffFilter'
import { PageFrame, StatCard } from '../components/ui/BranchUI'
import { staffMembers } from '../data/portalData'

const directory = staffMembers.map((staff) => ({
  id: staff.id,
  name: staff.name,
  initials: staff.initials,
  caption: `${staff.id} · ${staff.type}`,
  roles: [staff.role],
}))

export function StaffDetailsPage() {
  const [selectedId, setSelectedId] = useState(staffMembers[0].id)
  const filter = useStaffFilter(directory)
  const staff = staffMembers.find((member) => member.id === selectedId) ?? staffMembers[0]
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
        <StaffDirectory
          subtitle="Find employees and review their profiles."
          searchHint="Search by name, role or staff ID..."
          filter={filter}
          selectedId={selectedId}
          onSelect={setSelectedId}
          empty="No staff match your search."
          countText={(count) => `Showing all ${count} staff members · Sample employee records`}
        />
        <EmployeeProfile
          name={staff.name}
          initials={staff.initials}
          caption={`${staff.role} · ${staff.id}`}
          sections={[
            {
              title: 'PERSONAL INFORMATION',
              details: [
                ['Full name', staff.name],
                ['Age', staff.age],
                ['NIC / National ID', staff.nic],
                ['Home address', staff.address],
              ],
            },
            {
              title: 'CONTACT INFORMATION',
              details: [
                ['Phone', staff.phone],
                ['Email', staff.email],
              ],
            },
            {
              title: 'EMPLOYMENT INFORMATION',
              details: [
                ['Job role', staff.role],
                ['Employment type', staff.type],
                ['Joined on', staff.joined],
                ['Experience', staff.experience],
                ['Monthly salary', staff.salary],
                ['Branch', 'Moratuwa · BR_001'],
              ],
            },
          ]}
        />
      </div>
      <p className="bp-info">
        ▣ Staff information is confidential. Only authorized branch managers should view salary and
        personal contact details. The records shown here are sample data.
      </p>
    </PageFrame>
  )
}
