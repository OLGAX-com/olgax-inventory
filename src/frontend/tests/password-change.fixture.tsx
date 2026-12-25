import { createRoot } from 'react-dom/client'
import { ChangePassword } from '../src/modules/shared/settings/ChangePassword'

declare global {
  interface Window {
    passwordTestCalls: number
    passwordTestMode: 'success' | 'pending' | 'current' | 'policy' | 'failure'
    passwordTestResolve?: () => void
  }
}

window.passwordTestCalls = 0
window.passwordTestMode = 'success'

createRoot(document.getElementById('root')!).render(
  <ChangePassword
    adapter={{
      supported: true,
      signsOut: true,
      changePassword: async () => {
        window.passwordTestCalls++
        if (window.passwordTestMode === 'pending')
          await new Promise<void>((resolve) => {
            window.passwordTestResolve = resolve
          })
        if (window.passwordTestMode === 'current') throw new Error('Current password is incorrect.')
        if (window.passwordTestMode === 'policy')
          throw new Error(
            'The new password must be different and meet the account password requirements.',
          )
        if (window.passwordTestMode === 'failure')
          throw new Error(
            'Password could not be changed because the service is unavailable. Retry later.',
          )
      },
    }}
  />,
)
