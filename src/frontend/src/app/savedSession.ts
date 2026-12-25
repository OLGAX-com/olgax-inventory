import { realAuthService } from '../services/api/authService.ts'
import { AuthServiceError, type Session } from '../services/auth.ts'

type SavedArea = { key: string; roles: string[]; endpoint: string }
type SavedUser = { key: string; username: string; endpoint: string }
type RestoreResult = { session?: Session; notice?: string; expired?: boolean }

const restoreFailed = 'Unable to restore your session right now. Please sign in again.'

// A browser tab stores only the username. The short-lived credential stays in an HttpOnly cookie.
const adminArea: SavedArea = {
  key: 'aurevix-admin-user',
  roles: ['Admin'],
  endpoint: '/api/auth/admin-session',
}
const savedAreas: SavedArea[] = [
  adminArea,
  {
    key: 'aurevix-branch-user',
    roles: ['BranchManager', 'BranchStaff'],
    endpoint: '/api/auth/branch-session',
  },
  {
    key: 'aurevix-warehouse-user',
    roles: ['WarehouseManager', 'WarehouseStaff'],
    endpoint: '/api/auth/warehouse-session',
  },
  { key: 'aurevix-supplier-user', roles: ['Supplier'], endpoint: '/api/auth/supplier-session' },
  {
    key: 'aurevix-purchasing-user',
    roles: ['PurchasingManager'],
    endpoint: '/api/auth/purchasing-session',
  },
]

function areaFor(session: Session): SavedArea | undefined {
  if (session.mode !== 'real' || session.setupStep) return undefined
  const { roles } = session.user
  if (roles.includes('Admin')) return adminArea
  return roles.length === 1 ? savedAreas.find((area) => area.roles.includes(roles[0])) : undefined
}

function storeUsername(selected: SavedArea | undefined, username: string) {
  try {
    for (const area of savedAreas) {
      if (area === selected) sessionStorage.setItem(area.key, username)
      else sessionStorage.removeItem(area.key)
    }
  } catch {
    // The browser can block storage. Login still works, but a page reload signs the user out.
  }
}

export function rememberUser(session: Session) {
  storeUsername(areaFor(session), session.user.username)
}

export function forgetUser() {
  storeUsername(undefined, '')
}

export function readSavedUser(): SavedUser | null {
  try {
    for (const { key, endpoint } of savedAreas) {
      const username = sessionStorage.getItem(key)
      if (username) return { key, username, endpoint }
    }
  } catch {
    // Without storage there is no saved user.
  }
  return null
}

async function restoreAdmin(username: string, signal: AbortSignal): Promise<RestoreResult> {
  try {
    const session = await realAuthService.restoreAdminSession(username, signal)
    if (session) return { session }
    return { expired: true, notice: 'Your Admin session expired. Please sign in again.' }
  } catch (error) {
    const denied = error instanceof AuthServiceError && error.kind !== 'service'
    const notice = error instanceof AuthServiceError ? error.message : restoreFailed
    return denied ? { expired: true, notice } : { notice }
  }
}

/** Asks the API for a new access token after the page was reloaded. */
export async function restoreSavedUser(
  saved: SavedUser,
  signal: AbortSignal,
): Promise<RestoreResult> {
  if (saved.key === adminArea.key) return restoreAdmin(saved.username, signal)
  try {
    const response = await fetch(saved.endpoint, {
      method: 'POST',
      // Another website cannot send this header, so it cannot use the saved cookie.
      headers: { 'X-Aurevix-Restore': '1' },
      signal,
    })
    if (response.status === 401)
      return { expired: true, notice: 'Your session expired. Please sign in again.' }
    if (!response.ok) return { notice: restoreFailed }
    const { accessToken, expiresAtUtc, user } = await response.json()
    // Another tab may have changed the cookie to a different account. That account is not opened here.
    if (!accessToken || user?.username !== saved.username) return {}
    return { session: { mode: 'real', accessToken, expiresAtUtc, user } }
  } catch {
    return { notice: restoreFailed }
  }
}
