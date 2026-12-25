import { Fragment } from 'react'
import { Detail, Panel } from '../ui/BranchUI'
import { allRoles, type useStaffFilter } from './useStaffFilter'

export type ProfileSection = { title: string; details: [label: string, value: string][] }

export function StaffDirectory({
  subtitle,
  searchHint,
  filter,
  selectedId,
  onSelect,
  empty,
  countText,
}: {
  subtitle: string
  searchHint: string
  filter: ReturnType<typeof useStaffFilter>
  selectedId: string
  onSelect: (id: string) => void
  empty: string
  countText?: (count: number) => string
}) {
  return (
    <Panel title="Branch staff directory" subtitle={subtitle}>
      <div className="bp-toolbar">
        <input
          placeholder={searchHint}
          aria-label="Search staff"
          value={filter.query}
          onChange={(event) => filter.setQuery(event.target.value)}
        />
        <select
          aria-label="Job role"
          value={filter.role}
          onChange={(event) => filter.setRole(event.target.value)}
        >
          <option>{allRoles}</option>
          {filter.roles.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        {/* The branch data contains only active members, so both choices show the same list. */}
        <select aria-label="Staff status">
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
        {filter.visible.map((member) => (
          <button
            key={member.id}
            className={`bp-staff-row ${selectedId === member.id ? 'is-selected' : ''}`}
            onClick={() => onSelect(member.id)}
          >
            <span className="bp-avatar">{member.initials}</span>
            <span>
              <b>{member.name}</b>
              <small>{member.caption}</small>
            </span>
            <span>{member.roles.join(', ')}</span>
            <span className="bp-status bp-status--approved">Active</span>
          </button>
        ))}
        {!filter.visible.length && <p>{empty}</p>}
      </div>
      {countText && <p className="bp-muted">{countText(filter.visible.length)}</p>}
    </Panel>
  )
}

export function EmployeeProfile({
  name,
  initials,
  caption,
  sections,
}: {
  name: string
  initials: string
  caption: string
  sections: ProfileSection[]
}) {
  return (
    <Panel
      title="Employee profile"
      action={<span className="bp-status bp-status--approved">Active</span>}
    >
      <div className="bp-employee-hero">
        <span className="bp-avatar bp-avatar-large">{initials}</span>
        <h3>{name}</h3>
        <small>{caption}</small>
      </div>
      {sections.map((section) => (
        <Fragment key={section.title}>
          <h4 className="bp-section-eyebrow">{section.title}</h4>
          {section.details.map(([label, value]) => (
            <Detail key={label} label={label} value={value} />
          ))}
        </Fragment>
      ))}
    </Panel>
  )
}
