export const passwordRules = [
  { id: 'length', label: 'At least 8 characters', test: (value: string) => value.length >= 8 },
  { id: 'uppercase', label: 'One uppercase letter', test: (value: string) => /[A-Z]/.test(value) },
  { id: 'lowercase', label: 'One lowercase letter', test: (value: string) => /[a-z]/.test(value) },
  { id: 'digit', label: 'One number', test: (value: string) => /\d/.test(value) },
  {
    id: 'symbol',
    label: 'One special character',
    test: (value: string) => /[^a-zA-Z0-9]/.test(value),
  },
] as const

export function passwordStrength(value: string) {
  const score = passwordRules.filter((rule) => rule.test(value)).length
  return {
    score,
    label:
      value.length === 0
        ? 'Not entered'
        : ['Very weak', 'Weak', 'Fair', 'Good', 'Strong', 'Strong'][score],
  }
}

export function passwordConfirmationError(newPassword: string, confirmation: string) {
  return newPassword === confirmation ? '' : 'The new passwords do not match.'
}
