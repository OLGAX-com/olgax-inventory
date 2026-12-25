import type { DashboardTheme } from '../../../layouts/DashboardLayout.tsx'
import type { Session } from '../../../services/auth.ts'
import { demoSettings } from '../data/mocks/settingsData.ts'
import type { AccountSettingsData, AdminSettingsService } from '../types/settingsTypes.ts'
import { throwIfInvalid } from '../utils/fieldErrors.ts'
import {
  passwordUnavailableMessage,
  validateRealProfile,
  validateSettings,
} from '../utils/settings.ts'
import { createAdminApi, requireAdmin } from './adminApi.ts'

type ProfileReply = { fullName: string; username: string; email: string; phoneNumber: string }
const settingsPath = '/api/admin/account-settings'

function isProfile(value: unknown): value is ProfileReply {
  if (!value || typeof value !== 'object') return false
  const reply = value as Record<string, unknown>
  return ['fullName', 'username', 'email', 'phoneNumber'].every(
    (field) => typeof reply[field] === 'string',
  )
}

function createDemoSettings(initialTheme: DashboardTheme): Omit<AdminSettingsService, 'mode'> {
  let saved: AccountSettingsData = { ...structuredClone(demoSettings), appearance: initialTheme }
  return {
    async getSettings() {
      return structuredClone(saved)
    },
    async saveSettings(input) {
      throwIfInvalid(validateSettings(input))
      saved = {
        profile: {
          fullName: input.profile.fullName.trim(),
          email: input.profile.email.trim(),
          phone: input.profile.phone.trim(),
        },
        notifications: { ...input.notifications },
        appearance: input.appearance,
      }
      return structuredClone(saved)
    },
    async changePassword() {
      throw new Error(passwordUnavailableMessage)
    },
  }
}

function createRealSettings(
  session: Session,
  initialTheme: DashboardTheme,
): Omit<AdminSettingsService, 'mode'> {
  const api = createAdminApi(session, {
    name: 'Account Settings',
    failure: 'Account Settings could not be loaded. Try again.',
  })
  return {
    async getSettings() {
      const profile = await api<unknown>(settingsPath)
      if (!isProfile(profile)) throw new Error('The account profile response was invalid.')
      return {
        profile: {
          fullName: profile.fullName,
          username: profile.username,
          email: profile.email,
          phone: profile.phoneNumber,
        },
        // The API stores no notification preferences, so the page shows them as switched off.
        notifications: { lowStock: false, purchaseOrders: false, userRoles: false, email: false },
        appearance: initialTheme,
      }
    },
    async saveSettings(input) {
      throwIfInvalid(validateRealProfile(input.profile))
      const fullName = input.profile.fullName.trim()
      const phone = input.profile.phone.trim()
      await api(`${settingsPath}/profile`, {
        method: 'PUT',
        body: { fullName, phoneNumber: phone },
        failure: 'The profile could not be saved. Try again.',
      })
      return { ...input, profile: { ...input.profile, fullName, phone } }
    },
    async changePassword(currentPassword, newPassword) {
      await api('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
        failure: 'The password could not be changed. Try again later.',
      })
    },
  }
}

export function createAdminSettingsService(
  session: Session,
  initialTheme: DashboardTheme,
): AdminSettingsService {
  const service =
    session.mode === 'demo'
      ? createDemoSettings(initialTheme)
      : createRealSettings(session, initialTheme)
  const guard = () => requireAdmin(session, 'Account Settings')
  return {
    mode: session.mode,
    async getSettings() {
      guard()
      return service.getSettings()
    },
    async saveSettings(input) {
      guard()
      return service.saveSettings(input)
    },
    async changePassword(currentPassword, newPassword) {
      guard()
      return service.changePassword(currentPassword, newPassword)
    },
  }
}
