import { appMode } from './config.ts'
import { realAuthService } from '../services/api/authService.ts'
import { mockAuthService } from '../services/mock/authService.ts'

export const authService = appMode === 'demo' ? mockAuthService : realAuthService
