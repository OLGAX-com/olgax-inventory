import type {
  SharedPasswordRule,
  SharedPasswordStrength,
} from '../../modules/shared/settings/types'
import { passwordRules, passwordStrength } from './passwordPolicy'

type Props = {
  value: string
  rules?: readonly SharedPasswordRule[]
  strength?: SharedPasswordStrength
}

export function PasswordStrengthIndicator({
  value,
  rules = passwordRules,
  strength = passwordStrength(value),
}: Props) {
  return (
    <aside className="sp-password-guidance">
      <div className="sp-password-strength">
        <strong>Password strength</strong>
        <span aria-live="polite">{strength.label}</span>
      </div>
      <div
        className="sp-password-meter"
        role="meter"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={rules.length}
        aria-valuenow={strength.score}
      >
        {rules.map((rule, index) => (
          <i key={rule.id} className={index < strength.score ? 'is-met' : ''} />
        ))}
      </div>
      <strong>Password requirements</strong>
      <ul>
        {rules.map((rule) => {
          const met = rule.test(value)
          return (
            <li
              key={rule.id}
              aria-label={`${rule.label}: ${met ? 'met' : 'not met'}`}
              className={met ? 'is-met' : ''}
            >
              <span aria-hidden="true">{met ? '✓' : '○'}</span>
              {rule.label}
            </li>
          )
        })}
      </ul>
    </aside>
  )
}
