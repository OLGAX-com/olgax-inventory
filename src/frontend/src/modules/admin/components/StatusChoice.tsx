import { useId } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AdminIcon, type AdminIconId } from './AdminIcon'

/** Two or more radio buttons for the status of a location or a catalog reference. */
export function StatusChoice({
  className,
  options,
  value,
  onChange,
  lockedOption,
  disabled = false,
  icons,
  theme,
  help,
  error,
}: {
  className: string
  options: readonly string[]
  value: string
  onChange: (status: string) => void
  lockedOption?: string
  disabled?: boolean
  icons: { selected: AdminIconId; empty: AdminIconId }
  theme: DashboardTheme
  help: string
  error?: string
}) {
  const id = useId()
  return (
    <fieldset
      className={className}
      aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
      aria-invalid={error ? true : undefined}
      disabled={disabled}
    >
      <legend>Status</legend>
      <div>
        {options.map((status) => (
          <label key={status} className={value === status ? 'is-selected' : ''}>
            <input
              type="radio"
              name={id}
              value={status}
              checked={value === status}
              disabled={status === lockedOption}
              onChange={() => onChange(status)}
            />
            <AdminIcon name={value === status ? icons.selected : icons.empty} theme={theme} />
            {status}
          </label>
        ))}
      </div>
      <p id={`${id}-help`}>{help}</p>
      {error && (
        <p className="av-access-field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </fieldset>
  )
}
