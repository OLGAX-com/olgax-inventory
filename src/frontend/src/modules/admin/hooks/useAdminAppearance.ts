import { useEffect, useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AppearanceMode } from '../types/settingsTypes'
import { resolveAppearance } from '../utils/settings'

export function useAdminAppearance(theme: DashboardTheme, onThemeChange: (theme: DashboardTheme) => void) {
  const [appearance, setAppearance] = useState<AppearanceMode>(theme)
  useEffect(() => {
    if (appearance !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const change = () => onThemeChange(resolveAppearance('system', media.matches))
    change(); media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [appearance, onThemeChange])
  const chooseAppearance = (next: AppearanceMode) => {
    setAppearance(next)
    onThemeChange(resolveAppearance(next, next === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches))
  }
  return { appearance, chooseAppearance }
}
