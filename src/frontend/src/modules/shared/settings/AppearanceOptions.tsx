export type AppearanceTheme = 'light' | 'dark'

export function AppearanceOptions({ value, onChange, disabled = false }: {
  value: AppearanceTheme
  onChange: (theme: AppearanceTheme) => void | Promise<void>
  disabled?: boolean
}) {
  return <div className="sp-appearance-options" role="group" aria-label="Appearance theme">
    {(['light', 'dark'] as const).map((theme) => <button key={theme} type="button" className={`sp-appearance-option ${value === theme ? 'is-selected' : ''}`} aria-pressed={value === theme} disabled={disabled} onClick={() => void onChange(theme)}>
      <div className={`sp-appearance-preview sp-appearance-preview--${theme}`}><span/><span/></div>
      <span className="sp-appearance-label"><strong>{theme === 'light' ? 'Light' : 'Dark'}</strong><i aria-hidden="true">{value === theme ? '●' : '○'}</i></span>
      <small>{theme === 'light' ? 'Bright, clean interface' : 'Easy on the eyes at night'}</small>
    </button>)}
  </div>
}