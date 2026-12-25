import type { SettingsDraft } from '../../types/settingsTypes.ts'

// Public, fictional Figma profile. Never used for login, JWT claims or Identity.
export const demoSettings: SettingsDraft = {
  profile: {
    fullName: 'Demo Administrator',
    email: 'admin@example.test',
    phone: '',
    username: 'admin.demo',
  },
  notifications: { lowStock: true, purchaseOrders: true, userRoles: true, email: false },
}
