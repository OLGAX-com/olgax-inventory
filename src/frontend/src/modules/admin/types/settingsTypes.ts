export const appearanceModes = ['light', 'dark', 'system'] as const
export type AppearanceMode = (typeof appearanceModes)[number]
export type SettingsProfile = { fullName: string; email: string; phone: string; username?: string }
export const notificationPreferences = [
  { key: 'lowStock', label: 'Low Stock Alerts', description: 'Critical inventory alerts' },
  {
    key: 'purchaseOrders',
    label: 'Purchase Order Updates',
    description: 'Pending purchase order activity',
  },
  {
    key: 'userRoles',
    label: 'User & Role Changes',
    description: 'Important access and security updates',
  },
  { key: 'email', label: 'Email Notifications', description: 'Also send alerts by email' },
] as const
export type NotificationKey = (typeof notificationPreferences)[number]['key']
export type SettingsDraft = {
  profile: SettingsProfile
  notifications: Record<NotificationKey, boolean>
}
export type AccountSettingsData = SettingsDraft & { appearance: AppearanceMode }
export type PasswordInput = {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}
export interface AdminSettingsService {
  mode: 'demo' | 'real'
  getSettings(): Promise<AccountSettingsData>
  saveSettings(input: AccountSettingsData): Promise<AccountSettingsData>
  changePassword(currentPassword: string, newPassword: string): Promise<void>
}
