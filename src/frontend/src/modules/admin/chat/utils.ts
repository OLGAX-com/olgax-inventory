const maximumUsernameLength = 120

export const normalizeChatUsername = (value: string) => value.trim().replace(/^@/, '').toLowerCase()

export function chatUsernameError(value: string, self?: string) {
  const normalized = normalizeChatUsername(value)
  if (normalized.length > maximumUsernameLength || !/^[a-z0-9][a-z0-9._-]*$/.test(normalized))
    return 'Enter a registered username using letters, numbers, dots, underscores or hyphens.'
  if (self && normalized === normalizeChatUsername(self))
    return 'You cannot start a private conversation with yourself.'
  return null
}
