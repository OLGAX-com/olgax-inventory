import type { Session } from '../../../services/auth.ts'
import type { DashboardTheme } from '../../../layouts/DashboardLayout.tsx'
import type { AccountSettingsData, AdminSettingsService } from '../settingsTypes.ts'
import { demoSettings } from '../mocks/settingsData.ts'
import { passwordUnavailableMessage, SettingsValidationError, validateSettings } from '../utils/settings.ts'

export function createAdminSettingsService(session: Session, initialTheme: DashboardTheme): AdminSettingsService {
  let saved: AccountSettingsData | null = null
  const authorize = () => { if (!session.user.roles.includes('Admin')) throw new Error('Admin access is required for Account Settings.') }
  const demoOnly = () => {
    authorize()
    if (session.mode !== 'demo') throw new Error('Account Settings persistence is unavailable. No demo fallback in REAL mode.')
  }
  return {
    async getSettings() {
      demoOnly()
      saved ??= { ...structuredClone(demoSettings), appearance: initialTheme }
      return structuredClone(saved)
    },
    async saveSettings(input) {
      demoOnly()
      const errors = validateSettings(input)
      if (Object.keys(errors).length) throw new SettingsValidationError(errors)
      saved = { profile: { fullName: input.profile.fullName.trim(), email: input.profile.email.trim(), phone: input.profile.phone.trim() },
        notifications: { lowStock: input.notifications.lowStock, purchaseOrders: input.notifications.purchaseOrders, userRoles: input.notifications.userRoles, email: input.notifications.email }, appearance: input.appearance }
      return structuredClone(saved)
    },
    async requestPasswordChange() { authorize(); throw new Error(passwordUnavailableMessage) },
  }
}
