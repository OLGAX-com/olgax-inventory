import type { Theme } from '../types/types.ts'

export type DemoAccount = {
  firstName: string
  middleName: string
  lastName: string
  displayName: string
  dateOfBirth: string
  nationalId: string
  gender: string
  homeTown: string
  email: string
  mobile: string
  address: string
  city: string
  province: string
  username: string
  photo: string
  theme: Theme
}
export type AccountErrors = Partial<Record<keyof DemoAccount, string>>
export const provinces = [
  'Central',
  'Eastern',
  'North Central',
  'Northern',
  'North Western',
  'Sabaragamuwa',
  'Southern',
  'Uva',
  'Western',
]
export const genders = ['Female', 'Male', 'Non-binary', 'Prefer not to say']
// Fictional presentation data only. This is independent of the shared login identity.
export function initialAccount(username: string, theme: Theme): DemoAccount {
  return {
    firstName: 'Dinuki',
    middleName: '',
    lastName: 'Perera',
    displayName: 'Dinuki Perera',
    dateOfBirth: '',
    nationalId: '',
    gender: '',
    homeTown: '',
    email: 'purchasing@example.com',
    mobile: '',
    address: '',
    city: '',
    province: '',
    username,
    photo: '',
    theme,
  }
}
export function ageFromBirth(date: string, now = new Date()): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return ''
  const birth = new Date(date + 'T00:00:00Z')
  if (!Number.isFinite(birth.getTime()) || birth.toISOString().slice(0, 10) !== date || birth > now)
    return ''
  const age =
    now.getUTCFullYear() -
    birth.getUTCFullYear() -
    (now.getUTCMonth() < birth.getUTCMonth() ||
    (now.getUTCMonth() === birth.getUTCMonth() && now.getUTCDate() < birth.getUTCDate())
      ? 1
      : 0)
  return String(age)
}
export function validateAccount(value: DemoAccount, page: 'profile' | 'settings'): AccountErrors {
  const errors: AccountErrors = {}
  for (const key of (page === 'profile'
    ? ['firstName', 'lastName', 'email', 'mobile']
    : ['displayName', 'username', 'email']) as (keyof DemoAccount)[]) {
    if (!value[key].trim()) errors[key] = 'This field is required.'
  }
  if (value.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email))
    errors.email = 'Enter a valid email address.'
  if (page === 'profile' && value.mobile && !/^(?:0|\+94)[\d\s-]{8,14}$/.test(value.mobile))
    errors.mobile = 'Enter a Sri Lankan number starting with 0 or +94.'
  if (
    page === 'profile' &&
    value.dateOfBirth &&
    (!ageFromBirth(value.dateOfBirth) || Number(ageFromBirth(value.dateOfBirth)) > 130)
  )
    errors.dateOfBirth = 'Choose a valid past date of birth.'
  if (page === 'settings' && !/^[a-zA-Z0-9._-]{3,80}$/.test(value.username))
    errors.username = 'Use 3–80 letters, numbers, dots, underscores or hyphens.'
  return errors
}
export function passwordPreviewErrors(
  current: string,
  next: string,
  confirmation: string,
): string[] {
  const errors: string[] = []
  if (!current) errors.push('Enter a fictional current password for this preview.')
  if (
    next.length < 8 ||
    !/[A-Z]/.test(next) ||
    !/[a-z]/.test(next) ||
    !/\d/.test(next) ||
    !/[^a-zA-Z0-9\s]/.test(next)
  )
    errors.push(
      'Use at least 8 characters, uppercase, lowercase, a number and a special character.',
    )
  if (next === current && next) errors.push('Choose a different preview password.')
  if (confirmation !== next) errors.push('The new passwords do not match.')
  return errors
}
