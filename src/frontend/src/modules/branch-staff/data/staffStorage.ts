/** Demo records are kept separately for every demo username. */
export const staffStorageKey = (username: string, name: string) =>
  `aurevix-branch-staff-v1-${username}-${name}`

/** Notifications must start fresh at every sign-in. Older versions also kept them in local storage. */
export function clearStaffNotifications(username: string) {
  for (const name of ['notifications', 'notifications-read'])
    for (const storage of ['sessionStorage', 'localStorage'] as const)
      try {
        window[storage].removeItem(staffStorageKey(username, name))
      } catch {
        /* Storage is optional in Demo mode. */
      }
}
