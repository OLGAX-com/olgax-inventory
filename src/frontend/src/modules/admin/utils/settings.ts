import type {
  AccountSettingsData,
  AppearanceMode,
  PasswordInput,
  SettingsProfile,
} from '../types/settingsTypes.ts'
import { appearanceModes, notificationPreferences } from '../types/settingsTypes.ts'

export const passwordUnavailableMessage =
  'Password changes are unavailable: no authenticated password-change endpoint is integrated. Your current password was not verified and no password was changed.'
export class SettingsValidationError extends Error {
  fields: Record<string, string>
  constructor(fields: Record<string, string>) {
    super('Check the highlighted settings fields.')
    this.fields = fields
  }
}
export function validateRealProfile(profile: Pick<SettingsProfile, 'fullName' | 'phone'>) {
  const errors: Record<string, string> = {}
  if (!profile.fullName.trim() || profile.fullName.trim().length > 120)
    errors.fullName = 'Enter a full name of up to 120 characters.'
  if (
    profile.phone.trim() &&
    (profile.phone.trim().length > 30 ||
      !/^\+?[\d\s().-]+$/.test(profile.phone.trim()) ||
      profile.phone.replace(/\D/g, '').length < 7)
  )
    errors.phone =
      'Enter a phone number with 7 or more digits, using up to 30 characters, or leave it blank.'
  return errors
}
export function validateProfile(profile: SettingsProfile) {
  const errors = validateRealProfile(profile)
  if (profile.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim()))
    errors.email = 'Enter a valid work email.'
  return errors
}
export function validateSettings(input: AccountSettingsData) {
  const errors = validateProfile(input.profile)
  if (!(appearanceModes as readonly string[]).includes(input.appearance))
    errors.appearance = 'Choose Light, Dark or System.'
  if (notificationPreferences.some(({ key }) => typeof input.notifications[key] !== 'boolean'))
    errors.notifications = 'Choose an on/off value for every notification preference.'
  return errors
}
export function settingsDirty(saved: AccountSettingsData, current: AccountSettingsData) {
  return (
    saved.appearance !== current.appearance ||
    (Object.keys(saved.profile) as (keyof SettingsProfile)[]).some(
      (key) => saved.profile[key] !== current.profile[key],
    ) ||
    notificationPreferences.some(
      ({ key }) => saved.notifications[key] !== current.notifications[key],
    )
  )
}
export const resolveAppearance = (appearance: AppearanceMode, systemDark: boolean) =>
  appearance === 'system' ? (systemDark ? 'dark' : 'light') : appearance
export function validatePassword(input: PasswordInput) {
  const errors: Record<string, string> = {}
  if (!input.currentPassword) errors.currentPassword = 'Enter the current password.'
  if (!input.newPassword) errors.newPassword = 'Enter a new password.'
  // Mirrors the existing Identity configuration in Program.cs; verification still requires the backend.
  else if (
    input.newPassword.length < 8 ||
    !/[a-z]/.test(input.newPassword) ||
    !/[A-Z]/.test(input.newPassword) ||
    !/[0-9]/.test(input.newPassword) ||
    !/[^a-zA-Z0-9]/.test(input.newPassword)
  )
    errors.newPassword =
      'Use at least 8 characters with uppercase, lowercase, a number and a symbol.'
  else if (input.newPassword === input.currentPassword)
    errors.newPassword = 'Choose a different new password.'
  if (!input.confirmPassword) errors.confirmPassword = 'Confirm the new password.'
  else if (input.confirmPassword !== input.newPassword)
    errors.confirmPassword = 'The new passwords do not match.'
  return errors
}
