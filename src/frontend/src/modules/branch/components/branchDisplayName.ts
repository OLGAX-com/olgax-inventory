/** Presentation only. Membership and API requests always use the assigned location. */
export const branchDisplayName = (name: string) =>
  /^moratuwa test branch$/i.test(name.trim()) ? 'Moratuwa Branch' : name
