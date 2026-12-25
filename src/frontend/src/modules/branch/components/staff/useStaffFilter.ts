import { useState } from 'react'
import { matchesSearch } from '../../../../utils/search'

export type DirectoryMember = {
  id: string
  name: string
  initials: string
  /** Small text under the name. */
  caption: string
  roles: string[]
}

export const allRoles = 'All job roles'

/** The search text and job role of the staff list, with the members that match both. */
export function useStaffFilter(members: DirectoryMember[]) {
  const [query, setQuery] = useState('')
  const [role, setRole] = useState(allRoles)
  const visible = members.filter(
    (member) =>
      matchesSearch(query, [`${member.name} ${member.caption} ${member.roles.join(' ')}`]) &&
      (role === allRoles || member.roles.includes(role)),
  )
  const roles = [...new Set(members.flatMap((member) => member.roles))]
  return { query, setQuery, role, setRole, roles, visible }
}
