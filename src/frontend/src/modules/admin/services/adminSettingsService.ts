import type { Session } from '../../../services/auth.ts'
import type { DashboardTheme } from '../../../layouts/DashboardLayout.tsx'
import type { AccountSettingsData, AdminSettingsService } from '../types/settingsTypes.ts'
import { demoSettings } from '../data/mocks/settingsData.ts'
import {
  passwordUnavailableMessage,
  SettingsValidationError,
  validateRealProfile,
  validateSettings,
} from '../utils/settings.ts'
import { AuthServiceError, type RealSession } from '../../../services/auth.ts'

type ProfileReply = { fullName: string; username: string; email: string; phoneNumber: string }

async function realProfile(session: RealSession): Promise<ProfileReply> {
  let response: Response
  try {
    response = await fetch('/api/admin/account-settings', {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    })
  } catch {
    throw new Error(
      'Account Settings could not reach the service. Retry when the connection is available.',
    )
  }
  if (response.status === 401)
    throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
  if (response.status === 403)
    throw new AuthServiceError('Current Admin access is required.', 'authorization')
  if (!response.ok) throw new Error('Account Settings could not be loaded. Retry.')
  const data: unknown = await response.json().catch(() => null)
  if (
    !data ||
    typeof data !== 'object' ||
    !('fullName' in data) ||
    !('email' in data) ||
    !('phoneNumber' in data) ||
    typeof data.fullName !== 'string' ||
    typeof data.email !== 'string' ||
    typeof data.phoneNumber !== 'string'
  )
    throw new Error('The account profile response was invalid.')
  return {
    fullName: data.fullName,
    username: 'username' in data && typeof data.username === 'string' ? data.username : '',
    email: data.email,
    phoneNumber: data.phoneNumber,
  }
}

async function sendPasswordChange(
  session: RealSession,
  currentPassword: string,
  newPassword: string,
) {
  let response: Response
  try {
    response = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    })
  } catch {
    throw new Error(
      'Password could not be changed because the service is unavailable. Retry later.',
    )
  }
  if (response.status === 401)
    throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
  if (response.status === 400) {
    const body: unknown = await response.json().catch(() => null)
    const message =
      body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
        ? body.message
        : 'The password could not be changed. Check the current password and new password requirements.'
    throw new Error(message)
  }
  if (!response.ok) throw new Error('Password could not be changed. Retry later.')
}

export function createAdminSettingsService(
  session: Session,
  initialTheme: DashboardTheme,
): AdminSettingsService {
  let saved: AccountSettingsData | null = null
  const authorize = () => {
    if (!session.user.roles.includes('Admin'))
      throw new Error('Admin access is required for Account Settings.')
  }
  const demoOnly = () => {
    authorize()
    if (session.mode !== 'demo')
      throw new Error('Account Settings persistence is unavailable. No demo fallback in REAL mode.')
  }
  return {
    mode: session.mode,
    async getSettings() {
      if (session.mode === 'real') {
        authorize()
        const profile = await realProfile(session)
        return {
          profile: {
            fullName: profile.fullName,
            username: profile.username,
            email: profile.email,
            phone: profile.phoneNumber,
          },
          notifications: { lowStock: false, purchaseOrders: false, userRoles: false, email: false },
          appearance: initialTheme,
        }
      }
      demoOnly()
      saved ??= { ...structuredClone(demoSettings), appearance: initialTheme }
      return structuredClone(saved)
    },
    async saveSettings(input) {
      if (session.mode === 'real') {
        authorize()
        const errors = validateRealProfile(input.profile)
        if (Object.keys(errors).length) throw new SettingsValidationError(errors)
        let response: Response
        try {
          response = await fetch('/api/admin/account-settings/profile', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.accessToken}`,
            },
            body: JSON.stringify({
              fullName: input.profile.fullName.trim(),
              phoneNumber: input.profile.phone.trim(),
            }),
          })
        } catch {
          throw new Error('Profile could not be saved because the service is unavailable. Retry.')
        }
        if (response.status === 401)
          throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
        if (response.status === 403)
          throw new AuthServiceError('Current Admin access is required.', 'authorization')
        if (response.status === 409)
          throw new Error('This profile changed in another request. Reload and try again.')
        if (response.status === 400) {
          const body: unknown = await response.json().catch(() => null)
          throw new Error(
            body &&
              typeof body === 'object' &&
              'message' in body &&
              typeof body.message === 'string'
              ? body.message
              : 'Check the submitted profile values.',
          )
        }
        if (!response.ok) throw new Error('Profile could not be saved. Retry.')
        return {
          ...input,
          profile: {
            fullName: input.profile.fullName.trim(),
            email: input.profile.email,
            phone: input.profile.phone.trim(),
          },
        }
      }
      demoOnly()
      const errors = validateSettings(input)
      if (Object.keys(errors).length) throw new SettingsValidationError(errors)
      saved = {
        profile: {
          fullName: input.profile.fullName.trim(),
          email: input.profile.email.trim(),
          phone: input.profile.phone.trim(),
        },
        notifications: {
          lowStock: input.notifications.lowStock,
          purchaseOrders: input.notifications.purchaseOrders,
          userRoles: input.notifications.userRoles,
          email: input.notifications.email,
        },
        appearance: input.appearance,
      }
      return structuredClone(saved)
    },
    async changePassword(currentPassword, newPassword) {
      authorize()
      if (session.mode === 'demo') throw new Error(passwordUnavailableMessage)
      await sendPasswordChange(session, currentPassword, newPassword)
    },
  }
}
