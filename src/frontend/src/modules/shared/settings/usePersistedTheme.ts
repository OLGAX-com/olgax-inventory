import { useCallback, useState } from 'react'

export type PersistedTheme = 'light' | 'dark'

/**
 * Persists a role-specific theme without coupling role modules to one another.
 * The caller supplies a unique storage key and keeps ownership of server sync.
 */
export function usePersistedTheme(
  storageKey: string,
  fallbackTheme: PersistedTheme,
  onThemeChange: (theme: PersistedTheme) => void,
) {
  const [theme, setTheme] = useState<PersistedTheme>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey)
      return saved === 'light' || saved === 'dark' ? saved : fallbackTheme
    } catch {
      return fallbackTheme
    }
  })

  const changeTheme = useCallback(
    (nextTheme: PersistedTheme) => {
      setTheme(nextTheme)
      try {
        window.localStorage.setItem(storageKey, nextTheme)
      } catch {
        // Local storage is optional; the in-memory preference still applies.
      }
      onThemeChange(nextTheme)
    },
    [storageKey, onThemeChange],
  )

  return { theme, changeTheme }
}
