import { useState } from 'react'
import { AppearanceOptions } from './AppearanceOptions'
import type { SharedSettingsAdapter } from './types'

export function AppearanceSettings({ theme }: { theme: NonNullable<SharedSettingsAdapter['theme']> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  async function select(value: string) {
    if (!theme.onChange || busy || value === theme.value) return
    setBusy(true)
    setError(false)
    try { await theme.onChange(value) }
    catch { setError(true) }
    finally { setBusy(false) }
  }

  return <section className="sp-settings-section" aria-busy={busy}>
    <header><h2>Appearance &amp; theme</h2><p>Choose how AUREVIX looks on this account.</p></header>
    {theme.supported && theme.onChange
      ? <AppearanceOptions value={theme.value} options={theme.options} onChange={select} disabled={busy}
          className="sp-settings-themes sp-appearance-settings av-settings-appearance" />
      : <p className="sp-capability-note">Appearance settings are unavailable for this account.</p>}
    {error && <p role="alert" className="sp-profile-error">Could not save the theme. Please try again.</p>}
  </section>
}
