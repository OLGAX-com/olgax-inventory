import type { SharedPasswordRule } from './types'
import { passwordRules } from '../../../shared/auth/passwordPolicy.ts'

export const identityPasswordRules: readonly SharedPasswordRule[] = passwordRules

export function validatePasswordChange(current: string, next: string, confirmation: string,
  rules: readonly SharedPasswordRule[] = identityPasswordRules): { field: string; message: string } | null {
  if (!current) return { field: 'current', message: 'Enter your current password.' }
  if (!next) return { field: 'new', message: 'Enter a new password.' }
  if (next === current) return { field: 'new', message: 'Choose a password different from your current password.' }
  if (!rules.every(rule => rule.test(next))) return { field: 'new', message: 'New password does not meet all listed requirements.' }
  if (!confirmation) return { field: 'confirm', message: 'Confirm your new password.' }
  if (next !== confirmation) return { field: 'confirm', message: 'The new passwords do not match.' }
  return null
}
