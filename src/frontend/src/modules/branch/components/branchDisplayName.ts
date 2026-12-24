/** Presentation alias only; never use it for location lookup or authorization. */
export function branchDisplayName(name: string): string {
  return name.trim().toLowerCase() === 'moratuwa test branch' ? 'Moratuwa Branch' : name
}
