import type { ReactNode } from 'react'
import type { SharedSettingField, SharedSettingsAdapter } from './types'
import type { PersistedTheme } from './usePersistedTheme'
import type { useSharedSettings } from './useSharedSettings'

export type SettingsProps = {
  theme: PersistedTheme
  onThemeChange: (theme: PersistedTheme) => void | Promise<void>
  changePassword: (current: string, next: string) => Promise<void>
  saveName?: (name: string, extra: Record<string, string>) => Promise<void>
  extraFields?: SharedSettingField[]
  notifications?: SharedSettingsAdapter['notifications']
  preferences?: ReactNode
}

// All Real Mode portals supply operations, never a target user, role label, or email.
export function createSettingsAdapter({ theme, onThemeChange, saveName, changePassword,
  extraFields, notifications, preferences }: SettingsProps, { account, accountError, retry, saved }: ReturnType<typeof useSharedSettings>): SharedSettingsAdapter {
  return {
    accountState: account === undefined ? 'loading' : account === null ? 'error' : undefined,
    accountError,
    onRetry: retry,
    account: account ? [
      { key: 'fullName', label: 'Full name', value: account.fullName, required: true, readOnly: !saveName },
      { key: 'username', label: 'Username', value: account.username, readOnly: true },
      { key: 'email', label: 'Email address', value: account.email, type: 'email', readOnly: true },
      { key: 'role', label: 'Account role', value: account.roles.map(role =>
        role.replace(/([a-z])([A-Z])/g, '$1 $2')).join(', '), readOnly: true },
    ] : [],
    registeredEmail: account?.email,
    extraFields,
    onSaveAccount: saveName && account ? async values => {
      const name = values.fullName.trim()
      if (!name || name.length > 120) throw new Error('Enter a full name of up to 120 characters.')
      const extra = Object.fromEntries((extraFields ?? []).map(field => [field.key, values[field.key]]))
      await saveName(name, extra)
      saved(name)
    } : undefined,
    accountDescription: saveName
      ? 'You can update your full name here. Manage your email in Email & Security.'
      : 'Contact Administration to update your name. Manage your email in Email & Security.',
    theme: { value: theme, options: ['light', 'dark'], supported: true,
      onChange: value => onThemeChange(value === 'dark' ? 'dark' : 'light') },
    password: { supported: true, signsOut: true, changePassword },
    notifications,
    preferences,
  }
}
