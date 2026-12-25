import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react'
import { keepFocusInside } from '../../../utils/focus'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AdminIcon } from './AdminIcon'
import type { AccountStatus, AccessLevel } from '../types/accessTypes'
import { hasErrors, type FieldErrors } from '../utils/fieldErrors'

export function AccessPageHeading({
  page,
  theme,
  onSwitch,
  onCreate,
  real,
}: {
  real?: boolean
  page: 'users' | 'roles'
  theme: DashboardTheme
  onSwitch: () => void
  onCreate: () => void
}) {
  const users = page === 'users'
  return (
    <>
      <div className="av-access-eyebrow-row">
        <p className="av-admin-eyebrow">ADMINISTRATION / {users ? 'A05' : '#3'}</p>
        <span className="av-access-demo-label">
          {real
            ? users
              ? 'REAL MODE · Account changes take effect immediately'
              : 'REAL MODE · Stored settings do not grant API access'
            : 'DEMO · Fictional data · Changes stay in memory'}
        </span>
      </div>
      <div className="av-access-title-row">
        <div>
          <h1>{users ? 'User Accounts' : 'Roles & Permissions'}</h1>
          <p>
            {users
              ? 'Manage personnel across branches and business roles'
              : 'Review role access and permission assignments'}
          </p>
        </div>
        <div className="av-access-heading-actions">
          <button type="button" className="av-access-secondary av-access-switch" onClick={onSwitch}>
            {users ? 'Roles & Permissions' : 'User Accounts'} <span aria-hidden="true">→</span>
          </button>
          {(users || !real) && (
            <button type="button" className="av-access-primary" onClick={onCreate}>
              {real ? 'Create user' : users ? 'Invite User' : 'New role'}
              <AdminIcon name="forwardArrow" theme={theme} />
            </button>
          )}
        </div>
      </div>
    </>
  )
}

const badgeTones: Partial<Record<AccountStatus | AccessLevel, string>> = {
  Active: 'success',
  'Create & View': 'success',
  Pending: 'warning',
  'Request Only': 'warning',
  'View Only': 'blue',
}

export function AccessBadge({ value }: { value: AccountStatus | AccessLevel | null }) {
  const tone = (value && badgeTones[value]) ?? 'neutral'
  return (
    <span className={`av-access-badge av-access-badge--${tone}`}>{value ?? 'Not configured'}</span>
  )
}

export function AdminDialog({
  title,
  subtitle,
  children,
  onClose,
  className = '',
  style,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  onClose: () => void
  className?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const dialog = ref.current
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={`av-access-dialog ${className}`}
      style={style}
      aria-labelledby={titleId}
      aria-describedby={subtitle ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onKeyDown={(event) => keepFocusInside(event, event.currentTarget)}
    >
      <header>
        <h2 id={titleId}>{title}</h2>
        {subtitle && <p id={descriptionId}>{subtitle}</p>}
      </header>
      {children}
    </dialog>
  )
}

export function AccessField({
  label,
  value,
  onChange,
  children,
  type = 'text',
  required = false,
  error,
  maxLength,
  readOnly,
  autoFocus,
  placeholder,
  autoComplete,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children?: ReactNode
  type?: string
  required?: boolean
  error?: string
  maxLength?: number
  readOnly?: boolean
  autoFocus?: boolean
  placeholder?: string
  autoComplete?: string
}) {
  const id = useId()
  const errorId = `${id}-error`
  const common = {
    id,
    value,
    required,
    autoFocus,
    autoComplete,
    'aria-invalid': error ? (true as const) : undefined,
    'aria-describedby': error ? errorId : undefined,
  }
  return (
    <div className="av-access-field">
      <label htmlFor={id}>
        {label}
        {required ? ' *' : ''}
      </label>
      {children ? (
        <select {...common} disabled={readOnly} onChange={(event) => onChange(event.target.value)}>
          {children}
        </select>
      ) : (
        <input
          {...common}
          type={type}
          maxLength={maxLength}
          readOnly={readOnly}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {error && (
        <p className="av-access-field-error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  )
}

export function AccessErrors({
  errors,
  title = 'Check the form',
}: {
  errors: FieldErrors
  title?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (hasErrors(errors)) ref.current?.focus()
  }, [errors])
  if (!hasErrors(errors)) return null
  return (
    <div className="av-access-errors" role="alert" tabIndex={-1} ref={ref}>
      <strong>{title}</strong>
      <ul>
        {Object.entries(errors).map(([key, message]) => (
          <li key={key}>{message}</li>
        ))}
      </ul>
    </div>
  )
}
