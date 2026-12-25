import { useEffect, useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AppearanceMode } from '../types/settingsTypes'
import { resolveAppearance } from '../utils/settings'
import {
  adminAppearanceKey,
  browserAppearanceStorage,
  readAppearance,
  writeAppearance,
} from '../utils/appearancePreference'

export function useAdminAppearance(
  theme: DashboardTheme,
  onThemeChange: (theme: DashboardTheme) => void,
  mode: 'demo' | 'real',
  userId: string,
) {
  const key = adminAppearanceKey(mode, userId)
  const [appearance, setAppearance] = useState<AppearanceMode>(() =>
    readAppearance(browserAppearanceStorage(), key, theme),
  )
  useEffect(() => {
    if (appearance !== 'system') {
      onThemeChange(appearance)
      return
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const change = () => onThemeChange(resolveAppearance('system', media.matches))
    change()
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [appearance, onThemeChange])
  const chooseAppearance = (next: AppearanceMode) => {
    setAppearance(next)
    writeAppearance(browserAppearanceStorage(), key, next)
    onThemeChange(
      resolveAppearance(
        next,
        next === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches,
      ),
    )
  }
  return { appearance, chooseAppearance }
}
