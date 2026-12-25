export type AppearanceTheme = string

const themeLabel = (theme: string) =>
  theme === 'system' ? 'System' : theme.charAt(0).toUpperCase() + theme.slice(1)

const themeDescription = (theme: string) =>
  theme === 'system'
    ? 'Follow device preference'
    : theme === 'dark'
      ? 'Easy on the eyes at night'
      : theme === 'light'
        ? 'Bright, clean interface'
        : 'Use this appearance preference'

export function AppearanceOptions({
  value,
  options = ['light', 'dark'],
  onChange,
  disabled = false,
  className = 'sp-appearance-options',
}: {
  value: AppearanceTheme
  options?: readonly AppearanceTheme[]
  onChange: (theme: AppearanceTheme) => void | Promise<void>
  disabled?: boolean
  className?: string
}) {
  return (
    <div className={className} role="group" aria-label="Appearance">
      {options.map((theme) => (
        <button
          key={theme}
          type="button"
          className={`sp-appearance-option ${value === theme ? 'is-selected' : ''}`}
          aria-pressed={value === theme}
          disabled={disabled}
          onClick={() => void onChange(theme)}
        >
          <span className={`sp-appearance-preview sp-appearance-preview--${theme}`}>
            <span />
            <span />
          </span>
          <strong>{themeLabel(theme)}</strong>
          <small>{themeDescription(theme)}</small>
        </button>
      ))}
    </div>
  )
}
