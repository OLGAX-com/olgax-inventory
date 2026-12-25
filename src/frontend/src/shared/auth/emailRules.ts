export const maxEmailLength = 254

export function isEmailAddress(value: string): boolean {
  const email = value.trim()
  return email.length <= maxEmailLength && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/** The code in the verification email always has six digits. */
export function isVerificationCode(value: string): boolean {
  return /^[0-9]{6}$/.test(value)
}
