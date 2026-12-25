import type { SharedPasswordRule } from './types'

export const identityPasswordRules: readonly SharedPasswordRule[] = [
  { id: 'length', label: 'At least 8 characters', test: (value) => value.length >= 8 },
  { id: 'upper', label: 'An uppercase letter', test: (value) => /[A-Z]/.test(value) },
  { id: 'lower', label: 'A lowercase letter', test: (value) => /[a-z]/.test(value) },
  { id: 'digit', label: 'A number', test: (value) => /[0-9]/.test(value) },
  { id: 'symbol', label: 'A special character', test: (value) => /[^\w]/.test(value) },
]

export function validatePasswordChange(
  current: string,
  next: string,
  confirmation: string,
  rules: readonly SharedPasswordRule[] = identityPasswordRules,
): { field: string; message: string } | null {
  if (!current) return { field: 'current', message: 'Enter your current password.' }
  if (!next) return { field: 'new', message: 'Enter a new password.' }
  if (next === current)
    return { field: 'new', message: 'Choose a password different from your current password.' }
  if (!rules.every((rule) => rule.test(next)))
    return { field: 'new', message: 'New password does not meet all listed requirements.' }
  if (!confirmation) return { field: 'confirm', message: 'Confirm your new password.' }
  if (next !== confirmation) return { field: 'confirm', message: 'The new passwords do not match.' }
  return null
}
