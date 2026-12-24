import { AuthServiceError, type RealSession } from '../../../services/auth'
import { createAccountSecurityService } from '../../../services/passwordRecoveryService'

const security = createAccountSecurityService('real')

export function branchPasswordChange({ session, onExpired, onPasswordChanged }: {
  session: RealSession
  onExpired: () => void
  onPasswordChanged?: () => void
}) {
  return async (current: string, next: string) => {
    try { await security.changePassword(session, current, next) }
    catch (error) {
      if (error instanceof AuthServiceError && error.kind === 'authentication') onExpired()
      throw error
    }
    if (onPasswordChanged) onPasswordChanged()
    else onExpired()
  }
}
