import { useId, useState } from 'react'

type InputProps = { value: string; onChange: (value: string) => void }

export function PasswordField({
  label,
  current,
  value,
  onChange,
  name,
  disabled = false,
  invalid,
  fieldClassName,
  inputClassName = 'av-secret-input',
}: InputProps & {
  label: string
  current?: boolean
  name?: string
  disabled?: boolean
  invalid?: boolean
  fieldClassName?: string
  inputClassName?: string
}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return (
    <div className={fieldClassName}>
      <label htmlFor={id}>{label}</label>
      <div className={inputClassName}>
        <input
          id={id}
          name={name}
          required
          maxLength={1024}
          disabled={disabled}
          aria-invalid={invalid}
          type={visible ? 'text' : 'password'}
          value={value}
          autoComplete={current ? 'current-password' : 'new-password'}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  )
}

export function OtpInput({ value, onChange }: InputProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id}>Six-digit verification code</label>
      <input
        id={id}
        required
        className="av-code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
      />
    </div>
  )
}
