import { SettingsPage } from './SettingsPage'
import { createSettingsAdapter, type SettingsProps } from './createSettingsAdapter'
import { useSharedSettings } from './useSharedSettings'

export function SharedSettingsPage(props: SettingsProps) {
  const settings = useSharedSettings()
  return <SettingsPage key={settings.id} adapter={createSettingsAdapter(props, settings)} />
}
