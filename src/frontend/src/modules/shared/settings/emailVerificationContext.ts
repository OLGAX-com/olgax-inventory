import { createContext } from 'react'
import type { EmailVerificationAdapter } from './types'

// Only a completed Real Mode session provides this capability to Settings.
export const EmailVerificationContext = createContext<EmailVerificationAdapter | null>(null)
