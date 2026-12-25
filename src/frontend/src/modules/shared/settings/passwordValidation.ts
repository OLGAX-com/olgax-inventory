import { passwordRules } from '../../../shared/auth/passwordPolicy.ts'
import type { SharedPasswordRule } from './types'

export function validatePasswordChange(
  current: string,
  next: string,
  confirmation: string,
  rules: readonly SharedPasswordRule[] = passwordRules,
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
