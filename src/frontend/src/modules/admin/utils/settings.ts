import type {
  AccountSettingsData,
  AppearanceMode,
  PasswordInput,
  SettingsProfile,
} from '../types/settingsTypes.ts'
import { appearanceModes, notificationPreferences } from '../types/settingsTypes.ts'
import { passwordRules } from '../../../shared/auth/passwordPolicy.ts'
import { accountLimits, emailPattern, nameLimit } from './adminLimits.ts'
import type { FieldErrors } from './fieldErrors.ts'

/** The API uses the same phone rule for the own profile (AdminAccountSettingsController.cs). */
const profilePhone = { maximumLength: 30, minimumDigits: 7, pattern: /^\+?[\d\s().-]+$/ }

export const passwordUnavailableMessage =
  'Password changes are unavailable: no authenticated password-change endpoint is integrated. Your current password was not verified and no password was changed.'

export function validateRealProfile(profile: Pick<SettingsProfile, 'fullName' | 'phone'>) {
  const errors: FieldErrors = {}
  const fullName = profile.fullName.trim()
  if (!fullName || fullName.length > nameLimit)
    errors.fullName = `Enter a full name of up to ${nameLimit} characters.`
  const phone = profile.phone.trim()
  const { maximumLength, minimumDigits, pattern } = profilePhone
  if (
    phone &&
    (phone.length > maximumLength ||
      !pattern.test(phone) ||
      phone.replace(/\D/g, '').length < minimumDigits)
  )
    errors.phone = `Enter a phone number with ${minimumDigits} or more digits, using up to ${maximumLength} characters, or leave it blank.`
  return errors
}

export function validateProfile(profile: SettingsProfile) {
  const errors = validateRealProfile(profile)
  const email = profile.email.trim()
  if (email.length > accountLimits.email || !emailPattern.test(email))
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

/** The API stores only name and phone, so in Real mode only these two can be unsaved. */
export function settingsDirty(
  saved: AccountSettingsData,
  current: AccountSettingsData,
  { savesOnlyProfile = false } = {},
) {
  const changed = (key: keyof SettingsProfile) => saved.profile[key] !== current.profile[key]
  if (savesOnlyProfile) return changed('fullName') || changed('phone')
  return (
    saved.appearance !== current.appearance ||
    (Object.keys(saved.profile) as (keyof SettingsProfile)[]).some(changed) ||
    notificationPreferences.some(
      ({ key }) => saved.notifications[key] !== current.notifications[key],
    )
  )
}

export const resolveAppearance = (appearance: AppearanceMode, systemDark: boolean) =>
  appearance === 'system' ? (systemDark ? 'dark' : 'light') : appearance

export function validatePassword(input: PasswordInput) {
  const errors: FieldErrors = {}
  if (!input.currentPassword) errors.currentPassword = 'Enter the current password.'
  if (!input.newPassword) errors.newPassword = 'Enter a new password.'
  else if (!passwordRules.every((rule) => rule.test(input.newPassword)))
    errors.newPassword =
      'Use at least 8 characters with uppercase, lowercase, a number and a symbol.'
  else if (input.newPassword === input.currentPassword)
    errors.newPassword = 'Choose a different new password.'
  if (!input.confirmPassword) errors.confirmPassword = 'Confirm the new password.'
  else if (input.confirmPassword !== input.newPassword)
    errors.confirmPassword = 'The new passwords do not match.'
  return errors
}
