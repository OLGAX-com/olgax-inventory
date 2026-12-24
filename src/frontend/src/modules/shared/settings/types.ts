import type { ReactNode } from 'react'

export type SharedSettingField = { key: string; label: string; value: string; type?: 'text' | 'email' | 'tel'; readOnly?: boolean; required?: boolean; error?: string; options?: { value: string; label: string }[] }
export type SharedNotificationPreference = { key: string; label: string; description?: string; enabled?: boolean; supported: boolean }
export type SharedPasswordRule = { id: string; label: string; test: (value: string) => boolean }
export type SharedPasswordStrength = { score: number; label: string }
export type SharedPasswordAdapter = {
  supported: boolean
  unavailableMessage?: string
  changePassword?: (currentPassword: string, newPassword: string) => Promise<void>
  validate?: (currentPassword: string, newPassword: string, confirmation: string) => string | undefined
  rules?: readonly SharedPasswordRule[]
  strength?: (value: string) => SharedPasswordStrength
  signsOut?: boolean
}
export type SharedSettingsAdapter = {
  account: SharedSettingField[]
  extraFields?: SharedSettingField[]
  accountState?: 'loading' | 'error'
  accountError?: string
  registeredEmail?: string
  preferences?: ReactNode
  theme?: { value: string; options: string[]; onChange?: (theme: string) => void | Promise<void>; supported: boolean }
  notifications?: { items: SharedNotificationPreference[]; onChange?: (key: string, enabled: boolean) => void | Promise<void> }
  password?: SharedPasswordAdapter
  onSaveAccount?: (values: Record<string, string>) => Promise<void> | void
  onChangeAccount?: (values: Record<string, string>) => void
  onCancel?: () => void
  cancelLabel?: string
  saveDisabled?: boolean
  dirtyMessage?: string
  accountTitle?: string
  accountDescription?: string
  extension?: ReactNode
  state?: 'loading' | 'error' | 'ready' | 'unavailable'
  message?: string
  onRetry?: () => void
}
export type EmailVerificationStatus = {
  maskedEmail: string | null
  emailConfirmed: boolean
  codePending: boolean
  resendCooldownSeconds: number
  emailRegistered: boolean
  verifiedEmail: string | null
}

export type EmailVerificationAdapter = {
  accountId: string
  status: (signal: AbortSignal) => Promise<EmailVerificationStatus>
  send: (email?: string) => Promise<{ maskedEmail: string; resendCooldownSeconds: number }>
  verify: (code: string, email?: string) => Promise<EmailVerificationStatus>
}
