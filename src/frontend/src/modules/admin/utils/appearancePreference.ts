import { appearanceModes, type AppearanceMode } from '../types/settingsTypes.ts'

export interface AppearanceStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function browserAppearanceStorage(): AppearanceStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function adminAppearanceKey(mode: 'demo' | 'real', userId: string): string {
  return `aurevix:admin:appearance:${mode}:${encodeURIComponent(userId)}`
}

export function readAppearance(
  storage: AppearanceStorage | null,
  key: string,
  fallback: AppearanceMode,
): AppearanceMode {
  if (!storage) return fallback
  try {
    const value = storage.getItem(key)
    return (appearanceModes as readonly string[]).includes(value ?? '')
      ? (value as AppearanceMode)
      : fallback
  } catch {
    return fallback
  }
}

export function writeAppearance(
  storage: AppearanceStorage | null,
  key: string,
  value: AppearanceMode,
): void {
  if (!storage || !(appearanceModes as readonly string[]).includes(value)) return
  try {
    storage.setItem(key, value)
  } catch {
    /* Appearance remains usable for this session. */
  }
}
